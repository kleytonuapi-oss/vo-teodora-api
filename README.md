# Produtos Vó Teodora: API

API da loja de produtos artesanais de caju de São João da Serra - PI. Projeto Integrador II, Tecnologia em Sistemas para Internet (UESPI/UAPI).

Interface: https://github.com/kleytonuapi-oss/vo-teodora-ui

## Projeto publicado

- Site: https://vo-teodora-ui.vercel.app
- API: https://vo-teodora-api.onrender.com/health

## Tecnologias

Node.js, Express, TypeScript, Prisma e PostgreSQL.

## Como rodar

Requisitos: Node.js 22 e Docker.

1. Copie `.env.example` para `.env` e preencha `JWT_SECRET`, `ARTESAO_EMAIL` e `ARTESAO_SENHA`.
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
| POST | `/clientes` | Cadastra o cliente e inicia a sessão |
| POST | `/login` | Login de cliente ou artesão |
| GET | `/perfil` | Dados do cliente logado |
| POST | `/produtos` | Cadastra um produto (artesão) |
| PUT | `/produtos/:id` | Edita produto e estoque (artesão) |
| DELETE | `/produtos/:id` | Exclui um produto sem pedidos (artesão) |
| GET | `/bairros` | Lista os bairros atendidos na entrega |
| POST | `/bairros` | Inclui um bairro atendido (artesão) |
| DELETE | `/bairros/:id` | Remove um bairro atendido (artesão) |
| POST | `/fotos` | Envia uma foto (artesão) |
| GET | `/fotos/:id` | Mostra uma foto enviada |
| GET | `/configuracoes` | Contatos e logo da loja |
| PUT | `/configuracoes` | Altera os contatos e a logo (artesão) |
| GET, PUT, DELETE | `/configuracoes/pix` | Consulta, liga e desliga o Pix (artesão) |
| PUT | `/configuracoes/taxa` | Define se o cliente paga a taxa do Pix (artesão) |
| PUT | `/configuracoes/estoque` | Define a quantidade do aviso de estoque baixo (artesão) |
| POST | `/pedidos` | Faz um pedido e baixa o estoque (cliente) |
| GET | `/pedidos` | Histórico de pedidos do cliente |
| POST | `/pedidos/:id/pagamento` | Gera o Pix do pedido (cliente) |
| GET | `/pedidos/:id/pagamento` | Informa se o pedido foi pago (cliente) |
| POST | `/webhooks/asaas` | Recebe a confirmação de pagamento do Asaas |
| GET | `/painel/pedidos` | Pedidos da loja (artesão) |
| PATCH | `/painel/pedidos/:id` | Altera a situação do pedido (artesão) |
| GET | `/painel/resumo` | Pedidos de hoje, em produção e estoque baixo (artesão) |
| GET | `/painel/relatorio?de=&ate=` | Relatório de vendas, total ou por período (artesão) |
| GET, PUT | `/painel/acesso` | E-mail e senha do artesão |

As rotas protegidas recebem o cabeçalho `Authorization: Bearer <token>`.

## Pagamento por Pix

Usa o ambiente de testes do Asaas, sem dinheiro real. O artesão liga o Pix em Configurações, no painel, com a chave de API da conta criada em https://sandbox.asaas.com. A chave é guardada cifrada, e o webhook que confirma os pagamentos é criado automaticamente. Sem a chave, a loja funciona sem o Pix.

## Testes

```bash
npm test
```
