import { Prisma } from '@prisma/client'
import { Router } from 'express'
import { z } from 'zod'
import { autenticar } from '../middlewares/autenticar.js'
import { prisma } from '../prisma.js'

// Bairros da zona urbana onde a loja entrega.
export const bairrosRouter = Router()

const idSchema = z.coerce.number('Bairro inválido').int().positive().max(2147483647)
const bairroSchema = z.object({
  nome: z
    .string('Informe o nome do bairro')
    .trim()
    .min(2, 'Informe o nome do bairro')
    .max(80, 'Nome muito longo')
    .transform((nome) => nome.replace(/\s+/g, ' ')),
})

function erroDoBanco(erro: unknown, codigo: string) {
  return erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === codigo
}

bairrosRouter.get('/', async (_req, res) => {
  res.json(await prisma.bairro.findMany({ orderBy: { nome: 'asc' } }))
})

bairrosRouter.post('/', autenticar('ARTESAO'), async (req, res) => {
  const { nome } = bairroSchema.parse(req.body)
  const repetido = { erro: 'Este bairro já está na lista' }

  if (await prisma.bairro.findFirst({ where: { nome: { equals: nome, mode: 'insensitive' } } })) {
    res.status(409).json(repetido)
    return
  }
  try {
    res.status(201).json(await prisma.bairro.create({ data: { nome } }))
  } catch (erro) {
    if (!erroDoBanco(erro, 'P2002')) throw erro
    res.status(409).json(repetido)
  }
})

bairrosRouter.delete('/:id', autenticar('ARTESAO'), async (req, res) => {
  const id = idSchema.parse(req.params.id)
  try {
    await prisma.bairro.delete({ where: { id } })
    res.status(204).end()
  } catch (erro) {
    if (!erroDoBanco(erro, 'P2025')) throw erro
    res.status(404).json({ erro: 'Bairro não encontrado' })
  }
})
