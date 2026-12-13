const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const {
  NewsCommentsService,
} = require('../dist/src/news-comments/news-comments.service');
const { productTarget } = require('../dist/src/news-comments/product-target');

const sample = { name: 'Лев', body: 'Какой срок поставки?', rating: 5 };
const product = {
  slug: 'r65',
  title: 'Рельс Р65',
  sku: 'TM-0039',
  category: { slug: 'relsy' },
  subcategory: { slug: 'magistralnye' },
};

test('Карточка получает только свои опубликованные комментарии и оценки', async () => {
  const where = { productId: 'prd_R-65', slug: null, hidden: false };
  const svc = new NewsCommentsService({
    $transaction: (entries) => Promise.all(entries),
    newsComment: {
      findMany(q) {
        assert.deepEqual(q.where, { ...where, id: { lt: 18 } });
        assert.deepEqual(Object.keys(q.select).sort(), [
          'body',
          'createdAt',
          'id',
          'name',
          'rating',
        ]);
        return [{ ...sample, id: 8 }];
      },
      count(q) {
        assert.deepEqual(q.where, where);
        return 1;
      },
    },
  });
  const page = await svc.listProduct('prd_R-65', '18');
  assert.equal(page.items[0].rating, 5);
  assert.equal(page.total, 1);
  await assert.rejects(svc.listProduct('bad/id'), { status: 404 });
  await assert.rejects(svc.listProduct('prd_R-65', '0'), { status: 400 });
});

test('Сервер определяет товар и артикул. Ключ отправки нельзя перенести к другому товару или новости', async () => {
  const saved = new Map();
  const db = {
    product: {
      findUnique: ({ where }) => (where.id === 'missing' ? null : product),
    },
    newsComment: {
      upsert({ create }) {
        if (!saved.has(create.submissionId))
          saved.set(create.submissionId, { ...create, id: saved.size + 1 });
        return saved.get(create.submissionId);
      },
    },
  };
  const svc = new NewsCommentsService(
    db,
    { title: () => 'Новость' },
    { flush() {} },
  );
  const req = { ...sample, submissionId: randomUUID() };
  const first = await svc.createProduct('first', req, 'local');
  const row = saved.get(req.submissionId);
  assert.equal(row.productId, 'first');
  assert.equal(row.slug, null);
  assert.equal(row.title, product.title);
  assert.equal(row.productSku, product.sku);
  assert.equal(row.productPath, '/catalog/relsy/magistralnye/product/r65');
  assert.equal(first.rating, 5);
  assert.equal((await svc.createProduct('first', req, 'local')).id, first.id);
  await assert.rejects(svc.createProduct('second', req, 'local'), {
    status: 409,
  });
  await assert.rejects(svc.create('first', req, 'local'), { status: 409 });
  await assert.rejects(svc.createProduct('missing', req, 'local'), {
    status: 404,
  });
  for (const key of [
    'productId',
    'productPath',
    'productSku',
    'title',
    'to',
    'email',
  ])
    await assert.rejects(
      svc.createProduct('first', { ...req, [key]: 'other' }, 'local'),
      { status: 400 },
    );
  assert.equal(saved.size, 1);
  const plain = await svc.createProduct(
    'second',
    { name: 'Лев', body: 'Вопрос' },
    'local',
  );
  assert.equal(plain.rating, null);
});

test('Карточка без подкатегории и справочные товары получают проверенные адреса', async (t) => {
  const db = {
    product: { findUnique: async () => ({ ...product, subcategory: null }) },
  };
  assert.equal(
    (await productTarget(db, 'r65')).productPath,
    '/catalog/relsy/product/r65',
  );
  db.product.findUnique = async () => null;
  const original = process.env.SITE_URL;
  process.env.SITE_URL = 'https://example.invalid';
  t.after(() => {
    if (original === undefined) delete process.env.SITE_URL;
    else process.env.SITE_URL = original;
  });
  const id = 'draft2-a';
  const item = {
    id,
    title: 'Прижим',
    sku: 'А',
    path: '/catalog/krepleniya/product/a',
  };
  const request = t.mock.method(global, 'fetch', async (url) => {
    assert.equal(url, 'https://example.invalid/reference-product/draft2-a');
    return Response.json(item);
  });
  assert.deepEqual(await productTarget(db, id), {
    title: item.title,
    productPath: item.path,
    productSku: item.sku,
  });
  request.mock.mockImplementation(async () =>
    Response.json({ ...item, id: 'other' }),
  );
  await assert.rejects(productTarget(db, id), { status: 503 });
  request.mock.mockImplementation(async () =>
    Response.json({ ...item, path: '//example.invalid' }),
  );
  await assert.rejects(productTarget(db, id), { status: 503 });
  request.mock.mockImplementation(
    async () => new Response(null, { status: 404 }),
  );
  await assert.rejects(productTarget(db, id), { status: 404 });
});
