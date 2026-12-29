import 'dotenv/config'
import { z } from 'zod'

export const env = z
  .object({
    PORT: z.coerce.number().default(3333),
    DATABASE_URL: z.string().min(1),
    JWT_SECRET: z.string().min(32),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:5173')
      .transform((valor) => valor.split(',').map((origem) => origem.trim())),
    // Pagamento por Pix, no ambiente de testes do Asaas.
    ASAAS_URL: z.url().default('https://api-sandbox.asaas.com/v3'),
    // Endereço público da API, preenchido pelo Render.
    RENDER_EXTERNAL_URL: z.url().default('http://localhost:3333'),
  })
  .parse(process.env)
