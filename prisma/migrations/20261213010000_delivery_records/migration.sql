CREATE TABLE "DeliveryRecord" (
    "playerKey" VARCHAR(16) PRIMARY KEY,
    "name" VARCHAR(16) NOT NULL,
    "score" INTEGER NOT NULL CHECK ("score" > 0),
    "km" INTEGER NOT NULL CHECK ("km" BETWEEN 1 AND 10500),
    "reachedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "DeliveryRecord_reachedAt_idx" ON "DeliveryRecord"("reachedAt" DESC);
CREATE INDEX "DeliveryRecord_score_reachedAt_idx" ON "DeliveryRecord"("score" DESC, "reachedAt");
