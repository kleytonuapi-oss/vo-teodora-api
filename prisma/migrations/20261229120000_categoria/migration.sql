-- CreateEnum
CREATE TYPE "Categoria" AS ENUM ('DOCES', 'CASTANHAS', 'BEBIDAS');

-- AlterTable
ALTER TABLE "produtos" ADD COLUMN "categoria" "Categoria";

-- Classifica os produtos já cadastrados. O artesão pode corrigir pelo painel.
UPDATE "produtos" SET "categoria" = CASE
    WHEN "nome" ILIKE '%doce%' THEN 'DOCES'::"Categoria"
    WHEN "nome" ILIKE '%castanha%' THEN 'CASTANHAS'::"Categoria"
    WHEN "nome" ILIKE '%caju_na%' OR "nome" ILIKE '%suco%' THEN 'BEBIDAS'::"Categoria"
    ELSE 'DOCES'::"Categoria"
END;

ALTER TABLE "produtos" ALTER COLUMN "categoria" SET NOT NULL;
