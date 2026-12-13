-- Старые рекорды остаются на месте. Ник закрепляется при первой установке PIN.
CREATE TABLE "DeliveryPlayer" (
    "playerKey" VARCHAR(16) PRIMARY KEY,
    "name" VARCHAR(16) NOT NULL,
    "pinSalt" BYTEA NOT NULL,
    "pinHash" BYTEA NOT NULL,
    "failures" TIMESTAMPTZ(3)[] NOT NULL DEFAULT ARRAY[]::TIMESTAMPTZ(3)[],
    CONSTRAINT "DeliveryPlayer_failure_limit" CHECK (cardinality("failures") <= 10)
);
