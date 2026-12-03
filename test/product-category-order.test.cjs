const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.DOTENV_CONFIG_QUIET = 'true';
const { ProductService } = require('../dist/src/product/product.service');

test('category order applies before pagination and keeps the selected order when loading rows', async () => {
  const keys = [
    { id: 'rail-1', categoryId: 'rail' },
    { id: 'rail-2', categoryId: 'rail' },
    { id: 'turnout-1', categoryId: 'turnout' },
    { id: 'plate-1', categoryId: 'plates' },
    { id: 'plate-2', categoryId: 'plates' },
  ];
  const calls = [];
  const prisma = {
    $transaction: (load) =>
      load({
        product: {
          async findMany(options) {
            calls.push(options);
            if (options.select) return [...keys];
            return keys
              .filter(({ id }) => options.where.id.in.includes(id))
              .reverse()
              .map(({ id }) => ({ id, condition: 'NEW' }));
          },
        },
      }),
  };
  const service = new ProductService(prisma, {});
  const result = await service.findAll({
    sort: 'category',
    categoryOrder: 'rail,plates,turnout',
    stock: 'in-stock',
    page: 2,
    limit: 3,
    skip: 3,
    take: 3,
  });
  assert.deepEqual(calls[0].where, { stock: { gt: 0 } });
  assert.deepEqual(calls[1].where.id.in, ['plate-2', 'turnout-1']);
  assert.deepEqual(
    result.items.map(({ id }) => id),
    ['plate-2', 'turnout-1'],
  );
  assert.equal(result.pagination.total, 5);
});
