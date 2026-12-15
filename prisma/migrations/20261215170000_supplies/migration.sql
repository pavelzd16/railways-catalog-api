CREATE TYPE "SupplyStatus" AS ENUM ('draft', 'published');

CREATE TABLE "Supply" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "photos" JSONB NOT NULL,
    "status" "SupplyStatus" NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Supply_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Supply_status_createdAt_idx" ON "Supply"("status", "createdAt");

-- Первая поставка редактируется в админке наравне со всеми последующими.
INSERT INTO "Supply" ("id", "title", "description", "photos", "status", "createdAt", "updatedAt")
VALUES (
    'r24-ulyanovsk',
    'Доставка Рельс Р24 из Зеленодольска в Ульяновск за 2 дня',
    'К нам обратился заказчик из Ульяновска, которому необходимо было купить рельсы Р24 в комплекте со стыковыми накладками и крепежом.

На складе в Зеленодольске оперативно подготовили необходимое количество узкоколейных рельсов Р24, подобрали стыковые накладки и укомплектовали их болтами и гайками.

В тот же день собрали весь заказ, организовали погрузку и отправили автомобиль в Ульяновск. Уже на следующий день клиент принял груз в полном объёме.

От момента обращения до получения материалов прошло всего два дня.',
    '[
      {"src":"/photo/postavki/r24-ulyanovsk/pogruzka.jpg","alt":"Погрузка рельсов Р24 с отверстиями под стыковые болты в Зеленодольске"},
      {"src":"/photo/postavki/r24-ulyanovsk/nakladki.jpg","alt":"Стыковые накладки с болтами и гайками"},
      {"src":"/photo/postavki/r24-ulyanovsk/komplekt.jpg","alt":"Комплекты накладок на рельсах в кузове автомобиля"},
      {"src":"/photo/postavki/r24-ulyanovsk/relsy-r24.jpg","alt":"Рельсы Р24 в машине перед отправкой в Ульяновск"}
    ]',
    'published',
    CURRENT_TIMESTAMP AT TIME ZONE 'UTC',
    CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
);
