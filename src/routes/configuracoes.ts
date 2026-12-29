import { randomBytes } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import {
  configurarWebhook,
  ErroAsaas,
  obterChave,
  removerWebhook,
  taxaDoCliente,
  temChavePix,
} from '../lib/asaas.js'
import { cifrar, resumir } from '../lib/cifra.js'
import { apagarFoto, fotoUrlSchema } from '../lib/fotos.js'
import { autenticar } from '../middlewares/autenticar.js'
import { prisma } from '../prisma.js'

export const configuracoesRouter = Router()

// Somente os dados que aparecem no site.
const publicos = { whatsapp: true, instagram: true, email: true, logoUrl: true }
const vazioComoNulo = (valor: string) => valor || null
const emailSchema = z.string('Informe o e-mail').trim().toLowerCase().max(150, 'E-mail muito longo')

const lojaSchema = z.object({
  whatsapp: z
    .string('Informe o telefone')
    .transform((valor) => valor.replace(/\D/g, ''))
    .refine((valor) => /^(\d{10,11})?$/.test(valor), 'Informe o telefone com DDD')
    .transform(vazioComoNulo),
  instagram: z
    .string('Informe o Instagram')
    .trim()
    .transform((valor) => valor.replace(/^@/, ''))
    .refine((valor) => /^[\w.]{0,30}$/.test(valor), 'Informe só o nome do perfil no Instagram')
    .transform(vazioComoNulo),
  email: emailSchema
    .refine((valor) => !valor || z.email().safeParse(valor).success, 'E-mail inválido')
    .transform(vazioComoNulo),
  logoUrl: fotoUrlSchema,
})

const pixSchema = z.object({
  chave: z
    .string('Informe a chave de API')
    .trim()
    .max(500, 'Chave muito longa')
    .startsWith(
      '$aact_hmlg_',
      'Use a chave do ambiente de testes do Asaas. Ela começa com $aact_hmlg_',
    ),
  email: emailSchema.pipe(z.email('E-mail inválido')),
})

const taxaSchema = z
  .object({
    cobrarTaxaPix: z.boolean('Informe quem paga a taxa'),
    taxaPix: z
      .number('Informe o valor da taxa')
      .min(0, 'A taxa não pode ser negativa')
      .max(100, 'A taxa pode ser de no máximo R$ 100,00')
      .refine((valor) => Number(valor.toFixed(2)) === valor, 'Use no máximo 2 casas decimais'),
  })
  .refine((dados) => !dados.cobrarTaxaPix || dados.taxaPix > 0, 'Informe o valor da taxa')

const estoqueSchema = z.object({
  estoqueMinimo: z
    .number('Informe a quantidade')
    .int('Use um número inteiro')
    .min(0, 'A quantidade não pode ser negativa')
    .max(9999, 'A quantidade pode ser de no máximo 9999'),
})

configuracoesRouter.get('/', async (_req, res) => {
  const loja = await prisma.configuracao.findUniqueOrThrow({ where: { id: 1 }, select: publicos })
  res.json({ ...loja, taxaPix: await taxaDoCliente() })
})

configuracoesRouter.put('/', autenticar('ARTESAO'), async (req, res) => {
  const data = lojaSchema.parse(req.body)
  const anterior = await prisma.configuracao.findUniqueOrThrow({ where: { id: 1 } })
  const nova = await prisma.configuracao.update({ where: { id: 1 }, data, select: publicos })
  await apagarFoto(anterior.logoUrl, nova.logoUrl)
  res.json({ ...nova, taxaPix: await taxaDoCliente() })
})

// A chave nunca é devolvida, só a informação de que existe.
configuracoesRouter.get('/pix', autenticar('ARTESAO'), async (_req, res) => {
  const { cobrarTaxaPix, taxaPix } = await prisma.configuracao.findUniqueOrThrow({
    where: { id: 1 },
  })
  res.json({ ativo: (await obterChave()) !== null, cobrarTaxaPix, taxaPix })
})

configuracoesRouter.put('/taxa', autenticar('ARTESAO'), async (req, res) => {
  const data = taxaSchema.parse(req.body)
  const select = { cobrarTaxaPix: true, taxaPix: true }
  res.json(await prisma.configuracao.update({ where: { id: 1 }, data, select }))
})

configuracoesRouter.put('/estoque', autenticar('ARTESAO'), async (req, res) => {
  const data = estoqueSchema.parse(req.body)
  const select = { estoqueMinimo: true }
  res.json(await prisma.configuracao.update({ where: { id: 1 }, data, select }))
})

configuracoesRouter.put('/pix', autenticar('ARTESAO'), async (req, res) => {
  const { chave, email } = pixSchema.parse(req.body)
  const token = randomBytes(32).toString('hex')

  try {
    const { id, daConta } = await configurarWebhook(chave, email, token)
    const anterior = await prisma.configuracao.findUniqueOrThrow({ where: { id: 1 } })
    const mesmaConta = daConta.includes(anterior.asaasWebhookId ?? '')

    await prisma.$transaction([
      prisma.configuracao.update({
        where: { id: 1 },
        data: {
          asaasChave: cifrar(chave),
          asaasWebhookId: id,
          asaasWebhookToken: resumir(token),
        },
      }),
      // Clientes e cobranças em aberto pertencem à conta anterior do Asaas.
      ...(mesmaConta
        ? []
        : [
            prisma.cliente.updateMany({ data: { asaasId: null } }),
            prisma.pedido.updateMany({ where: { pagoEm: null }, data: { cobrancaId: null } }),
          ]),
    ])
    const comChavePix = await temChavePix(chave).catch(() => true)
    res.json({ ativo: true, semChavePix: !comChavePix })
  } catch (erro) {
    if (!(erro instanceof ErroAsaas)) throw erro
    console.error(erro.message)
    if (erro.status === 401 || erro.status === 403) {
      res.status(400).json({ erro: 'O Asaas não aceitou a chave. Confira se ela está completa.' })
      return
    }
    res.status(502).json({ erro: 'Não foi possível falar com o Asaas agora. Tente novamente.' })
  }
})

configuracoesRouter.delete('/pix', autenticar('ARTESAO'), async (_req, res) => {
  const { asaasWebhookId } = await prisma.configuracao.findUniqueOrThrow({ where: { id: 1 } })
  const chave = await obterChave()
  if (chave && asaasWebhookId) {
    await removerWebhook(chave, asaasWebhookId).catch((erro: Error) => console.error(erro.message))
  }
  await prisma.configuracao.update({
    where: { id: 1 },
    data: { asaasChave: null, asaasWebhookToken: null },
  })
  res.json({ ativo: false })
})
