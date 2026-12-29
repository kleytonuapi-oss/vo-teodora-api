import { z } from 'zod'
import { prisma } from '../prisma.js'

// Foto enviada pelo painel (/fotos/1) ou link externo.
export const fotoUrlSchema = z
  .union(
    [z.string().regex(/^\/fotos\/\d{1,9}$/), z.url({ protocol: /^https$/ }).max(255)],
    'Foto inválida',
  )
  .nullable()

// Reconhece o formato pelo conteúdo, não pelo que o navegador informa.
export function tipoDaImagem(dados: Buffer) {
  if (dados.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg'
  if (dados.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png'
  if (dados.toString('latin1', 0, 4) === 'RIFF' && dados.toString('latin1', 8, 12) === 'WEBP') {
    return 'image/webp'
  }
  return null
}

// Remove a foto que deixou de ser usada.
export async function apagarFoto(url: string | null | undefined, atual: string | null = null) {
  const id = url !== atual && url?.match(/^\/fotos\/(\d+)$/)?.[1]
  if (id) await prisma.foto.deleteMany({ where: { id: Number(id) } })
}
