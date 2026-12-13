import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from 'prisma/prisma.service';
import { ChatLimiter, record, uuid } from 'src/chat/chat-validation';
import { CommentMail } from './comment-mail';
import { NewsIndex } from './news-index';
import { checkProductId, productTarget } from './product-target';

type Target =
  { slug: string; productId: null } | { slug: null; productId: string };

const pageSize = 20;
const fields = {
  id: true,
  name: true,
  body: true,
  rating: true,
  createdAt: true,
} as const;
const adminFields = {
  ...fields,
  slug: true,
  productPath: true,
  productSku: true,
  title: true,
  hidden: true,
  mailSentAt: true,
} as const;

function checkSlug(slug: string) {
  if (slug.length > 150 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new NotFoundException('Новость не найдена');
  }
}

function number(value: string) {
  if (
    typeof value !== 'string' ||
    !/^[1-9]\d{0,9}$/.test(value) ||
    Number(value) > 2147483647
  )
    throw new BadRequestException('Некорректный номер комментария');
  return Number(value);
}

function page<T extends { id: number }>(items: T[], total: number) {
  return {
    items: items.slice(0, pageSize),
    total,
    next: items.length > pageSize ? items[pageSize - 1].id : null,
  };
}

export function submission(input: unknown) {
  const value = record(input);
  if (
    Object.keys(value).some(
      (k) => !['name', 'body', 'rating', 'submissionId'].includes(k),
    )
  )
    throw new BadRequestException('Лишние поля в комментарии');
  const name =
    typeof value.name === 'string'
      ? value.name.trim().replace(/\s+/g, ' ')
      : '';
  const body =
    typeof value.body === 'string'
      ? value.body.trim().replace(/\r\n?/g, '\n')
      : '';
  if (
    name.length > 60 ||
    !/\p{L}/u.test(name) ||
    !/^[\p{L}\p{M} .’'‑-]+$/u.test(name)
  )
    throw new BadRequestException(
      'Укажите имя до 60 символов без цифр и ссылок.',
    );
  if (
    !body ||
    body.length > 2000 ||
    !/[^\s\p{Cf}]/u.test(body) ||
    /[\p{Cc}]/u.test(body.replace(/[\n\t]/g, ''))
  )
    throw new BadRequestException('Введите комментарий до 2000 символов.');
  const rating = value.rating ?? null;
  if (
    rating !== null &&
    (typeof rating !== 'number' ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5)
  )
    throw new BadRequestException('Укажите оценку от 1 до 5 звёзд.');
  const submissionId =
    value.submissionId === undefined ? randomUUID() : uuid(value.submissionId);
  return { name, body, rating, submissionId };
}

@Injectable()
export class NewsCommentsService {
  private readonly limiter = new ChatLimiter();
  constructor(
    private readonly db: PrismaService,
    private readonly index: NewsIndex,
    private readonly mail: CommentMail,
  ) {}

  async list(slug: string, before?: string) {
    checkSlug(slug);
    return this.publicPage({ slug, productId: null }, before);
  }

  async listProduct(productId: string, before?: string) {
    checkProductId(productId);
    return this.publicPage({ slug: null, productId }, before);
  }

  private async publicPage(target: Target, before?: string) {
    const where = { ...target, hidden: false };
    const [items, total] = await this.db.$transaction([
      this.db.newsComment.findMany({
        where: {
          ...where,
          ...(before !== undefined && { id: { lt: number(before) } }),
        },
        select: fields,
        orderBy: { id: 'desc' },
        take: pageSize + 1,
      }),
      this.db.newsComment.count({ where }),
    ]);
    return page(items, total);
  }

  async create(slug: string, input: unknown, ip: string) {
    checkSlug(slug);
    return this.save({ slug, productId: null }, input, ip);
  }

  async createProduct(productId: string, input: unknown, ip: string) {
    checkProductId(productId);
    return this.save({ slug: null, productId }, input, ip);
  }

  private async save(target: Target, input: unknown, ip: string) {
    const data = submission(input);
    this.limiter.check(ip, 8, 60000);
    const details =
      target.productId !== null
        ? await productTarget(this.db, target.productId)
        : { title: await this.index.title(target.slug) };
    // При повторной отправке после обрыва сети возвращаем тот же результат.
    const row = await this.db.newsComment.upsert({
      where: { submissionId: data.submissionId },
      create: { ...data, ...target, ...details },
      update: {},
      select: { ...fields, slug: true, productId: true, hidden: true },
    });
    if (
      row.slug !== target.slug ||
      row.productId !== target.productId ||
      row.name !== data.name ||
      row.body !== data.body ||
      row.rating !== data.rating ||
      row.hidden
    )
      throw new ConflictException(
        'Этот комментарий уже обработан. Обновите страницу.',
      );
    void this.mail.flush();
    return {
      id: row.id,
      name: row.name,
      body: row.body,
      rating: row.rating,
      createdAt: row.createdAt,
    };
  }

  async admin(before?: string, status = 'all', id?: string) {
    if (!['all', 'visible', 'hidden'].includes(status))
      throw new BadRequestException('Некорректный фильтр');
    const where = {
      ...(status !== 'all' && { hidden: status === 'hidden' }),
      ...(id !== undefined && { id: number(id) }),
    };
    const [items, total] = await this.db.$transaction([
      this.db.newsComment.findMany({
        where: {
          ...where,
          ...(before !== undefined &&
            id === undefined && { id: { lt: number(before) } }),
        },
        select: adminFields,
        orderBy: { id: 'desc' },
        take: pageSize + 1,
      }),
      this.db.newsComment.count({ where }),
    ]);
    return page(items, total);
  }

  async visibility(id: string, input: unknown) {
    const data = record(input);
    if (typeof data.hidden !== 'boolean' || Object.keys(data).length !== 1)
      throw new BadRequestException('Укажите видимость комментария.');
    const result = await this.db.newsComment.updateMany({
      where: { id: number(id) },
      data: { hidden: data.hidden },
    });
    if (!result.count) throw new NotFoundException('Комментарий не найден');
    return { hidden: data.hidden };
  }
}
