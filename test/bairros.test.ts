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

function enviar(metodo: string, rota: string, perfil?: Perfil, corpo: unknown = { nome: 'Centro' }) {
  const { port } = servidor.address() as AddressInfo
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (perfil) headers.Authorization = `Bearer ${criarToken({ id: 1, perfil })}`
  return fetch(`http://127.0.0.1:${port}${rota}`, {
    method: metodo,
    headers,
    body: JSON.stringify(corpo),
  })
}

test('somente o artesão altera os bairros atendidos', async () => {
  for (const [metodo, rota] of [
    ['POST', '/bairros'],
    ['DELETE', '/bairros/1'],
  ]) {
    assert.equal((await enviar(metodo, rota)).status, 401)
    assert.equal((await enviar(metodo, rota, 'CLIENTE')).status, 403)
  }
})

test('recusa bairro inválido', async () => {
  for (const nome of [undefined, '  ', 'A', 'x'.repeat(81)]) {
    assert.equal((await enviar('POST', '/bairros', 'ARTESAO', { nome })).status, 400)
  }
  assert.equal((await enviar('DELETE', '/bairros/abc', 'ARTESAO')).status, 400)
})
