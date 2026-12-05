CREATE TABLE "ProductionEntry" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "orderId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "line" TEXT NOT NULL DEFAULT '',
    "cut" INTEGER NOT NULL DEFAULT 0,
    "sewn" INTEGER NOT NULL DEFAULT 0,
    "finished" INTEGER NOT NULL DEFAULT 0,
    "packed" INTEGER NOT NULL DEFAULT 0,
    "rejected" INTEGER NOT NULL DEFAULT 0,
    "userName" TEXT NOT NULL,
    CONSTRAINT "ProductionEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ProductionEntry_orgId_idx" ON "ProductionEntry"("orgId");
CREATE INDEX "ProductionEntry_orderId_idx" ON "ProductionEntry"("orderId");
ALTER TABLE "ProductionEntry" ADD CONSTRAINT "ProductionEntry_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
