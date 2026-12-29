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

const produto = {
  nome: 'Doce',
  descricao: 'Doce de caju',
  categoria: 'DOCES',
  preco: 10.5,
  qtdEstoque: 3,
  fotoUrl: null,
}

function enviar(metodo: string, rota: string, perfil?: Perfil, corpo: unknown = produto) {
  const { port } = servidor.address() as AddressInfo
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (perfil) headers.Authorization = `Bearer ${criarToken({ id: 1, perfil })}`
  return fetch(`http://127.0.0.1:${port}${rota}`, { method: metodo, headers, body: JSON.stringify(corpo) })
}

test('somente o artesão altera produtos', async () => {
  for (const [metodo, rota] of [
    ['POST', '/produtos'],
    ['PUT', '/produtos/1'],
    ['DELETE', '/produtos/1'],
  ]) {
    assert.equal((await enviar(metodo, rota)).status, 401)
    assert.equal((await enviar(metodo, rota, 'CLIENTE')).status, 403)
  }
})

test('recusa produto com dados inválidos', async () => {
  for (const invalido of [
    { nome: ' ' },
    { descricao: '' },
    { categoria: undefined },
    { categoria: 'OUTRA' },
    { preco: 0 },
    { preco: 1.999 },
    { preco: undefined },
    { qtdEstoque: -1 },
    { qtdEstoque: 1.5 },
    { fotoUrl: 'javascript:alert(1)' },
  ]) {
    const resposta = await enviar('POST', '/produtos', 'ARTESAO', { ...produto, ...invalido })
    assert.equal(resposta.status, 400, JSON.stringify(invalido))
  }
})
