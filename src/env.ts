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
  })
  .parse(process.env)
