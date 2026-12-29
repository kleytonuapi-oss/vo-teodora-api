import { z } from 'zod'
import { env } from '../env.js'

// Sem a chave do Asaas, a loja funciona sem o pagamento por Pix.
export const pixAtivo = Boolean(env.ASAAS_API_KEY)

const PAGO = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH']

export class ErroAsaas extends Error {}

async function requisitar<T>(rota: string, resposta: z.ZodType<T>, corpo?: unknown): Promise<T> {
  try {
    const res = await fetch(`${env.ASAAS_URL}${rota}`, {
      method: corpo ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'loja-api/1.0',
        access_token: env.ASAAS_API_KEY ?? '',
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(10_000),
    })
    const dados = await res.json()
    if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(dados.errors)}`)
    return resposta.parse(dados)
  } catch (erro) {
    throw new ErroAsaas(`Asaas ${rota}: ${(erro as Error).message}`)
  }
}

const comId = z.object({ id: z.string().min(1) })

export async function criarClienteAsaas(cliente: { nome: string; cpf: string }) {
  const corpo = { name: cliente.nome, cpfCnpj: cliente.cpf, notificationDisabled: true }
  return (await requisitar('/customers', comId, corpo)).id
}

export async function criarCobrancaPix(dados: { cliente: string; pedidoId: number; valor: number }) {
  const cobranca = await requisitar('/payments', comId, {
    customer: dados.cliente,
    billingType: 'PIX',
    value: dados.valor,
    // Data de hoje no Piauí, no formato AAAA-MM-DD.
    dueDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(),
    description: `Pedido nº ${dados.pedidoId}`,
    externalReference: String(dados.pedidoId),
  })
  return cobranca.id
}

export async function cobrancaPaga(id: string) {
  const { status } = await requisitar(
    `/payments/${encodeURIComponent(id)}`,
    z.object({ status: z.string() }),
  )
  return PAGO.includes(status)
}

export function buscarQrCode(id: string) {
  return requisitar(
    `/payments/${encodeURIComponent(id)}/pixQrCode`,
    z.object({ encodedImage: z.string().min(1), payload: z.string().min(1) }),
  )
}
