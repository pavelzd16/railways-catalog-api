import {
  BadRequestException,
  GoneException,
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomInt, randomUUID } from 'node:crypto';
import { PrismaService } from 'prisma/prisma.service';
import { playerKey, PlayerPinService } from './player-pin.service';
import {
  HZ,
  type Igra,
  KOMANDY,
  MAX_KOMAND,
  VERSIYA,
  imyaIgroka,
  novayaIgra,
  rezultat,
  shag,
  upravlyat,
} from './igra';

type Session = {
  seed: number;
  name: string;
  created: number;
  touched: number;
  game?: Igra;
};
const TTL = 15 * 60_000;
const select = { name: true, score: true, km: true } as const;

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && !!value && !Array.isArray(value);
}

function invalid(): never {
  throw new BadRequestException('Неверные данные заезда');
}

// В запросе нет очков или пройденных километров. Проверяем маршрут по командам за рулём.
function advance(g: Igra, inputs: unknown, elapsed: number, frame?: number) {
  if (!Array.isArray(inputs) || inputs.length > MAX_KOMAND) invalid();
  let next = 0;
  const possible = Math.min(
    g.kadr + 300 * HZ,
    Math.floor(((elapsed + 500) * HZ) / 1000),
  );
  const stop = frame ?? possible;
  if (!Number.isInteger(stop) || stop <= g.kadr || stop > possible) invalid();
  while (!g.konec && g.kadr < stop) {
    while (next < inputs.length) {
      const pair: unknown = inputs[next];
      if (!Array.isArray(pair) || pair.length !== 2) invalid();
      const frame: unknown = pair[0];
      const key: unknown = pair[1];
      if (
        typeof frame !== 'number' ||
        !Number.isInteger(frame) ||
        frame < g.kadr ||
        typeof key !== 'number' ||
        !Number.isInteger(key) ||
        !KOMANDY[key]
      )
        invalid();
      if (frame > g.kadr) break;
      upravlyat(g, KOMANDY[key]);
      next++;
    }
    shag(g);
  }
  if (
    next !== inputs.length ||
    (frame === undefined ? !g.konec : g.konec || g.kadr !== frame)
  )
    invalid();
}

export function replay(
  seed: number,
  inputs: unknown,
  elapsed: number,
  g = novayaIgra(seed),
) {
  advance(g, inputs, elapsed);
  return { score: rezultat(g), km: Math.floor(g.km) };
}

@Injectable()
export class DeliveryGameService {
  constructor(
    private readonly db: PrismaService,
    private readonly players: PlayerPinService,
  ) {}
  private readonly races = new Map<string, Session>();
  private readonly limits = new Map<string, { until: number; count: number }>();

  private limit(ip: string, now: number) {
    const row = this.limits.get(ip);
    if (row && row.until > now) {
      if (++row.count > 40)
        throw new HttpException('Слишком много попыток', 429);
      return;
    }
    for (const [key, v] of this.limits)
      if (v.until <= now) this.limits.delete(key);
    if (this.limits.size >= 10000) throw new ServiceUnavailableException();
    this.limits.set(ip, { count: 1, until: now + 60_000 });
  }

  async start(ip: string, body: unknown) {
    this.limit(ip, Date.now());
    if (
      !object(body) ||
      body.version !== VERSIYA ||
      typeof body.name !== 'string' ||
      body.name.length > 40 ||
      typeof body.pin !== 'string' ||
      !/^[0-9]{4}$/.test(body.pin) ||
      (body.register !== undefined && typeof body.register !== 'boolean')
    )
      invalid();
    const nick = imyaIgroka(body.name);
    if (!nick) invalid();
    const name = await this.players.signIn(
      nick,
      body.pin,
      body.register === true,
    );
    const created = Date.now();
    for (const [id, race] of this.races) {
      if (created - race.touched > TTL) this.races.delete(id);
      else break;
    }
    if (this.races.size >= 5000) throw new ServiceUnavailableException();
    const id = randomUUID();
    const seed = randomInt(0, 0x100000000);
    this.races.set(id, { seed, name, created, touched: created });
    return { id, seed, name };
  }

  private take(id: string, now: number) {
    const race = this.races.get(id);
    this.races.delete(id);
    if (!race || now - race.touched > TTL)
      throw new GoneException('Заезд истёк или уже завершён');
    return race;
  }

  // Длинный рейс продолжается с последнего проверенного кадра. В БД пишем только после потери жизней.
  progress(ip: string, body: unknown) {
    const now = Date.now();
    this.limit(ip, now);
    if (
      !object(body) ||
      typeof body.id !== 'string' ||
      typeof body.frame !== 'number'
    )
      invalid();
    const race = this.take(body.id, now);
    const game = race.game ?? novayaIgra(race.seed);
    advance(game, body.inputs, now - race.created, body.frame);
    this.races.set(body.id, { ...race, game, touched: now });
    return { frame: game.kadr };
  }

  async finish(ip: string, body: unknown) {
    const now = Date.now();
    this.limit(ip, now);
    if (
      !object(body) ||
      typeof body.id !== 'string' ||
      Object.keys(body).some((k) => k !== 'id' && k !== 'inputs')
    )
      invalid();
    const race = this.take(body.id, now);
    const { score, km } = replay(
      race.seed,
      body.inputs,
      now - race.created,
      race.game,
    );
    const key = playerKey(race.name);
    // Слабый результат и повтор того же рекорда не меняют дату личного лучшего.
    const changed = await this.db.$executeRaw`
      INSERT INTO "DeliveryRecord" ("playerKey", "name", "score", "km")
      VALUES (${key}, ${race.name}, ${score}, ${km})
      ON CONFLICT ("playerKey") DO UPDATE SET "score" = EXCLUDED."score",
        "name" = EXCLUDED."name", "km" = EXCLUDED."km", "reachedAt" = CURRENT_TIMESTAMP
      WHERE EXCLUDED."score" > "DeliveryRecord"."score"`;
    return { improved: changed === 1, score, ...(await this.records()) };
  }

  async records() {
    const [recent, best] = await this.db.$transaction([
      this.db.deliveryRecord.findMany({
        select,
        orderBy: [{ reachedAt: 'desc' }, { playerKey: 'asc' }],
        take: 5,
      }),
      this.db.deliveryRecord.findMany({
        select,
        orderBy: [
          { score: 'desc' },
          { reachedAt: 'asc' },
          { playerKey: 'asc' },
        ],
        take: 5,
      }),
    ]);
    return { recent, best };
  }
}
