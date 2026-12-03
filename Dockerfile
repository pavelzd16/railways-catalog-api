FROM node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci

COPY . .

RUN npx prisma generate
RUN npm run build

FROM node:22-alpine
WORKDIR /app

# npm нужен для миграций Prisma и запуска приложения.
# В npm 10.9.9 остаётся cross-spawn 7.0.6 с CVE-2026-137199.
# Архив фиксированной версии загружается без запроса метаданных всех версий npm.
RUN npm install -g https://registry.npmjs.org/npm/-/npm-11.17.0.tgz && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/prisma ./prisma 
COPY --from=builder /app/prisma.config.ts ./
COPY --from=builder /app/certs ./certs

EXPOSE 8000

# Применяем миграции и запускаем приложение
CMD ["sh", "-c", "npx prisma migrate deploy && npm run start:prod"]
