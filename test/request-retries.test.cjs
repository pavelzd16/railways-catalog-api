const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
require('reflect-metadata');
const { ValidationPipe } = require('@nestjs/common');
const { CreateRequestDto } = require('../dist/src/request/dto/create-request.dto');
const { RequestService } = require('../dist/src/request/request.service');
const { OrderService } = require('../dist/src/order/order.service');
const { requestLetter } = require('../dist/src/notify/notify-letters');

const dto = {
  email: 'buyer@example.org', preferredContact: 'Email', policyAccepted: true,
  quantity: 12.5, quantityUnit: 'т', sourcePage: '/catalog', sourceForm: 'Запрос цены',
  idempotencyKey: randomUUID(),
};
test('multipart accepts email alone and converts quantity, rejects malformed fields', async () => {
  const pipe = new ValidationPipe({
    whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true },
  });
  const parse = fields => pipe.transform(fields, { type: 'body', metatype: CreateRequestDto });
  const parsed = await parse({ ...dto, quantity: '12.5', policyAccepted: 'true' });
  assert.equal(parsed.quantity, 12.5);
  for (const fields of [{ quantity: '-1' }, { email: 'bad' }, { policyAccepted: 'false' }, { sourcePage: '/?phone=1' }, { idempotencyKey: 'x' }]) {
    await assert.rejects(parse({ ...dto, ...fields }));
  }
  const service = new RequestService({}, {}, {});
  for (const fields of [{ email: undefined }, { preferredContact: 'Звонок' }, { quantityUnit: 'шт.' }, { quantityUnit: undefined }]) {
    await assert.rejects(service.create({ ...dto, ...fields }), { status: 400 });
  }
});
test('simultaneous POSTs save one lead, one file, one notification, and return the same ID', async () => {
  let saved;
  const uploads = new Set();
  const letters = [];
  const files = {
    async saveFile() { const path = '/uploads/' + uploads.size; uploads.add(path); return path; },
    async deleteFiles(paths) { paths.forEach(p => uploads.delete(p)); },
  };
  const request = {
    async findUnique() { return saved; },
    async create({data}) {
      if (saved) throw Object.assign(new Error('duplicate'), { code: 'P2002' });
      return saved = { id: 'one', ...data, product: null, service: null };
    },
  };
  const service = new RequestService({ request }, files, {
    async requestCreated(data, files) { letters.push(requestLetter(data, undefined, files)); },
  });
  const upload = { originalname: 'estimate.pdf', buffer: Buffer.from('one') };
  const results = await Promise.all([service.create(dto, upload), service.create(dto, upload)]);
  assert.deepEqual(results.map(r => r.id), ['one', 'one']);
  assert.equal(uploads.size, 1);
  assert.ok(uploads.has(saved.requestFilePath));
  assert.equal((await service.create({ ...dto, metrikaClientId: '23' }, upload)).id, 'one');
  await assert.rejects(service.create({ ...dto, email: 'other@example.org' }, upload), { status: 409 });
  await assert.rejects(service.create(dto, { ...upload, buffer: Buffer.from('two') }), { status: 409 });
  assert.equal(letters.length, 1);
  assert.equal(letters[0].replyTo, dto.email);
  assert.match(letters[0].text, /12.5 т/);
  assert.doesNotMatch(letters[0].html, /tel:|undefined|null/);
});
test('checkout retry preserves order number and does not send a second notification', async () => {
  let saved, sent = 0;
  const order = {
    async findUnique() { return saved; },
    async findFirst() { return null; },
    async create({data}) { return saved = { ...data, id: 'o', items: data.items.create }; },
  };
  const service = new OrderService({ order, product: { async findMany() { return [{ id: 'p', price: 250 }]; } } },
    { async orderCreated() { sent++; } });
  const input = { name: 'Иван', phone: '+7 (999) 111-22-33', policyAccepted: true, items: [{ productId: 'p', quantity: 1 }], idempotencyKey: dto.idempotencyKey };
  const first = await service.create(input);
  assert.equal((await service.create(input)).orderNumber, first.orderNumber);
  assert.equal(sent, 1);
});
