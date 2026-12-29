import 'dotenv/config'
import { PrismaClient, type Prisma } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

// Dados fictícios: substituir pelos produtos reais da loja.
const produtos: Prisma.ProdutoCreateManyInput[] = [
  { nome: 'Doce de caju', descricao: 'Doce de caju artesanal em calda.', categoria: 'DOCES', preco: '18.00', qtdEstoque: 20 },
  { nome: 'Castanha de caju torrada', descricao: 'Castanha torrada artesanalmente.', categoria: 'CASTANHAS', preco: '25.00', qtdEstoque: 15 },
  { nome: 'Cajuína', descricao: 'Bebida tradicional feita de caju.', categoria: 'BEBIDAS', preco: '12.00', qtdEstoque: 0 },
]

try {
  if ((await prisma.produto.count()) === 0) {
    await prisma.produto.createMany({ data: produtos })
  }

  const { ARTESAO_NOME, ARTESAO_SENHA } = process.env
  const email = process.env.ARTESAO_EMAIL?.trim().toLowerCase()
  if (email && ARTESAO_SENHA) {
    if (ARTESAO_SENHA.length < 8) throw new Error('ARTESAO_SENHA deve ter pelo menos 8 caracteres')
    await prisma.artesao.upsert({
      where: { email },
      update: {},
      create: {
        nome: ARTESAO_NOME || 'Artesão',
        email,
        senhaHash: await bcrypt.hash(ARTESAO_SENHA, 10),
      },
    })
  } else {
    console.warn('Artesão não criado: preencha ARTESAO_EMAIL e ARTESAO_SENHA')
  }
} finally {
  await prisma.$disconnect()
}
