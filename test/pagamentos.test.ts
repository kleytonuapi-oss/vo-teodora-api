import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import { app } from '../src/app.js'
import { cifrar, decifrar } from '../src/lib/cifra.js'
import { criarToken } from '../src/lib/token.js'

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
})

test('a chave do Asaas é cifrada e não aceita alteração', () => {
  const cifrada = cifrar('chave-secreta')
  assert.ok(!cifrada.includes('chave-secreta'))
  assert.notEqual(cifrada, cifrar('chave-secreta'))
  assert.equal(decifrar(cifrada), 'chave-secreta')
  const alterada = Buffer.from(cifrada, 'base64')
  alterada[alterada.length - 1] ^= 1
  assert.throws(() => decifrar(alterada.toString('base64')))
})
