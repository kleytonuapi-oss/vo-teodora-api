import express, { Router } from 'express'
import { z } from 'zod'
import { tipoDaImagem } from '../lib/fotos.js'
import { autenticar } from '../middlewares/autenticar.js'
import { prisma } from '../prisma.js'

export const fotosRouter = Router()

const idSchema = z.coerce.number('Foto inválida').int().positive().max(2147483647)

fotosRouter.post(
  '/',
  autenticar('ARTESAO'),
  express.raw({ type: 'image/*', limit: '2mb' }),
  async (req, res) => {
    const dados: unknown = req.body
    const tipo = Buffer.isBuffer(dados) ? tipoDaImagem(dados) : null
    if (!tipo) {
      res.status(400).json({ erro: 'Envie uma foto em JPG, PNG ou WebP' })
      return
    }
    const { id } = await prisma.foto.create({
      data: { tipo, dados: new Uint8Array(dados as Buffer) },
      select: { id: true },
    })
    res.status(201).json({ url: `/fotos/${id}` })
  },
)

fotosRouter.get('/:id', async (req, res) => {
  const foto = await prisma.foto.findUnique({ where: { id: idSchema.parse(req.params.id) } })
  if (!foto) {
    res.status(404).json({ erro: 'Foto não encontrada' })
    return
  }
  // Uma foto nunca muda: trocar a imagem cria outro endereço.
  res.set({
    'Content-Type': foto.tipo,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  })
  res.send(Buffer.from(foto.dados))
})
