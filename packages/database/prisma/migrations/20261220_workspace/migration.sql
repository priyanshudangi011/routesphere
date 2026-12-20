ALTER TABLE "Shipment" ADD COLUMN "receivedAt" TIMESTAMP(3), ADD COLUMN "loadedAt" TIMESTAMP(3);
CREATE INDEX "Shipment_tenantId_warehouseId_status_receivedAt_idx"
  ON "Shipment" ("tenantId", "warehouseId", "status", "receivedAt");

CREATE TABLE "AssistantTurn" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "answer" TEXT NOT NULL,
  "shipmentIds" TEXT[] NOT NULL,
  "actionTarget" TEXT,
  "actionState" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AssistantTurn_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AssistantTurn_user_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "User" ("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AssistantTurn_tenantId_userId_createdAt_idx" ON "AssistantTurn" ("tenantId", "userId", "createdAt");
