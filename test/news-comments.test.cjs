const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  NewsCommentsService,
  submission,
} = require('../dist/src/news-comments/news-comments.service');
const { CommentMail } = require('../dist/src/news-comments/comment-mail');
const { NotifyService } = require('../dist/src/notify/notify.service');

const sample = { name: 'Лев', body: 'Как изменились требования?' };
const row = {
  ...sample,
  rating: 4,
  id: 8,
  slug: 'news-01',
  title: 'Новость',
  createdAt: new Date(),
  mailAttempts: 0,
};

test('Нужны только имя и текст. Пустые и лишние значения не принимаются', () => {
  const valid = submission({ name: '  Анна-Мария ', body: '  Текст  ' });
  assert.equal(valid.name, 'Анна-Мария');
  assert.equal(valid.body, 'Текст');
  assert.equal(valid.rating, null);
  assert.ok(valid.submissionId);
  for (const invalid of [
    { name: '' },
    { name: '  ' },
    { body: '\n' },
    { name: '123' },
    { body: '\u200b' },
    { body: 'x'.repeat(2001) },
    { name: 'Я'.repeat(61) },
    { hidden: true },
    { title: 'отправитель' },
    { email: 'test@example.invalid' },
    { submissionId: 'bad' },
  ]) {
    assert.throws(() => submission({ ...sample, ...invalid }), { status: 400 });
  }
});

test('Оценка необязательна. Принимаются только целые числа от 1 до 5', () => {
  for (const rating of [null, 1, 2, 3, 4, 5]) {
    assert.equal(submission({ ...sample, rating }).rating, rating);
  }
  for (const rating of [-1, 0, 6, 3.5, '5', true, [], {}, NaN, Infinity]) {
    assert.throws(() => submission({ ...sample, rating }), { status: 400 });
  }
  assert.throws(() => submission({ name: 'Лев', rating: 5 }), { status: 400 });
});

test('Публичный список изолирован по новости, скрытым записям и курсору', async () => {
  const rows = Array.from({ length: 21 }, (_, i) => ({ ...row, id: 60 - i }));
  const db = {
    $transaction: (entries) => Promise.all(entries),
    newsComment: {
      findMany({ where, select, take }) {
        assert.deepEqual(where, {
          slug: row.slug,
          productId: null,
          hidden: false,
          id: { lt: 61 },
        });
        assert.deepEqual(Object.keys(select).sort(), [
          'body',
          'createdAt',
          'id',
          'name',
          'rating',
        ]);
        assert.equal(take, 21);
        return rows;
      },
      count({ where }) {
        assert.deepEqual(where, {
          slug: row.slug,
          productId: null,
          hidden: false,
        });
        return 52;
      },
    },
  };
  const service = new NewsCommentsService(db);
  const page = await service.list(row.slug, '61');
  assert.equal(page.items.length, 20);
  assert.equal(page.items[0].rating, 4);
  assert.equal(page.total, 52);
  assert.equal(page.next, 41);
  await assert.rejects(service.list('bad/slug'), { status: 404 });
  await assert.rejects(service.list(row.slug, '0'), { status: 400 });
});

