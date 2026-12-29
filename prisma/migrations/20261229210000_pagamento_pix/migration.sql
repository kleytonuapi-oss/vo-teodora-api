-- AlterTable
ALTER TABLE "clientes" ADD COLUMN "id_asaas" VARCHAR(50);

-- AlterTable
ALTER TABLE "pedidos" ADD COLUMN "id_cobranca" VARCHAR(50),
ADD COLUMN "pago_em" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "pedidos_id_cobranca_key" ON "pedidos"("id_cobranca");
