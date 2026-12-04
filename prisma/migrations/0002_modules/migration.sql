CREATE TYPE "OrderStatus" AS ENUM ('NEW', 'CONFIRMED', 'IN_PRODUCTION', 'SHIPPED', 'CLOSED', 'CANCELLED');

CREATE TYPE "ProductType" AS ENUM ('KNIT', 'WOVEN', 'SWEATER');

CREATE TYPE "TaskStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'DONE');

CREATE TYPE "SampleType" AS ENUM ('DEVELOPMENT', 'PROTO', 'FIT', 'SIZE_SET', 'PP', 'TOP', 'SHIPMENT', 'PHOTO');

CREATE TYPE "SampleStatus" AS ENUM ('REQUESTED', 'IN_PROGRESS', 'SUBMITTED', 'APPROVED', 'REJECTED');

CREATE TYPE "MaterialType" AS ENUM ('YARN', 'FABRIC', 'TRIM', 'ACCESSORY', 'PACKAGING');

CREATE TYPE "BookingStatus" AS ENUM ('REQUISITION', 'BOOKED', 'PARTIAL', 'IN_HOUSE', 'CANCELLED');

CREATE TYPE "CostStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');

CREATE TABLE "Buyer" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "name" TEXT NOT NULL,
  "country" TEXT NOT NULL DEFAULT '',
  "contactPerson" TEXT NOT NULL DEFAULT '',
  "email" TEXT NOT NULL DEFAULT '',
  "phone" TEXT NOT NULL DEFAULT '',
  "productCategories" TEXT NOT NULL DEFAULT '',
  "requirements" TEXT NOT NULL DEFAULT '',
  "communication" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "Buyer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Supplier" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "name" TEXT NOT NULL,
  "country" TEXT NOT NULL DEFAULT '',
  "contactPerson" TEXT NOT NULL DEFAULT '',
  "email" TEXT NOT NULL DEFAULT '',
  "phone" TEXT NOT NULL DEFAULT '',
  "productCategories" TEXT NOT NULL DEFAULT '',
  "leadTimeDays" INTEGER,
  "rating" INTEGER,
  "performance" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Order" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "buyerId" TEXT NOT NULL,
  "internalNo" TEXT NOT NULL,
  "buyerPo" TEXT NOT NULL,
  "styleNo" TEXT NOT NULL,
  "productCategory" TEXT NOT NULL DEFAULT '',
  "productType" "ProductType" NOT NULL DEFAULT 'KNIT',
  "unitPrice" DECIMAL(18,4) NOT NULL,
  "currency" TEXT NOT NULL,
  "orderDate" DATE NOT NULL,
  "deliveryDate" DATE,
  "shipmentDate" DATE NOT NULL,
  "shippedDate" DATE,
  "factory" TEXT NOT NULL DEFAULT '',
  "merchandiserId" TEXT,
  "status" "OrderStatus" NOT NULL DEFAULT 'NEW',
  "breakdown" JSONB NOT NULL DEFAULT '[]',
  "quantity" INTEGER NOT NULL DEFAULT 0,
  "techPackId" TEXT,
  "notes" TEXT NOT NULL DEFAULT '',
  "revision" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OrderRevision" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "snapshot" JSONB NOT NULL,
  "userName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderRevision_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TnaTemplate" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "name" TEXT NOT NULL,
  "buyerId" TEXT,
  "activities" JSONB NOT NULL,
  CONSTRAINT "TnaTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TnaActivity" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "orderId" TEXT NOT NULL,
  "seq" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "planned" DATE NOT NULL,
  "actual" DATE,
  "dependsOn" INTEGER,
  "ownerId" TEXT,
  "status" "TaskStatus" NOT NULL DEFAULT 'PENDING',
  "notes" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "TnaActivity_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Sample" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "orderId" TEXT,
  "styleNo" TEXT NOT NULL,
  "type" "SampleType" NOT NULL,
  "status" "SampleStatus" NOT NULL DEFAULT 'REQUESTED',
  "requiredDate" DATE,
  "submittedDate" DATE,
  "decisionDate" DATE,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "ownerId" TEXT,
  "comments" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "Sample_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Quotation" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "supplierId" TEXT NOT NULL,
  "item" TEXT NOT NULL,
  "materialType" "MaterialType" NOT NULL,
  "price" DECIMAL(18,4) NOT NULL,
  "currency" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "moq" TEXT NOT NULL DEFAULT '',
  "leadTimeDays" INTEGER,
  "validUntil" DATE,
  "notes" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "Quotation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Booking" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "orderId" TEXT NOT NULL,
  "supplierId" TEXT,
  "materialType" "MaterialType" NOT NULL,
  "item" TEXT NOT NULL,
  "requiredQty" DECIMAL(18,4) NOT NULL,
  "bookedQty" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "receivedQty" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "unit" TEXT NOT NULL,
  "price" DECIMAL(18,4),
  "currency" TEXT NOT NULL DEFAULT '',
  "status" "BookingStatus" NOT NULL DEFAULT 'REQUISITION',
  "bookingDate" DATE,
  "expectedDate" DATE,
  "notes" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CostSheet" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "styleNo" TEXT NOT NULL,
  "buyerName" TEXT NOT NULL DEFAULT '',
  "productType" "ProductType" NOT NULL,
  "currency" TEXT NOT NULL,
  "orderId" TEXT,
  CONSTRAINT "CostSheet_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CostVersion" (
  "id" TEXT NOT NULL,
  "sheetId" TEXT NOT NULL,
  "versionNo" INTEGER NOT NULL,
  "label" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "result" JSONB NOT NULL,
  "status" "CostStatus" NOT NULL DEFAULT 'DRAFT',
  "userName" TEXT NOT NULL,
  "approvedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CostVersion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Calculation" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "calculator" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "inputs" JSONB NOT NULL,
  "result" JSONB NOT NULL,
  "userName" TEXT NOT NULL,
  CONSTRAINT "Calculation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EmailDraft" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "subject" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "to" TEXT NOT NULL DEFAULT '',
  "template" TEXT NOT NULL DEFAULT '',
  "buyerId" TEXT,
  "userName" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmailDraft_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Reminder" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "due" DATE NOT NULL,
  "done" BOOLEAN NOT NULL DEFAULT false,
  "link" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "Reminder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Document" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "groupKey" TEXT NOT NULL,
  "versionNo" INTEGER NOT NULL DEFAULT 1,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "tags" TEXT NOT NULL DEFAULT '',
  "restricted" BOOLEAN NOT NULL DEFAULT false,
  "orderId" TEXT,
  "buyerId" TEXT,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "fileData" BYTEA NOT NULL,
  "userName" TEXT NOT NULL,
  CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Workbook" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "name" TEXT NOT NULL,
  "sheets" JSONB NOT NULL,
  "userName" TEXT NOT NULL,
  CONSTRAINT "Workbook_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Conversation" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "context" TEXT NOT NULL DEFAULT '',
  "messages" JSONB NOT NULL DEFAULT '[]',
  CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Organization" ADD COLUMN "settings" JSONB NOT NULL DEFAULT '{}';
CREATE UNIQUE INDEX "Buyer_orgId_name_key" ON "Buyer"("orgId", "name");
CREATE INDEX "Buyer_orgId_idx" ON "Buyer"("orgId");
CREATE UNIQUE INDEX "Supplier_orgId_name_key" ON "Supplier"("orgId", "name");
CREATE INDEX "Supplier_orgId_idx" ON "Supplier"("orgId");
CREATE UNIQUE INDEX "Order_orgId_internalNo_key" ON "Order"("orgId", "internalNo");
CREATE INDEX "Order_orgId_idx" ON "Order"("orgId");
CREATE INDEX "OrderRevision_orderId_idx" ON "OrderRevision"("orderId");
CREATE INDEX "TnaTemplate_orgId_idx" ON "TnaTemplate"("orgId");
CREATE INDEX "TnaActivity_orgId_idx" ON "TnaActivity"("orgId");
CREATE INDEX "Sample_orgId_idx" ON "Sample"("orgId");
CREATE INDEX "Quotation_orgId_idx" ON "Quotation"("orgId");
CREATE INDEX "Booking_orgId_idx" ON "Booking"("orgId");
CREATE INDEX "CostSheet_orgId_idx" ON "CostSheet"("orgId");
CREATE UNIQUE INDEX "CostVersion_sheetId_versionNo_key" ON "CostVersion"("sheetId", "versionNo");
CREATE INDEX "Calculation_orgId_idx" ON "Calculation"("orgId");
CREATE INDEX "EmailDraft_orgId_idx" ON "EmailDraft"("orgId");
CREATE INDEX "Reminder_orgId_idx" ON "Reminder"("orgId");
CREATE UNIQUE INDEX "Document_orgId_groupKey_versionNo_key" ON "Document"("orgId", "groupKey", "versionNo");
CREATE INDEX "Document_orgId_idx" ON "Document"("orgId");
CREATE INDEX "Workbook_orgId_idx" ON "Workbook"("orgId");
CREATE INDEX "Conversation_orgId_idx" ON "Conversation"("orgId");
ALTER TABLE "Order" ADD CONSTRAINT "Order_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "Buyer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TnaActivity" ADD CONSTRAINT "TnaActivity_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Sample" ADD CONSTRAINT "Sample_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CostVersion" ADD CONSTRAINT "CostVersion_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "CostSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
