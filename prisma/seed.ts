import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// Dados fictícios: substituir pelos produtos reais da loja.
const produtos = [
  { nome: 'Doce de caju', descricao: 'Doce de caju artesanal em calda.', preco: '18.00', qtdEstoque: 20 },
  { nome: 'Castanha de caju torrada', descricao: 'Castanha torrada artesanalmente.', preco: '25.00', qtdEstoque: 15 },
  { nome: 'Cajuína', descricao: 'Bebida tradicional feita de caju.', preco: '12.00', qtdEstoque: 0 },
]

try {
  if ((await prisma.produto.count()) === 0) {
    await prisma.produto.createMany({ data: produtos })
  }
} finally {
  await prisma.$disconnect()
}
