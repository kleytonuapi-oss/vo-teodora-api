import { timingSafeEqual } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import {
  buscarQrCode,
  cobrancaPaga,
  criarClienteAsaas,
  criarCobrancaPix,
  ErroAsaas,
  obterChave,
} from '../lib/asaas.js'
import { resumir } from '../lib/cifra.js'
import type { Sessao } from '../lib/token.js'
import { autenticar } from '../middlewares/autenticar.js'
import { prisma } from '../prisma.js'

export const pagamentosRouter = Router()

const idSchema = z.coerce.number('Pedido inválido').int().positive().max(2147483647)
const avisoSchema = z.object({ payment: z.object({ id: z.string() }) })
const naoEncontrado = { erro: 'Pedido não encontrado' }

async function marcarComoPago(cobrancaId: string) {
  await prisma.pedido.updateMany({
    where: { cobrancaId, pagoEm: null },
    data: { pagoEm: new Date() },
  })
}

// Cria a cobrança uma única vez, mesmo com dois pedidos simultâneos à rota.
async function garantirCobranca(chave: string, pedidoId: number, clienteAsaas: string) {
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id_pedido FROM pedidos WHERE id_pedido = ${pedidoId} FOR UPDATE`
      const pedido = await tx.pedido.findUniqueOrThrow({ where: { id: pedidoId } })
      if (pedido.cobrancaId) return pedido.cobrancaId

      const cobrancaId = await criarCobrancaPix(chave, {
        cliente: clienteAsaas,
        pedidoId,
        valor: pedido.valorTotal.add(pedido.taxaPix).toNumber(),
      })
      await tx.pedido.update({ where: { id: pedidoId }, data: { cobrancaId } })
      return cobrancaId
    },
    { maxWait: 10_000, timeout: 20_000 },
  )
}

// Gera a cobrança do pedido, ou devolve a que já existe.
pagamentosRouter.post('/pedidos/:id/pagamento', autenticar('CLIENTE'), async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { id: clienteId } = res.locals.sessao as Sessao
  const pedido = await prisma.pedido.findFirst({
    where: { id, clienteId },
    include: { cliente: true },
  })
  if (!pedido) {
    res.status(404).json(naoEncontrado)
    return
  }
  const valores = { valorTotal: pedido.valorTotal, taxaPix: pedido.taxaPix }
  if (pedido.pagoEm) {
    res.json({ pago: true, ...valores })
    return
  }
  const chave = await obterChave()
  if (!chave) {
    res.status(503).json({ erro: 'O pagamento por Pix não está disponível no momento' })
    return
  }

  try {
    let clienteAsaas = pedido.cliente.asaasId
    if (!clienteAsaas) {
      clienteAsaas = await criarClienteAsaas(chave, pedido.cliente)
      await prisma.cliente.update({ where: { id: clienteId }, data: { asaasId: clienteAsaas } })
    }
    const cobrancaId = pedido.cobrancaId ?? (await garantirCobranca(chave, id, clienteAsaas))

    // Se o aviso do Asaas falhou, abrir a página de pagamento atualiza o pedido.
    if (await cobrancaPaga(chave, cobrancaId)) {
      await marcarComoPago(cobrancaId)
      res.json({ pago: true, ...valores })
      return
    }
    const { encodedImage, payload } = await buscarQrCode(chave, cobrancaId)
    res.json({
      pago: false,
      ...valores,
      qrCode: encodedImage,
      copiaECola: payload,
    })
  } catch (erro) {
    if (!(erro instanceof ErroAsaas)) throw erro
    console.error(erro.message)
    res.status(502).json({ erro: 'Não foi possível gerar o Pix agora. Tente novamente.' })
  }
})

// Consultada pela página de pagamento enquanto o cliente paga.
pagamentosRouter.get('/pedidos/:id/pagamento', autenticar('CLIENTE'), async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { id: clienteId } = res.locals.sessao as Sessao
  const pedido = await prisma.pedido.findFirst({ where: { id, clienteId } })
  if (!pedido) {
    res.status(404).json(naoEncontrado)
    return
  }
  res.json({ pago: pedido.pagoEm !== null })
})

async function tokenValido(recebido?: string) {
  if (!recebido) return false
  const configuracao = await prisma.configuracao.findUnique({ where: { id: 1 } })
  const esperado = configuracao?.asaasWebhookToken
  return (
    Boolean(esperado) && timingSafeEqual(Buffer.from(resumir(recebido)), Buffer.from(esperado!))
  )
}

// Aviso automático do Asaas. Qualquer resposta diferente de 200 faz o Asaas tentar de novo.
pagamentosRouter.post('/webhooks/asaas', async (req, res) => {
  if (!(await tokenValido(req.get('asaas-access-token')))) {
    res.status(401).json({ erro: 'Não autorizado' })
    return
  }

  const aviso = avisoSchema.safeParse(req.body)
  const cobrancaId = aviso.data?.payment.id
  const pedido = cobrancaId && (await prisma.pedido.findUnique({ where: { cobrancaId } }))
  const chave = await obterChave()
  if (chave && pedido && !pedido.pagoEm) {
    try {
      // Confirma no próprio Asaas, em vez de confiar no conteúdo do aviso.
      if (await cobrancaPaga(chave, cobrancaId)) await marcarComoPago(cobrancaId)
    } catch (erro) {
      if (!(erro instanceof ErroAsaas)) throw erro
      console.error(erro.message)
      res.status(502).json({ erro: 'Falha ao consultar a cobrança' })
      return
    }
  }
  res.json({ recebido: true })
})
