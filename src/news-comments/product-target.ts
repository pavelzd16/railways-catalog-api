import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { PrismaService } from 'prisma/prisma.service';
import { getSiteUrl, productPath } from 'src/seo/site-url';

export function checkProductId(id: string) {
  if (!/^[A-Za-z0-9_-]{1,150}$/.test(id))
    throw new NotFoundException('Товар не найден');
}

// Данные для письма и модерации берём только из каталога, не из формы.
export async function productTarget(db: PrismaService, id: string) {
  const product = await db.product.findUnique({
    where: { id },
    select: {
      title: true,
      sku: true,
      slug: true,
      category: { select: { slug: true } },
      subcategory: { select: { slug: true } },
    },
  });
  if (product) {
    return {
      title: product.title,
      productPath: productPath(product),
      productSku: product.sku,
    };
  }
  // Справочные крепления опубликованы вместе с витриной.
  if (!id.startsWith('draft2-')) throw new NotFoundException('Товар не найден');
  try {
    const response = await fetch(getSiteUrl() + '/reference-product/' + id, {
      signal: AbortSignal.timeout(6000),
      redirect: 'error',
    });
    if (response.status === 404) throw new NotFoundException('Товар не найден');
    if (!response.ok) throw Error();
    const item = (await response.json()) as Record<string, unknown>;
    if (
      item.id !== id ||
      typeof item.title !== 'string' ||
      !item.title.trim() ||
      typeof item.sku !== 'string' ||
      !item.sku.trim() ||
      typeof item.path !== 'string' ||
      !/^\/catalog\/[a-z0-9-]+(?:\/[a-z0-9-]+)?\/product\/[a-z0-9-]+$/.test(
        item.path,
      )
    )
      throw Error();
    return { title: item.title, productSku: item.sku, productPath: item.path };
  } catch (error) {
    if (error instanceof NotFoundException) throw error;
    throw new ServiceUnavailableException(
      'Не удалось проверить карточку товара.',
    );
  }
}
