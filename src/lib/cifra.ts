import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto'
import { env } from '../env.js'

// Protege no banco as chaves de outros serviços (AES-256-GCM).
const chave = Buffer.from(hkdfSync('sha256', env.JWT_SECRET, '', 'configuracoes', 32))

export function cifrar(texto: string) {
  const iv = randomBytes(12)
  const cifra = createCipheriv('aes-256-gcm', chave, iv)
  const dados = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()])
  return Buffer.concat([iv, cifra.getAuthTag(), dados]).toString('base64')
}

export function decifrar(texto: string) {
  const bytes = Buffer.from(texto, 'base64')
  const cifra = createDecipheriv('aes-256-gcm', chave, bytes.subarray(0, 12))
  cifra.setAuthTag(bytes.subarray(12, 28))
  return Buffer.concat([cifra.update(bytes.subarray(28)), cifra.final()]).toString('utf8')
}

export const resumir = (texto: string) => createHash('sha256').update(texto).digest('hex')
