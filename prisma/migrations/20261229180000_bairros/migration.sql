-- CreateTable
CREATE TABLE "bairros" (
    "id_bairro" SERIAL NOT NULL,
    "nome" VARCHAR(80) NOT NULL,

    CONSTRAINT "bairros_pkey" PRIMARY KEY ("id_bairro")
);

-- CreateIndex
CREATE UNIQUE INDEX "bairros_nome_key" ON "bairros"("nome");

-- AlterTable: guarda o nome, para o pedido não mudar se o bairro for removido.
ALTER TABLE "pedidos" ADD COLUMN "bairro_entrega" VARCHAR(80);

-- Bairro inicial. O artesão inclui os demais pelo painel.
INSERT INTO "bairros" ("nome") VALUES ('Centro');
