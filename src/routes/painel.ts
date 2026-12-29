import { Prisma } from '@prisma/client'
import { Router } from 'express'
import { z } from 'zod'
import { autenticar } from '../middlewares/autenticar.js'
import { prisma } from '../prisma.js'

export const painelRouter = Router()

painelRouter.use(autenticar('ARTESAO'))

const idSchema = z.coerce.number('Pedido inválido').int().positive().max(2147483647)
const situacaoSchema = z.object({
  status: z.enum(['PENDENTE', 'EM_PRODUCAO', 'ENTREGUE'], 'Situação inválida'),
})

painelRouter.get('/pedidos', async (_req, res) => {
  res.json(
    await prisma.pedido.findMany({
      orderBy: { id: 'desc' },
      take: 200,
      omit: { cobrancaId: true },
      include: {
        cliente: { select: { nome: true, telefone: true } },
        itens: {
          orderBy: { id: 'asc' },
          select: {
            id: true,
            quantidade: true,
            precoUnitario: true,
            produto: { select: { nome: true } },
          },
        },
      },
    }),
  )
})

painelRouter.patch('/pedidos/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { status } = situacaoSchema.parse(req.body)
  try {
    res.json(
      await prisma.pedido.update({
        where: { id },
        data: { status },
        select: { id: true, status: true },
      }),
    )
  } catch (erro) {
    if (!(erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2025')) throw erro
    res.status(404).json({ erro: 'Pedido não encontrado' })
  }
})

painelRouter.get('/relatorio', async (_req, res) => {
  const [totais, pagos, situacoes, vendidos] = await Promise.all([
    prisma.pedido.aggregate({ _count: true, _sum: { valorTotal: true } }),
    prisma.pedido.aggregate({ where: { pagoEm: { not: null } }, _sum: { valorTotal: true } }),
    prisma.pedido.groupBy({ by: ['status'], _count: true }),
    prisma.itemPedido.groupBy({
      by: ['produtoId'],
      _sum: { quantidade: true },
      orderBy: { _sum: { quantidade: 'desc' } },
      take: 5,
    }),
  ])
  const produtos = await prisma.produto.findMany({
    where: { id: { in: vendidos.map((item) => item.produtoId) } },
    select: { id: true, nome: true },
  })
  const contar = (status: string) => situacoes.find((item) => item.status === status)?._count ?? 0

  res.json({
    totalVendido: totais._sum.valorTotal ?? '0',
    totalPago: pagos._sum.valorTotal ?? '0',
    pedidos: totais._count,
    porSituacao: {
      PENDENTE: contar('PENDENTE'),
      EM_PRODUCAO: contar('EM_PRODUCAO'),
      ENTREGUE: contar('ENTREGUE'),
    },
    maisVendidos: vendidos.map((item) => ({
      produtoId: item.produtoId,
      nome: produtos.find((produto) => produto.id === item.produtoId)?.nome ?? '',
      quantidade: item._sum.quantidade ?? 0,
    })),
  })
})
