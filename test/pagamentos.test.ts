import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'

const TOKEN = 'token-do-webhook-usado-somente-nos-testes'
process.env.ASAAS_WEBHOOK_TOKEN = TOKEN
const { app } = await import('../src/app.js')
const { criarToken } = await import('../src/lib/token.js')

const servidor = app.listen(0)
before(async () => {
  if (!servidor.listening) await new Promise((pronto) => servidor.once('listening', pronto))
})
after(() => servidor.close())

function enviar(metodo: string, rota: string, headers: Record<string, string> = {}, corpo?: unknown) {
  const { port } = servidor.address() as AddressInfo
  return fetch(`http://127.0.0.1:${port}${rota}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
}

test('somente o cliente logado paga o pedido', async () => {
  const artesao = { Authorization: `Bearer ${criarToken({ id: 1, perfil: 'ARTESAO' })}` }
  const cliente = { Authorization: `Bearer ${criarToken({ id: 1, perfil: 'CLIENTE' })}` }
  for (const metodo of ['GET', 'POST']) {
    assert.equal((await enviar(metodo, '/pedidos/1/pagamento')).status, 401)
    assert.equal((await enviar(metodo, '/pedidos/1/pagamento', artesao)).status, 403)
    assert.equal((await enviar(metodo, '/pedidos/abc/pagamento', cliente)).status, 400)
  }
})

test('aviso de pagamento exige o token do Asaas', async () => {
  const aviso = { event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1' } }
  assert.equal((await enviar('POST', '/webhooks/asaas', {}, aviso)).status, 401)
  const errado = { 'asaas-access-token': `${TOKEN}x` }
  assert.equal((await enviar('POST', '/webhooks/asaas', errado, aviso)).status, 401)
})

test('aviso sem cobrança é aceito e ignorado', async () => {
  const headers = { 'asaas-access-token': TOKEN }
  assert.equal((await enviar('POST', '/webhooks/asaas', headers, { event: 'OUTRO' })).status, 200)
})
