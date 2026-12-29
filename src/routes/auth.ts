import { Prisma } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { cpfValido, limparCpf } from '../lib/cpf.js'
import { criarToken, type Sessao } from '../lib/token.js'
import { autenticar } from '../middlewares/autenticar.js'
import { prisma } from '../prisma.js'

export const authRouter = Router()

const email = z
  .string('Informe o e-mail')
  .trim()
  .toLowerCase()
  .max(150, 'E-mail muito longo')
  .pipe(z.email('E-mail inválido'))

const cadastroSchema = z.object({
  nome: z
    .string('Informe o nome completo')
    .trim()
    .max(100, 'Nome muito longo')
    .regex(/\S+\s+\S+/, 'Informe o nome completo'),
  cpf: z.string('Informe o CPF').transform(limparCpf).refine(cpfValido, 'CPF inválido'),
  email,
  telefone: z
    .string('Informe o telefone')
    .transform((valor) => valor.replace(/\D/g, ''))
    .refine((valor) => /^\d{10,11}$/.test(valor), 'Informe o telefone com DDD'),
  endereco: z
    .string('Informe o endereço')
    .trim()
    .min(5, 'Informe o endereço completo')
    .max(255, 'Endereço muito longo'),
  // O bcrypt considera somente os primeiros 72 bytes da senha.
  senha: z
    .string('Informe a senha')
    .min(8, 'A senha deve ter pelo menos 8 caracteres')
    .refine((valor) => Buffer.byteLength(valor) <= 72, 'Senha muito longa'),
})

const loginSchema = z.object({ email, senha: z.string('Informe a senha').min(1, 'Informe a senha') })

const limiteDeTentativas = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas. Aguarde alguns minutos.' },
})

function abrirSessao(nome: string, sessao: Sessao) {
  return { token: criarToken(sessao), usuario: { ...sessao, nome } }
}

authRouter.post('/clientes', limiteDeTentativas, async (req, res) => {
  const { senha, ...dados } = cadastroSchema.parse(req.body)
  const repetido = { erro: 'CPF ou e-mail já cadastrado' }

  if (await prisma.artesao.findUnique({ where: { email: dados.email } })) {
    res.status(409).json(repetido)
    return
  }

  try {
    const cliente = await prisma.cliente.create({
      data: { ...dados, senhaHash: await bcrypt.hash(senha, 10) },
    })
    res.status(201).json(abrirSessao(cliente.nome, { id: cliente.id, perfil: 'CLIENTE' }))
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
      res.status(409).json(repetido)
      return
    }
    throw erro
  }
})

authRouter.post('/login', limiteDeTentativas, async (req, res) => {
  const { email, senha } = loginSchema.parse(req.body)

  const artesao = await prisma.artesao.findUnique({ where: { email } })
  const conta = artesao ?? (await prisma.cliente.findUnique({ where: { email } }))

  if (!conta || !(await bcrypt.compare(senha, conta.senhaHash))) {
    res.status(401).json({ erro: 'E-mail ou senha incorretos' })
    return
  }
  res.json(abrirSessao(conta.nome, { id: conta.id, perfil: artesao ? 'ARTESAO' : 'CLIENTE' }))
})

authRouter.get('/perfil', autenticar('CLIENTE'), async (_req, res) => {
  const { id } = res.locals.sessao as Sessao
  const cliente = await prisma.cliente.findUnique({
    where: { id },
    select: { nome: true, email: true, telefone: true, endereco: true },
  })
  if (!cliente) {
    res.status(401).json({ erro: 'Faça login para continuar' })
    return
  }
  res.json(cliente)
})
