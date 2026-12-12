CREATE TABLE "NewsComment" (
    "id" SERIAL NOT NULL,
    "slug" VARCHAR(150) NOT NULL,
    "title" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "body" VARCHAR(2000) NOT NULL,
    "submissionId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "mailDueAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "mailAttempts" INTEGER NOT NULL DEFAULT 0,
    "mailSentAt" TIMESTAMP(3),
    CONSTRAINT "NewsComment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NewsComment_submissionId_key" ON "NewsComment"("submissionId");
CREATE INDEX "NewsComment_slug_hidden_id_idx" ON "NewsComment"("slug", "hidden", "id");
CREATE INDEX "NewsComment_hidden_id_idx" ON "NewsComment"("hidden", "id");
CREATE INDEX "NewsComment_mailDueAt_idx" ON "NewsComment"("mailDueAt");
