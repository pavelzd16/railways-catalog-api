ALTER TABLE "NewsComment"
    ADD COLUMN "rating" SMALLINT,
    ADD CONSTRAINT "NewsComment_rating_check" CHECK ("rating" BETWEEN 1 AND 5);
