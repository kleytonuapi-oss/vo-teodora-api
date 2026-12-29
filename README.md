# Produtos Vó Teodora: API

API da loja de produtos artesanais de caju de São João da Serra - PI. Projeto Integrador II, Tecnologia em Sistemas para Internet (UESPI/UAPI).

Interface: https://github.com/kleytonuapi-oss/vo-teodora-ui

## Tecnologias

Node.js, Express, TypeScript, Prisma e PostgreSQL.

## Como rodar

Requisitos: Node.js 22 e Docker.

1. Copie `.env.example` para `.env`.
2. Execute:

```bash
npm install
docker compose up -d
npm run db:deploy
npm run db:seed
npm run dev
```

A API abre em http://localhost:3333.

## Rotas

| Método | Rota | Descrição |
|---|---|---|
| GET | `/health` | Verifica se a API está no ar |
| GET | `/produtos` | Lista os produtos do catálogo |
