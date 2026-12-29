import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import express from 'express'
import { cpfValido, limparCpf } from '../src/lib/cpf.js'
import { criarToken } from '../src/lib/token.js'
import { autenticar } from '../src/middlewares/autenticar.js'

const app = express()
app.get('/painel', autenticar('ARTESAO'), (_req, res) => {
  res.json(res.locals.sessao)
})
const servidor = app.listen(0)

before(async () => {
  if (!servidor.listening) await new Promise((pronto) => servidor.once('listening', pronto))
})
after(() => servidor.close())

function acessar(token?: string) {
  const { port } = servidor.address() as AddressInfo
  return fetch(`http://127.0.0.1:${port}/painel`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
}

test('valida o CPF', () => {
  assert.equal(cpfValido(limparCpf('529.982.247-25')), true)
  assert.equal(cpfValido('52998224724'), false)
  assert.equal(cpfValido('11111111111'), false)
  assert.equal(cpfValido('123'), false)
})

test('bloqueia quem não fez login', async () => {
  assert.equal((await acessar()).status, 401)
  assert.equal((await acessar('token-falso')).status, 401)
})

test('bloqueia o cliente na área do artesão', async () => {
  assert.equal((await acessar(criarToken({ id: 1, perfil: 'CLIENTE' }))).status, 403)
})

test('libera o artesão', async () => {
  const resposta = await acessar(criarToken({ id: 7, perfil: 'ARTESAO' }))
  assert.equal(resposta.status, 200)
  assert.deepEqual(await resposta.json(), { id: 7, perfil: 'ARTESAO' })
})
