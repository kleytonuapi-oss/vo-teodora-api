import 'dotenv/config'
import { z } from 'zod'

// No .env.example as chaves opcionais vêm vazias.
const opcional = z
  .string()
  .trim()
  .transform((valor) => valor || undefined)
  .optional()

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
    ASAAS_API_KEY: opcional,
    ASAAS_WEBHOOK_TOKEN: opcional.pipe(z.string().min(32).optional()),
  })
  .parse(process.env)
