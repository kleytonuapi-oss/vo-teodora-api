import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { env } from '../env.js'

const sessaoSchema = z.object({
  sub: z.coerce.number().int(),
  perfil: z.enum(['CLIENTE', 'ARTESAO']),
})

export type Perfil = z.infer<typeof sessaoSchema>['perfil']
export type Sessao = { id: number; perfil: Perfil }

export function criarToken({ id, perfil }: Sessao) {
  return jwt.sign({ perfil }, env.JWT_SECRET, {
    subject: String(id),
    expiresIn: '8h',
    algorithm: 'HS256',
  })
}

export function lerToken(token: string): Sessao {
  const { sub, perfil } = sessaoSchema.parse(
    jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }),
  )
  return { id: sub, perfil }
}
