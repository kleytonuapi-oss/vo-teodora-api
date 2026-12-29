import { Prisma } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { fimDoDia, hoje, inicioDoDia } from '../lib/datas.js'
import type { Sessao } from '../lib/token.js'
import { autenticar } from '../middlewares/autenticar.js'
import { prisma } from '../prisma.js'

export const painelRouter = Router()

painelRouter.use(autenticar('ARTESAO'))

const idSchema = z.coerce.number('Pedido inválido').int().positive().max(2147483647)
const situacaoSchema = z.object({
  status: z.enum(['PENDENTE', 'EM_PRODUCAO', 'ENTREGUE'], 'Situação inválida'),
})

const dataSchema = z.iso.date('Data inválida').optional()
const periodoSchema = z
  .object({ de: dataSchema, ate: dataSchema })
  .refine(({ de, ate }) => !de || !ate || de <= ate, 'A data inicial deve vir antes da final')

const acessoSchema = z.object({
  senhaAtual: z.string('Informe a senha atual').min(1, 'Informe a senha atual'),
  email: z
    .string('Informe o e-mail')
    .trim()
    .toLowerCase()
    .max(150, 'E-mail muito longo')
    .pipe(z.email('E-mail inválido')),
  // Vazia mantém a senha atual. O bcrypt considera somente os primeiros 72 bytes.
  novaSenha: z
    .string()
    .refine((valor) => !valor || valor.length >= 8, 'A senha deve ter pelo menos 8 caracteres')
    .refine((valor) => Buffer.byteLength(valor) <= 72, 'Senha muito longa')
    .default(''),
})

const limiteDeTentativas = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas. Aguarde alguns minutos.' },
})

painelRouter.get('/acesso', async (_req, res) => {
  const { id } = res.locals.sessao as Sessao
  res.json(
    await prisma.artesao.findUniqueOrThrow({ where: { id }, select: { email: true } }),
  )
})

painelRouter.put('/acesso', limiteDeTentativas, async (req, res) => {
  const { id } = res.locals.sessao as Sessao
  const { senhaAtual, email, novaSenha } = acessoSchema.parse(req.body)
  const artesao = await prisma.artesao.findUniqueOrThrow({ where: { id } })

  if (!(await bcrypt.compare(senhaAtual, artesao.senhaHash))) {
    res.status(400).json({ erro: 'A senha atual está incorreta' })
    return
  }
  const emUso =
    (await prisma.cliente.findUnique({ where: { email } })) ??
    (await prisma.artesao.findFirst({ where: { email, id: { not: id } } }))
  if (emUso) {
    res.status(409).json({ erro: 'Este e-mail já está em uso' })
    return
  }
  await prisma.artesao.update({
    where: { id },
    data: { email, ...(novaSenha && { senhaHash: await bcrypt.hash(novaSenha, 10) }) },
  })
  res.json({ email })
})

painelRouter.get('/resumo', async (_req, res) => {
  const dia = hoje()
  const { estoqueMinimo } = await prisma.configuracao.findUniqueOrThrow({ where: { id: 1 } })
  const [pedidosHoje, emProducao, estoqueBaixo] = await Promise.all([
    prisma.pedido.count({ where: { dataPedido: { gte: inicioDoDia(dia), lt: fimDoDia(dia) } } }),
    prisma.pedido.count({ where: { status: 'EM_PRODUCAO' } }),
    prisma.produto.count({ where: { qtdEstoque: { lte: estoqueMinimo } } }),
  ])
  res.json({ pedidosHoje, emProducao, estoqueBaixo, estoqueMinimo })
})

const dadosDoPedido = {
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
} satisfies Prisma.PedidoDefaultArgs

// Primeiro os pedidos em aberto, por ordem de chegada; depois as últimas entregas.
painelRouter.get('/pedidos', async (_req, res) => {
  const [abertos, entregues] = await Promise.all([
    prisma.pedido.findMany({
      ...dadosDoPedido,
      where: { status: { not: 'ENTREGUE' } },
      orderBy: [{ status: 'asc' }, { id: 'asc' }],
    }),
    prisma.pedido.findMany({
      ...dadosDoPedido,
      where: { status: 'ENTREGUE' },
      orderBy: { id: 'desc' },
      take: 100,
    }),
  ])
  res.json([...abertos, ...entregues])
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

painelRouter.get('/relatorio', async (req, res) => {
  const { de, ate } = periodoSchema.parse(req.query)
  const noPeriodo = {
    dataPedido: { ...(de && { gte: inicioDoDia(de) }), ...(ate && { lt: fimDoDia(ate) }) },
  }
  const [totais, pagos, situacoes, vendidos] = await Promise.all([
    prisma.pedido.aggregate({ where: noPeriodo, _count: true, _sum: { valorTotal: true } }),
    prisma.pedido.aggregate({
      where: { ...noPeriodo, pagoEm: { not: null } },
      _sum: { valorTotal: true },
    }),
    prisma.pedido.groupBy({ by: ['status'], where: noPeriodo, _count: true }),
    prisma.itemPedido.groupBy({
      by: ['produtoId'],
      where: { pedido: noPeriodo },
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
