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

function enviar(metodo: string, rota: string, perfil?: Perfil, corpo: unknown = {}) {
  const { port } = servidor.address() as AddressInfo
  const texto = typeof corpo === 'string'
  const headers: Record<string, string> = { 'Content-Type': texto ? 'image/png' : 'application/json' }
  if (perfil) headers.Authorization = `Bearer ${criarToken({ id: 1, perfil })}`
  return fetch(`http://127.0.0.1:${port}${rota}`, {
    method: metodo,
    headers,
    body: metodo === 'GET' ? undefined : texto ? corpo : JSON.stringify(corpo),
  })
}

test('somente o artesão envia fotos e altera configurações', async () => {
  for (const [metodo, rota] of [
    ['POST', '/fotos'],
    ['PUT', '/configuracoes'],
    ['GET', '/configuracoes/pix'],
    ['PUT', '/configuracoes/pix'],
    ['DELETE', '/configuracoes/pix'],
    ['PUT', '/configuracoes/taxa'],
    ['PUT', '/configuracoes/estoque'],
    ['GET', '/painel/acesso'],
    ['PUT', '/painel/acesso'],
  ]) {
    assert.equal((await enviar(metodo, rota)).status, 401, `${metodo} ${rota}`)
    assert.equal((await enviar(metodo, rota, 'CLIENTE')).status, 403, `${metodo} ${rota}`)
  }
})

test('recusa arquivo que não é imagem', async () => {
  assert.equal((await enviar('POST', '/fotos', 'ARTESAO', '<svg onload="x">')).status, 400)
  assert.equal((await enviar('POST', '/fotos', 'ARTESAO', { a: 1 })).status, 400)
})

test('recusa configurações inválidas', async () => {
  const loja = { whatsapp: '', instagram: '', email: '', logoUrl: null }
  for (const invalido of [
    { whatsapp: '123' },
    { instagram: 'https://site.com/x' },
    { email: 'sem-arroba' },
    { logoUrl: 'javascript:alert(1)' },
    { logoUrl: '/outra/1' },
  ]) {
    const resposta = await enviar('PUT', '/configuracoes', 'ARTESAO', { ...loja, ...invalido })
    assert.equal(resposta.status, 400, JSON.stringify(invalido))
  }
  const pix = { chave: '$aact_prod_abc', email: 'loja@exemplo.com' }
  assert.equal((await enviar('PUT', '/configuracoes/pix', 'ARTESAO', pix)).status, 400)
  for (const taxa of [
    { cobrarTaxaPix: true, taxaPix: 0 },
    { cobrarTaxaPix: true, taxaPix: -1 },
    { cobrarTaxaPix: true, taxaPix: 1.999 },
    { taxaPix: 1 },
  ]) {
    const resposta = await enviar('PUT', '/configuracoes/taxa', 'ARTESAO', taxa)
    assert.equal(resposta.status, 400, JSON.stringify(taxa))
  }
  for (const estoqueMinimo of [-1, 1.5, '5', undefined]) {
    const resposta = await enviar('PUT', '/configuracoes/estoque', 'ARTESAO', { estoqueMinimo })
    assert.equal(resposta.status, 400, String(estoqueMinimo))
  }
  const acesso = { senhaAtual: 'x', email: 'loja@exemplo.com', novaSenha: 'curta' }
  assert.equal((await enviar('PUT', '/painel/acesso', 'ARTESAO', acesso)).status, 400)
})
