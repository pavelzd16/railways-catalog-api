import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { engineeringPaths } from './engineering-paths';
import { catalogPath, escapeXml, getSiteUrl, productPath } from './site-url';

const CHUNK_SIZE = 45000;
const NS = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const PUBLIC_PATHS = [
  '/',
  '/catalog',
  '/services',
  '/about',
  '/contacts',
  '/delivery',
  '/calculator',
  '/faq',
  '/stati',
  '/normativ',
  '/privacy',
];
type Entry = { path: string; updatedAt?: Date };

function touch(dates: Map<string, Date>, key: string, date: Date) {
  const known = dates.get(key);
  if (!known || date > known) dates.set(key, date);
}

function newest(items: { updatedAt: Date }[]): Date | undefined {
  return items.reduce<Date | undefined>(
    (latest, { updatedAt }) =>
      !latest || updatedAt > latest ? updatedAt : latest,
    undefined,
  );
}

@Injectable()
export class SeoService {
  private readonly origin = getSiteUrl();
  constructor(private readonly prisma: PrismaService) {}

  async sitemap(part?: number): Promise<string> {
    const [products, services, articles, normDocuments, categories] =
      await Promise.all([
        this.prisma.product.findMany({
          select: {
            slug: true,
            updatedAt: true,
            category: { select: { slug: true } },
            subcategory: { select: { slug: true } },
          },
          orderBy: { id: 'asc' },
        }),
        this.prisma.service.findMany({
          select: { slug: true, updatedAt: true },
          orderBy: { id: 'asc' },
        }),
        // В карту — только опубликованные статьи; черновики и неопубликованные адреса не отдаём.
        this.prisma.article.findMany({
          where: { published: true },
          select: { slug: true, updatedAt: true },
          orderBy: { id: 'asc' },
        }),
        // Справочник /normativ: тоже только опубликованные документы.
        this.prisma.normDocument.findMany({
          where: { published: true },
          select: { slug: true, updatedAt: true },
          orderBy: { id: 'asc' },
        }),
        this.prisma.category.findMany({
          select: {
            slug: true,
            // Как и в публичном дереве каталога, подкатегории доступны даже без товаров.
            subcategories: {
              select: { slug: true },
              orderBy: { name: 'asc' },
            },
          },
          orderBy: { id: 'asc' },
        }),
      ]);
    // Для списков используем дату последнего обновления их записей.
    // Для статических страниц и пустых списков дата изменения неизвестна.
    const categoryUpdatedAt = new Map<string, Date>();
    const subcategoryUpdatedAt = new Map<string, Date>();
    for (const product of products) {
      touch(categoryUpdatedAt, product.category.slug, product.updatedAt);
      if (product.subcategory)
        touch(
          subcategoryUpdatedAt,
          catalogPath(product.category.slug, product.subcategory.slug),
          product.updatedAt,
        );
    }
    const sectionUpdatedAt: Record<string, Date | undefined> = {
      '/catalog': newest(products),
      '/services': newest(services),
      '/stati': newest(articles),
      '/normativ': newest(normDocuments),
    };
    const entries: Entry[] = [
      ...PUBLIC_PATHS.map((path) => ({
        path,
        updatedAt: sectionUpdatedAt[path],
      })),
      // Дерево каталога в ЧПУ, как canonical сайта. Старые /catalog?category=… сайт переводит сюда 301 — в карту их не отдаём.
      ...categories.flatMap((category) => [
        {
          path: catalogPath(category.slug),
          updatedAt: categoryUpdatedAt.get(category.slug),
        },
        ...category.subcategories.map((subcategory) => {
          const path = catalogPath(category.slug, subcategory.slug);
          return {
            path,
            updatedAt: subcategoryUpdatedAt.get(path),
          };
        }),
      ]),
      ...products.map((product) => ({
        path: productPath(product),
        updatedAt: product.updatedAt,
      })),
      ...services.map((service) => ({
        path: `/services/${encodeURIComponent(service.slug)}`,
        updatedAt: service.updatedAt,
      })),
      ...articles.map((article) => ({
        path: `/stati/${encodeURIComponent(article.slug)}`,
        updatedAt: article.updatedAt,
      })),
      ...normDocuments.map((doc) => ({
        path: `/normativ/${encodeURIComponent(doc.slug)}`,
        updatedAt: doc.updatedAt,
      })),
    ];
    // У товара из базы есть точная дата. Сохраняем её, если карточку из
    // справочника перенесли в базу до обновления списка фронтенда.
    const knownPaths = new Set(entries.map(({ path }) => path));
    for (const path of engineeringPaths) {
      if (!knownPaths.has(path)) entries.push({ path });
    }
    const prefix = '<?xml version="1.0" encoding="UTF-8"?>\n';
    const count = Math.ceil(entries.length / CHUNK_SIZE);
    if (part === undefined && count > 1) {
      return (
        prefix +
        `<sitemapindex xmlns="${NS}">\n` +
        Array.from(
          { length: count },
          (_, index) =>
            `  <sitemap><loc>${escapeXml(`${this.origin}/sitemaps/${index + 1}.xml`)}</loc></sitemap>`,
        ).join('\n') +
        '\n</sitemapindex>\n'
      );
    }
    if (
      part !== undefined &&
      (!Number.isSafeInteger(part) || part < 1 || part > count)
    )
      throw new NotFoundException('Sitemap not found');
    const selected =
      part === undefined
        ? entries
        : entries.slice((part - 1) * CHUNK_SIZE, part * CHUNK_SIZE);
    return (
      prefix +
      `<urlset xmlns="${NS}">\n` +
      selected
        .map(
          ({ path, updatedAt }) =>
            `  <url><loc>${escapeXml(this.origin + path)}</loc>${updatedAt ? `<lastmod>${updatedAt.toISOString()}</lastmod>` : ''}</url>`,
        )
        .join('\n') +
      '\n</urlset>\n'
    );
  }

  // Clean-param понимает Яндекс: адреса с метками рекламы и с поиском/фильтрами/сортировкой каталога склеиваются
  // с чистыми (на сайте у таких вариантов noindex и canonical на раздел). page не добавлять — у страниц свой canonical;
  // category и subcategory тоже — старые /catalog?category=… Яндекс должен пройти и увидеть 301 на ЧПУ.
  // Именованная группа ИИ-роботов получает те же ограничения обхода, что и общая.
  robots(): string {
    const crawlRules = ['Allow: /', 'Disallow: /admin', 'Disallow: /cart'];
    const aiBots = [
      'GPTBot',
      'OAI-SearchBot',
      'ClaudeBot',
      'PerplexityBot',
      'YandexGPTBot',
      'Google-Extended',
    ];
    return [
      'User-agent: *',
      ...crawlRules,
      'Clean-param: utm_source&utm_medium&utm_campaign&utm_content&utm_term&yclid&gclid&ysclid&from',
      'Clean-param: search&gost&priceMin&priceMax&condition&stock&sort&limit /catalog',
      '',
      ...aiBots.map((bot) => `User-agent: ${bot}`),
      ...crawlRules,
      '',
      `Sitemap: ${this.origin}/sitemap.xml`,
      '',
    ].join('\n');
  }
}
