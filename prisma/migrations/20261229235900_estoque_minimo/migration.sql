-- AlterTable: o painel avisa quando o estoque chega a esta quantidade.
ALTER TABLE "configuracoes" ADD COLUMN "estoque_minimo" INTEGER NOT NULL DEFAULT 5;
