BEGIN;
ALTER TABLE "Request"
  ALTER COLUMN "name" DROP NOT NULL,
  ALTER COLUMN "phone" DROP NOT NULL,
  ADD COLUMN "idempotencyKey" TEXT,
  ADD COLUMN "submissionHash" TEXT,
  ADD COLUMN "preferredContact" TEXT,
  ADD COLUMN "quantity" DOUBLE PRECISION,
  ADD COLUMN "quantityUnit" TEXT,
  ADD COLUMN "sourcePage" TEXT,
  ADD COLUMN "sourceForm" TEXT,
  ADD COLUMN "metrikaClientId" TEXT;
ALTER TABLE "Order"
  ADD COLUMN "idempotencyKey" TEXT,
  ADD COLUMN "submissionHash" TEXT;
CREATE UNIQUE INDEX "Request_idempotencyKey_key" ON "Request"("idempotencyKey");
CREATE UNIQUE INDEX "Order_idempotencyKey_key" ON "Order"("idempotencyKey");
COMMIT;
