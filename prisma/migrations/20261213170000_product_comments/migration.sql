-- Старые комментарии остаются у новостей. Часть карточек хранится на витрине.
ALTER TABLE "NewsComment"
    ALTER COLUMN "slug" DROP NOT NULL,
    ADD COLUMN "productId" TEXT,
    ADD COLUMN "productPath" TEXT,
    ADD COLUMN "productSku" TEXT,
    ADD CONSTRAINT "NewsComment_target_check" CHECK (
        ("slug" IS NOT NULL AND "productId" IS NULL AND "productPath" IS NULL AND "productSku" IS NULL)
        OR
        ("slug" IS NULL AND "productId" IS NOT NULL AND "productPath" IS NOT NULL
            AND "productPath" LIKE '/catalog/%' AND "productSku" IS NOT NULL)
    );

CREATE INDEX "NewsComment_productId_hidden_id_idx" ON "NewsComment"("productId", "hidden", "id");
