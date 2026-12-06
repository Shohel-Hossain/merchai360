CREATE TABLE "LetterOfCredit" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lcNo" TEXT NOT NULL,
    "orderId" TEXT,
    "bank" TEXT NOT NULL DEFAULT '',
    "currency" TEXT NOT NULL,
    "amount" DECIMAL(18,4) NOT NULL,
    "issueDate" DATE,
    "latestShipment" DATE NOT NULL,
    "expiryDate" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "notes" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "LetterOfCredit_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LetterOfCredit_orgId_lcNo_key" ON "LetterOfCredit"("orgId", "lcNo");
CREATE INDEX "LetterOfCredit_orgId_idx" ON "LetterOfCredit"("orgId");
ALTER TABLE "LetterOfCredit" ADD CONSTRAINT "LetterOfCredit_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "Inspection" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "orderId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "stage" TEXT NOT NULL,
    "lotSize" INTEGER NOT NULL,
    "sampleSize" INTEGER NOT NULL,
    "majorAql" TEXT NOT NULL,
    "majorAccept" INTEGER NOT NULL,
    "minorAccept" INTEGER NOT NULL,
    "critical" INTEGER NOT NULL DEFAULT 0,
    "major" INTEGER NOT NULL DEFAULT 0,
    "minor" INTEGER NOT NULL DEFAULT 0,
    "result" TEXT NOT NULL,
    "inspector" TEXT NOT NULL DEFAULT '',
    "comments" TEXT NOT NULL DEFAULT '',
    "userName" TEXT NOT NULL,
    CONSTRAINT "Inspection_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Inspection_orgId_idx" ON "Inspection"("orgId");
CREATE INDEX "Inspection_orderId_idx" ON "Inspection"("orderId");
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
