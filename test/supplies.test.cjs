const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ValidationPipe } = require('@nestjs/common');
const { GUARDS_METADATA } = require('@nestjs/common/constants');
const { JwtAuthGuard } = require('../dist/src/auth/jwt-auth.guard');
const {
  SuppliesController,
} = require('../dist/src/supplies/supplies.controller');
const { SuppliesService } = require('../dist/src/supplies/supplies.service');
const {
  SupplyDto,
  UpdateSupplyDto,
} = require('../dist/src/supplies/supply.dto');

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});
const first = {
  src: '/photo/postavki/r24-ulyanovsk/pogruzka.jpg',
  alt: 'Погрузка',
};
const second = {
  src: '/uploads/37b76e2c-43ad-4008-8568-a5958fea89e1.webp',
  alt: '',
};
const supply = {
  title: 'Поставка',
  description: 'Первый абзац\n\nВторой абзац',
  status: 'draft',
  photos: [first, second],
};
const validate = (dto, metatype = SupplyDto) =>
  pipe.transform(dto, { type: 'body', metatype });

test('Управление поставками требует авторизации, открытая выдача исключает черновики', async () => {
  for (const name of ['admin', 'create', 'update']) {
    assert.deepEqual(
      Reflect.getMetadata(GUARDS_METADATA, SuppliesController.prototype[name]),
      [JwtAuthGuard],
    );
  }
  const service = new SuppliesService({
    supply: { findMany: (options) => options },
  });
  const query = await service.published();
  assert.deepEqual(query.where, { status: 'published' });
  assert.deepEqual(query.select, {
    id: true,
    title: true,
    description: true,
    photos: true,
  });
  assert.equal((await service.admin()).where, undefined);
});

test('Проверяются обязательные поля, статус, адреса и количество фотографий', async () => {
  for (const changes of [
    { title: '  ' },
    { description: '\n' },
    { status: true },
    { status: 'hidden' },
    { id: 'existing' },
    { photos: [null] },
    { photos: [[]] },
    { photos: [second, second] },
    {
      photos: Array(13)
        .fill(0)
        .map((_, i) => ({
          ...second,
          src: second.src.replace(
            /^\/uploads\/../,
            '/uploads/' + String(i).padStart(2, '0'),
          ),
        })),
    },
    { photos: [{ ...first, src: 'https://example.org/a.jpg' }] },
    { photos: [{ ...second, src: '/uploads/../unsafe.svg' }] },
    { photos: [{ ...first, extra: true }] },
  ])
    await assert.rejects(validate({ ...supply, ...changes }), { status: 400 });
  await assert.rejects(validate(supply, UpdateSupplyDto), { status: 400 });
});

test('Создание черновика и публикация с новым порядком фото, без перезаписи чужой правки', async () => {
  const service = new SuppliesService({
    supply: {
      create: ({ data }) => data,
      update: ({ data, where }) => {
        if (where.id !== 'first' || where.updatedAt.getTime() !== 1000)
          throw { code: 'P2025' };
        return data;
      },
    },
  });
  const draft = await validate({
    ...supply,
    title: ' Поставка ',
    description: 'Первый абзац\r\n\r\nВторой абзац',
  });
  assert.deepEqual(await service.create(draft), supply);
  const changes = { ...supply, status: 'published', photos: [second, first] };
  const update = await validate(
    { ...changes, updatedAt: new Date(1000).toISOString() },
    UpdateSupplyDto,
  );
  assert.deepEqual(await service.update('first', update), changes);
  await assert.rejects(
    service.update('first', {
      ...update,
      updatedAt: new Date(0).toISOString(),
    }),
    { status: 409 },
  );
});