test('Письмо ставится в очередь только после сохранения. Повторный ключ не возвращает чужой текст', async () => {
  let flushes = 0;
  let stored;
  const db = {
    newsComment: {
      upsert({ where, create, update }) {
        assert.equal(where.submissionId, create.submissionId);
        assert.deepEqual(update, {});
        stored ??= { ...row, ...create };
        return stored;
      },
    },
  };
  const svc = new NewsCommentsService(
    db,
    { title: async () => row.title },
    {
      flush: () => {
        flushes++;
      },
    },
  );
  const req = submission({ ...sample, rating: 5 });
  const saved = await svc.create(row.slug, req, 'local');
  assert.equal(saved.id, 8);
  assert.equal(saved.rating, 5);
  assert.equal(stored.rating, 5);
  assert.equal(flushes, 1);
  assert.equal(stored.title, row.title);
  assert.equal((await svc.create(row.slug, req, 'local')).id, saved.id);
  await assert.rejects(svc.create(row.slug, { ...req, rating: 1 }, 'local'), {
    status: 409,
  });
  await assert.rejects(svc.create('news-02', req, 'local'), { status: 409 });
  await assert.rejects(
    svc.create(row.slug, { ...req, name: 'Другой' }, 'local'),
    { status: 409 },
  );
  stored.hidden = true;
  await assert.rejects(svc.create(row.slug, req, 'local'), { status: 409 });
  const unavailable = new NewsCommentsService(
    db,
    {
      title: async () => {
        throw Error('offline');
      },
    },
    {
      flush: () => {
        flushes++;
      },
    },
  );
  await assert.rejects(unavailable.create('news-03', req, 'local'), /offline/);
  assert.equal(flushes, 2);
});

test('Письмо в тот же ящик, что и заявки, с текстом и ссылками. Получатель задаётся сервером', async () => {
  const sent = [];
  const notify = Object.create(NotifyService.prototype);
  notify.to = 'requests@example.invalid';
  notify.siteUrl = 'https://example.invalid';
  notify.transport = { sendMail: async (m) => sent.push(m) };
  assert.equal(await notify.commentCreated(row), true);
  assert.equal(sent[0].to, notify.to);
  for (const text of [
    row.name,
    row.body,
    row.title,
    'Оценка — 4 из 5',
    '/novosti/news-01#comments',
    '/admin/news-comments?id=8',
  ])
    assert.ok(sent[0].text.includes(text));
  assert.equal(sent[0].html, undefined);
  await notify.commentCreated({ ...row, rating: null });
  assert.doesNotMatch(sent[1].text, /Оценка/);
  const productPath = '/catalog/relsy/product/r65';
  await notify.commentCreated({
    ...row,
    slug: null,
    productPath,
    productSku: 'TM-0001',
    title: 'Рельс Р65',
  });
  assert.equal(sent[2].to, notify.to);
  assert.match(sent[2].subject, /к товару/);
  for (const text of [
    'Рельс Р65',
    'Артикул — TM-0001',
    row.name,
    row.body,
    'Оценка — 4 из 5',
    notify.siteUrl + productPath + '#comments',
    '/admin/news-comments?id=8',
  ])
    assert.ok(sent[2].text.includes(text));
  assert.doesNotMatch(sent[2].text, /\/novosti\//);
  notify.logger = { error() {} };
  notify.transport = {
    sendMail: async () => {
      throw Error('SMTP');
    },
  };
  assert.equal(await notify.commentCreated(row), false);
});

test('При отказе почты сохранённый комментарий остаётся в очереди. Повторная обработка не дублирует письмо', async () => {
  const item = { ...row, mailDueAt: new Date(0) };
  const db = {
    newsComment: {
      findMany: async ({ where }) =>
        item.mailDueAt && item.mailDueAt <= where.mailDueAt.lte
          ? [{ ...item }]
          : [],
      updateMany: async ({ where, data }) => {
        if (!item.mailDueAt || item.mailDueAt > where.mailDueAt.lte)
          return { count: 0 };
        item.mailDueAt = data.mailDueAt;
        item.mailAttempts++;
        return { count: 1 };
      },
      update: async ({ data }) => Object.assign(item, data),
    },
  };
  let attempts = 0;
  const mail = { commentCreated: async () => ++attempts > 1 };
  const queue = new CommentMail(db, mail);
  await queue.flush();
  assert.ok(item.mailDueAt > new Date());
  assert.equal(item.mailSentAt, undefined);
  item.mailDueAt = new Date(0);
  await Promise.all([queue.flush(), new CommentMail(db, mail).flush()]);
  await queue.flush();
  assert.equal(attempts, 2);
  assert.equal(item.mailDueAt, null);
  assert.ok(item.mailSentAt instanceof Date);
});
