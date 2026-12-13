const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DeliveryGameService,
} = require('../dist/src/delivery-game/delivery-game.service');
const {
  PlayerPinService,
} = require('../dist/src/delivery-game/player-pin.service');
const { VERSIYA } = require('../dist/src/delivery-game/igra');

function fixture() {
  const rows = new Map();
  const tx = {
    $executeRaw: async (sql, key) => {
      assert.match(sql[0], /pg_advisory_xact_lock/);
      assert.ok(key.startsWith('delivery:'));
    },
    deliveryPlayer: {
      findUnique: async ({ where }) => rows.get(where.playerKey),
      create: async ({ data }) => {
        assert.ok(!rows.has(data.playerKey));
        rows.set(data.playerKey, { ...data, failures: [] });
      },
      update: async ({ where, data }) => {
        rows.get(where.playerKey).failures = data.failures.set;
      },
    },
  };
  const db = { $transaction: async (f) => f(tx) };
  function app() {
    return new DeliveryGameService(db, new PlayerPinService(db));
  }
  const game = app();
  const start = (pin, register = false, name = 'Лёва  01', ip = 'local') =>
    game.start(ip, { version: VERSIYA, name, pin, register });
  return { game, start, rows, app };
}

test('PIN is mandatory even on a direct game start, including leading zeroes', async () => {
  const { start, game, rows } = fixture();
  for (const bad of [
    null,
    undefined,
    '',
    '123',
    '12345',
    ' 012',
    '-123',
    '12ab',
    '１２３４',
    1234,
    {},
    ['0031'],
  ]) {
    await assert.rejects(start(bad, true), { status: 400 });
  }
  await assert.rejects(start('0031'), {
    status: 409,
    response: { code: 'PIN_NEW' },
  });
  assert.equal(rows.size, 0);
  assert.equal(game.races.size, 0);
  const r = await start('0031', true);
  assert.deepEqual(Object.keys(r).sort(), ['id', 'name', 'seed']);
  assert.equal(r.name, 'Лёва 01');
  assert.deepEqual(Object.keys(game.races.get(r.id)).sort(), [
    'created',
    'name',
    'seed',
    'touched',
  ]);
  await assert.rejects(start('9999', true, '  ЛЕВА 01  '), {
    status: 409,
    response: { code: 'PIN_EXISTS' },
  });
  assert.equal((await start('0031', false, 'лева 01')).name, 'Лёва 01');
  await start('0031', true, 'Второй');
  const a = rows.get('лева 01'),
    b = rows.get('второй');
  assert.equal(a.pinHash.length, 32);
  assert.equal(a.pinSalt.length, 16);
  assert.notDeepEqual(a.pinSalt, b.pinSalt);
  assert.notDeepEqual(a.pinHash, b.pinHash);
  assert.equal(a.pin, undefined);
});

test('10 wrong PINs in a rolling day lock one nickname across IPs, successes and restarts', async () => {
  const { game, start, rows, app } = fixture();
  await start('0003', true);
  for (let i = 1; i <= 9; i++) {
    await assert.rejects(start('3000', false, 'лева 01', 'client' + i), {
      status: 401,
      response: { code: 'PIN_WRONG', remaining: 10 - i },
    });
  }
  await start('0003');
  assert.equal(game.races.size, 2);
  const player = rows.get('лева 01');
  const retryAt = player.failures[0].getTime() + 86400000;
  await assert.rejects(start('3000'), {
    status: 429,
    response: { code: 'PIN_LOCKED', remaining: 0, retryAt },
  });
  assert.equal(player.failures.length, 10);
  const other = app();
  const login = (pin) =>
    other.start('other', { name: 'ЛЁВА 01', version: VERSIYA, pin });
  await assert.rejects(login('0003'), {
    status: 429,
    response: { code: 'PIN_LOCKED', remaining: 0, retryAt },
  });
  assert.equal(other.races.size, 0);
  await start('0003', true, 'Второй');
  player.failures[0] = new Date(Date.now() - 86400001);
  assert.equal((await login('0003')).name, 'Лёва 01');
  await assert.rejects(login('3000'), { status: 429 });
  assert.equal(player.failures.length, 10);
  player.failures.fill(new Date(Date.now() - 86400001));
  await assert.rejects(login('3000'), {
    status: 401,
    response: { code: 'PIN_WRONG', remaining: 9 },
  });
  assert.equal(player.failures.length, 1);
});
