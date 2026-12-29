-- CreateTable
CREATE TABLE "configuracoes" (
    "id_configuracao" INTEGER NOT NULL DEFAULT 1,
    "whatsapp" VARCHAR(11),
    "instagram" VARCHAR(30),
    "email" VARCHAR(150),
    "logo_url" VARCHAR(255),
    "cobrar_taxa_pix" BOOLEAN NOT NULL DEFAULT false,
    "taxa_pix" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "asaas_chave" TEXT,
    "asaas_webhook_id" VARCHAR(50),
    "asaas_webhook_token" VARCHAR(64),

    CONSTRAINT "configuracoes_pkey" PRIMARY KEY ("id_configuracao")
);

-- CreateTable
CREATE TABLE "fotos" (
    "id_foto" SERIAL NOT NULL,
    "tipo" VARCHAR(20) NOT NULL,
    "dados" BYTEA NOT NULL,

    CONSTRAINT "fotos_pkey" PRIMARY KEY ("id_foto")
);

-- AlterTable: taxa combinada quando o cliente fez o pedido.
ALTER TABLE "pedidos" ADD COLUMN "taxa_pix" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- Contatos da logo. O artesão altera pelo painel.
INSERT INTO "configuracoes" ("whatsapp", "instagram") VALUES ('86981151180', 'produtos_voteodora');
