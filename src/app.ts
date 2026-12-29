import cors from 'cors'
import express, { type ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import { env } from './env.js'
import { produtosRouter } from './routes/produtos.js'

export const app = express()

app.use(helmet())
app.use(cors({ origin: env.CORS_ORIGINS }))
app.use(express.json())

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})
app.use('/produtos', produtosRouter)

app.use((_req, res) => {
  res.status(404).json({ erro: 'Rota não encontrada' })
})

const tratarErro: ErrorRequestHandler = (erro, _req, res, _next) => {
  console.error(erro)
  res.status(500).json({ erro: 'Erro interno do servidor' })
}
app.use(tratarErro)
