import cors from 'cors'
import express, { type ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import { ZodError } from 'zod'
import { env } from './env.js'
import { authRouter } from './routes/auth.js'
import { bairrosRouter } from './routes/bairros.js'
import { configuracoesRouter } from './routes/configuracoes.js'
import { fotosRouter } from './routes/fotos.js'
import { pagamentosRouter } from './routes/pagamentos.js'
import { painelRouter } from './routes/painel.js'
import { pedidosRouter } from './routes/pedidos.js'
import { produtosRouter } from './routes/produtos.js'

export const app = express()

// O Render fica à frente da API: usa o IP real do visitante no limite de tentativas.
app.set('trust proxy', 1)

app.use(helmet())
app.use(cors({ origin: env.CORS_ORIGINS }))
app.use(express.json())

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})
app.use(authRouter)
app.use(pagamentosRouter)
app.use('/produtos', produtosRouter)
app.use('/bairros', bairrosRouter)
app.use('/fotos', fotosRouter)
app.use('/configuracoes', configuracoesRouter)
app.use('/pedidos', pedidosRouter)
app.use('/painel', painelRouter)

app.use((_req, res) => {
  res.status(404).json({ erro: 'Rota não encontrada' })
})

const tratarErro: ErrorRequestHandler = (erro, _req, res, _next) => {
  if (erro instanceof ZodError) {
    res.status(400).json({ erro: erro.issues[0]?.message ?? 'Dados inválidos' })
    return
  }
  if (erro.status >= 400 && erro.status < 500) {
    res.status(erro.status).json({ erro: 'Requisição inválida' })
    return
  }
  console.error(erro)
  res.status(500).json({ erro: 'Erro interno do servidor' })
}
app.use(tratarErro)
