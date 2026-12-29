import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { env } from '../env.js'
import { prisma } from '../prisma.js'
import { decifrar } from './cifra.js'

const PAGO = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH']

export class ErroAsaas extends Error {
  status: number

  constructor(mensagem: string, status = 0) {
    super(mensagem)
    this.status = status
  }
}

// Sem a chave do Asaas, a loja funciona sem o pagamento por Pix.
export async function obterChave() {
  const configuracao = await prisma.configuracao.findUnique({ where: { id: 1 } })
  if (!configuracao?.asaasChave) return null
  try {
    return decifrar(configuracao.asaasChave)
  } catch {
    console.error('A chave do Asaas não pôde ser lida. Cadastre-a de novo no painel.')
    return null
  }
}

// Taxa que o cliente paga ao usar o Pix: zero se a loja não a repassa.
export async function taxaDoCliente() {
  const configuracao = await prisma.configuracao.findUnique({ where: { id: 1 } })
  const cobrar = configuracao?.cobrarTaxaPix && (await obterChave()) !== null
  return cobrar ? configuracao.taxaPix : new Prisma.Decimal(0)
}

type Requisicao = { metodo?: string; corpo?: unknown }

async function requisitar<T>(
  chave: string,
  rota: string,
  resposta: z.ZodType<T>,
  { corpo, metodo = corpo ? 'POST' : 'GET' }: Requisicao = {},
): Promise<T> {
  let status = 0
  try {
    const res = await fetch(`${env.ASAAS_URL}${rota}`, {
      method: metodo,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'loja-api/1.0',
        access_token: chave,
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(10_000),
    })
    status = res.status
    const dados = await res.json().catch(() => null)
    if (!res.ok) throw new Error(`${status} ${JSON.stringify(dados?.errors)}`)
    return resposta.parse(dados)
  } catch (erro) {
    throw new ErroAsaas(`Asaas ${metodo} ${rota}: ${(erro as Error).message}`, status)
  }
}

const comId = z.object({ id: z.string().min(1) })

export async function criarClienteAsaas(chave: string, cliente: { nome: string; cpf: string }) {
  const corpo = { name: cliente.nome, cpfCnpj: cliente.cpf, notificationDisabled: true }
  return (await requisitar(chave, '/customers', comId, { corpo })).id
}

export async function criarCobrancaPix(
  chave: string,
  dados: { cliente: string; pedidoId: number; valor: number },
) {
  const corpo = {
    customer: dados.cliente,
    billingType: 'PIX',
    value: dados.valor,
    // Data de hoje no Piauí, no formato AAAA-MM-DD.
    dueDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(),
    description: `Pedido nº ${dados.pedidoId}`,
    externalReference: String(dados.pedidoId),
  }
  return (await requisitar(chave, '/payments', comId, { corpo })).id
}

export async function cobrancaPaga(chave: string, id: string) {
  const { status } = await requisitar(
    chave,
    `/payments/${encodeURIComponent(id)}`,
    z.object({ status: z.string() }),
  )
  return PAGO.includes(status)
}

export function buscarQrCode(chave: string, id: string) {
  return requisitar(
    chave,
    `/payments/${encodeURIComponent(id)}/pixQrCode`,
    z.object({ encodedImage: z.string().min(1), payload: z.string().min(1) }),
  )
}

// Cria ou atualiza o aviso automático de pagamento na conta do Asaas.
export async function configurarWebhook(chave: string, email: string, authToken: string) {
  const url = `${env.RENDER_EXTERNAL_URL}/webhooks/asaas`
  const { data } = await requisitar(
    chave,
    '/webhooks?limit=100',
    z.object({ data: z.array(z.object({ id: z.string(), url: z.string().nullish() })) }),
  )
  const existente = data.find((webhook) => webhook.url === url)
  const corpo = {
    name: 'Loja: aviso de pagamento',
    url,
    enabled: true,
    interrupted: false,
    authToken,
    sendType: 'SEQUENTIALLY',
    events: ['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'],
  }
  const { id } = existente
    ? await requisitar(chave, `/webhooks/${existente.id}`, comId, { metodo: 'PUT', corpo })
    : await requisitar(chave, '/webhooks', comId, { corpo: { ...corpo, email, apiVersion: 3 } })
  return { id, daConta: data.map((webhook) => webhook.id) }
}

export function removerWebhook(chave: string, id: string) {
  return requisitar(chave, `/webhooks/${id}`, z.unknown(), { metodo: 'DELETE' })
}

export async function temChavePix(chave: string) {
  const { data } = await requisitar(
    chave,
    '/pix/addressKeys?status=ACTIVE',
    z.object({ data: z.array(z.unknown()) }),
  )
  return data.length > 0
}
