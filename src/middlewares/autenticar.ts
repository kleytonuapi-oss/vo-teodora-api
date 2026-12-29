import type { RequestHandler } from 'express'
import { lerToken, type Perfil, type Sessao } from '../lib/token.js'

// Exige login. Se um perfil for informado, só ele pode acessar a rota.
export function autenticar(perfil?: Perfil): RequestHandler {
  return (req, res, next) => {
    const [tipo, token] = (req.headers.authorization ?? '').split(' ')
    let sessao: Sessao
    try {
      if (tipo !== 'Bearer' || !token) throw new Error('Token ausente')
      sessao = lerToken(token)
    } catch {
      res.status(401).json({ erro: 'Faça login para continuar' })
      return
    }
    if (perfil && sessao.perfil !== perfil) {
      res.status(403).json({ erro: 'Você não tem acesso a esta área' })
      return
    }
    res.locals.sessao = sessao
    next()
  }
}
