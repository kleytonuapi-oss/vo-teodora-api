import { Prisma } from '@prisma/client'
import { Router } from 'express'
import { z } from 'zod'
import { obterChave, taxaDoCliente } from '../lib/asaas.js'
import type { Sessao } from '../lib/token.js'
import { autenticar } from '../middlewares/autenticar.js'
import { prisma } from '../prisma.js'

export const pedidosRouter = Router()

const pedidoSchema = z.object({
  enderecoEntrega: z
    .string('Informe o endereço de entrega')
    .trim()
    .min(5, 'Informe o endereço completo')
    .max(255, 'Endereço muito longo'),
  bairroId: z.number('Escolha o bairro de entrega').int().positive().max(2147483647),
  itens: z
    .array(
      z.object({
        produtoId: z.number('Produto inválido').int().positive().max(2147483647),
        quantidade: z.number('Quantidade inválida').int().min(1, 'Quantidade inválida').max(1000),
      }),
      'O carrinho está vazio',
    )
    .min(1, 'O carrinho está vazio')
    .max(50, 'Muitos produtos no carrinho')
    .refine(
      (itens) => new Set(itens.map((item) => item.produtoId)).size === itens.length,
      'Há produtos repetidos no carrinho',
    ),
})

const detalhes = {
  itens: {
    orderBy: { id: 'asc' },
    select: {
      id: true,
      quantidade: true,
      precoUnitario: true,
      produto: { select: { nome: true } },
    },
  },
} satisfies Prisma.PedidoInclude

// O cliente não precisa do código interno da cobrança.
const omit = { cobrancaId: true } satisfies Prisma.PedidoOmit

function comPagamento<T extends { pagoEm: Date | null }>(pedido: T, pixAtivo: boolean) {
  return { ...pedido, podePagar: pixAtivo && !pedido.pagoEm }
}

class ErroEstoque extends Error {}

pedidosRouter.post('/', autenticar('CLIENTE'), async (req, res) => {
  const { id: clienteId } = res.locals.sessao as Sessao
  const { enderecoEntrega, bairroId, itens } = pedidoSchema.parse(req.body)
  const bairro = await prisma.bairro.findUnique({ where: { id: bairroId } })
  if (!bairro) {
    res.status(422).json({
      erro: 'Ainda não entregamos nesse bairro. Escolha outro ou combine a entrega com o vendedor.',
    })
    return
  }

  const taxaPix = await taxaDoCliente()

  // A ordem fixa evita que dois pedidos simultâneos travem um ao outro.
  itens.sort((a, b) => a.produtoId - b.produtoId)

  try {
    const pedido = await prisma.$transaction(
      async (tx) => {
        let valorTotal = new Prisma.Decimal(0)
        const novosItens = []

        for (const { produtoId, quantidade } of itens) {
          // Só baixa o estoque se ainda houver quantidade suficiente.
          const { count } = await tx.produto.updateMany({
            where: { id: produtoId, qtdEstoque: { gte: quantidade } },
            data: { qtdEstoque: { decrement: quantidade } },
          })
          const produto = await tx.produto.findUnique({ where: { id: produtoId } })
          if (!produto) throw new ErroEstoque('Um dos produtos não está mais disponível')
          if (count === 0) {
            throw new ErroEstoque(
              produto.qtdEstoque === 0
                ? `${produto.nome} está esgotado`
                : `${produto.nome}: a quantidade máxima disponível é ${produto.qtdEstoque}`,
            )
          }
          valorTotal = valorTotal.add(produto.preco.mul(quantidade))
          novosItens.push({ produtoId, quantidade, precoUnitario: produto.preco })
        }

        return tx.pedido.create({
          data: {
            clienteId,
            enderecoEntrega,
            bairroEntrega: bairro.nome,
            valorTotal,
            taxaPix,
            itens: { create: novosItens },
          },
          include: detalhes,
          omit,
        })
      },
      { timeout: 15000 },
    )
    res.status(201).json(comPagamento(pedido, (await obterChave()) !== null))
  } catch (erro) {
    if (!(erro instanceof ErroEstoque)) throw erro
    res.status(409).json({ erro: erro.message })
  }
})

pedidosRouter.get('/', autenticar('CLIENTE'), async (_req, res) => {
  const { id: clienteId } = res.locals.sessao as Sessao
  const pedidos = await prisma.pedido.findMany({
    where: { clienteId },
    orderBy: { id: 'desc' },
    include: detalhes,
    omit,
  })
  const pixAtivo = (await obterChave()) !== null
  res.json(pedidos.map((pedido) => comPagamento(pedido, pixAtivo)))
})
