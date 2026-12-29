import { Router } from 'express'
import { prisma } from '../prisma.js'

export const produtosRouter = Router()

produtosRouter.get('/', async (_req, res) => {
  res.json(await prisma.produto.findMany({ orderBy: { nome: 'asc' } }))
})
