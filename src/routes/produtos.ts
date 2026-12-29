import { Categoria, Prisma } from '@prisma/client'
import { Router } from 'express'
import { z } from 'zod'
import { apagarFoto, fotoUrlSchema } from '../lib/fotos.js'
import { autenticar } from '../middlewares/autenticar.js'
import { prisma } from '../prisma.js'

export const produtosRouter = Router()

const idSchema = z.coerce.number('Produto inválido').int().positive().max(2147483647)

const produtoSchema = z.object({
  nome: z.string('Informe o nome').trim().min(1, 'Informe o nome').max(100, 'Nome muito longo'),
  descricao: z
    .string('Informe a descrição')
    .trim()
    .min(1, 'Informe a descrição')
    .max(1000, 'Descrição muito longa'),
  categoria: z.enum(Categoria, 'Escolha a categoria'),
  preco: z
    .number('Informe o preço')
    .positive('O preço deve ser maior que zero')
    .max(99999999.99, 'Preço muito alto')
    .refine((valor) => Number(valor.toFixed(2)) === valor, 'Use no máximo 2 casas decimais'),
  qtdEstoque: z
    .number('Informe o estoque')
    .int('O estoque deve ser um número inteiro')
    .min(0, 'O estoque não pode ser negativo')
    .max(1000000, 'Estoque muito alto'),
  fotoUrl: fotoUrlSchema,
})

function naoEncontrado(erro: unknown) {
  return erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2025'
}

produtosRouter.get('/', async (_req, res) => {
  res.json(await prisma.produto.findMany({ orderBy: { nome: 'asc' } }))
})

produtosRouter.post('/', autenticar('ARTESAO'), async (req, res) => {
  const data = produtoSchema.parse(req.body)
  res.status(201).json(await prisma.produto.create({ data }))
})

produtosRouter.put('/:id', autenticar('ARTESAO'), async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const data = produtoSchema.parse(req.body)
  try {
    const anterior = await prisma.produto.findUnique({ where: { id } })
    const produto = await prisma.produto.update({ where: { id }, data })
    await apagarFoto(anterior?.fotoUrl, produto.fotoUrl)
    res.json(produto)
  } catch (erro) {
    if (!naoEncontrado(erro)) throw erro
    res.status(404).json({ erro: 'Produto não encontrado' })
  }
})

produtosRouter.delete('/:id', autenticar('ARTESAO'), async (req, res) => {
  const id = idSchema.parse(req.params.id)

  // O histórico de pedidos depende do produto.
  if (await prisma.itemPedido.findFirst({ where: { produtoId: id } })) {
    res.status(409).json({ erro: 'Este produto já tem pedidos. Zere o estoque em vez de excluir.' })
    return
  }

  try {
    const { fotoUrl } = await prisma.produto.delete({ where: { id } })
    await apagarFoto(fotoUrl)
    res.status(204).end()
  } catch (erro) {
    if (!naoEncontrado(erro)) throw erro
    res.status(404).json({ erro: 'Produto não encontrado' })
  }
})
