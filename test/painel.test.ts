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

function chamar(metodo: string, rota: string, perfil?: Perfil, corpo?: unknown) {
  const { port } = servidor.address() as AddressInfo
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (perfil) headers.Authorization = `Bearer ${criarToken({ id: 1, perfil })}`
  return fetch(`http://127.0.0.1:${port}/painel${rota}`, {
    method: metodo,
    headers,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
}

test('somente o artesão acessa pedidos e relatório da loja', async () => {
  for (const [metodo, rota] of [
    ['GET', '/pedidos'],
    ['PATCH', '/pedidos/1'],
    ['GET', '/relatorio'],
    ['GET', '/resumo'],
  ]) {
    assert.equal((await chamar(metodo, rota)).status, 401)
    assert.equal((await chamar(metodo, rota, 'CLIENTE')).status, 403)
  }
})

test('recusa situação ou pedido inválido', async () => {
  assert.equal((await chamar('PATCH', '/pedidos/1', 'ARTESAO', { status: 'PAGO' })).status, 400)
  assert.equal((await chamar('PATCH', '/pedidos/1', 'ARTESAO', {})).status, 400)
  assert.equal(
    (await chamar('PATCH', '/pedidos/abc', 'ARTESAO', { status: 'ENTREGUE' })).status,
    400,
  )
})

test('recusa período inválido no relatório', async () => {
  for (const periodo of ['de=29/12/2026', 'ate=2026-02-30', 'de=2026-12-30&ate=2026-12-29']) {
    assert.equal((await chamar('GET', `/relatorio?${periodo}`, 'ARTESAO')).status, 400, periodo)
  }
})
