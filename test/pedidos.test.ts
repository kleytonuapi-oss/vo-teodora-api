import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import { app } from '../src/app.js'
import { criarToken, type Perfil } from '../src/lib/token.js'

const servidor = app.listen(0)
before(async () => {
  if (!servidor.listening) await new Promise((pronto) => servidor.once('listening', pronto))
})
after(() => servidor.close())

const pedido = {
  enderecoEntrega: 'Rua A, 10',
  bairroId: 1,
  itens: [{ produtoId: 1, quantidade: 1 }],
}

function enviar(corpo: unknown, perfil?: Perfil) {
  const { port } = servidor.address() as AddressInfo
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (perfil) headers.Authorization = `Bearer ${criarToken({ id: 1, perfil })}`
  return fetch(`http://127.0.0.1:${port}/pedidos`, {
    method: 'POST',
    headers,
    body: JSON.stringify(corpo),
  })
}

test('somente o cliente logado faz pedidos', async () => {
  assert.equal((await enviar(pedido)).status, 401)
  assert.equal((await enviar(pedido, 'ARTESAO')).status, 403)
})

test('recusa pedido inválido', async () => {
  const item = { produtoId: 1, quantidade: 1 }
  for (const invalido of [
    { itens: [] },
    { itens: undefined },
    { itens: [{ ...item, quantidade: 0 }] },
    { itens: [{ ...item, quantidade: -2 }] },
    { itens: [{ ...item, quantidade: 1.5 }] },
    { itens: [item, item] },
    { enderecoEntrega: ' ' },
    { bairroId: undefined },
    { bairroId: 0 },
  ]) {
    const resposta = await enviar({ ...pedido, ...invalido }, 'CLIENTE')
    assert.equal(resposta.status, 400, JSON.stringify(invalido))
  }
})
