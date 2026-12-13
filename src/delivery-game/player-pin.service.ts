import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { PrismaService } from 'prisma/prisma.service';

const LIMIT = 10;
const DAY = 24 * 60 * 60 * 1000;

export function playerKey(name: string) {
  return name.toLowerCase().replace(/ё/g, 'е');
}

function hashPin(pin: string, salt: Uint8Array) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      pin,
      salt,
      32,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });
}

@Injectable()
export class PlayerPinService {
  constructor(private readonly db: PrismaService) {}

  async signIn(name: string, pin: string, register: boolean) {
    const key = playerKey(name);
    const result = await this.db.$transaction(
      async (tx) => {
        // Сериализуем попытки по нику, даже если его ещё нет в базе.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'delivery:' + key}, 0))`;
        const where = { playerKey: key };
        const player = await tx.deliveryPlayer.findUnique({ where });
        if (!player) {
          if (!register) throw new ConflictException({ code: 'PIN_NEW' });
          const pinSalt = randomBytes(16);
          const pinHash = new Uint8Array(await hashPin(pin, pinSalt));
          await tx.deliveryPlayer.create({
            data: { ...where, name, pinSalt, pinHash },
            select: { name: true },
          });
          return { name };
        }
        if (register) throw new ConflictException({ code: 'PIN_EXISTS' });

        const cutoff = Date.now() - DAY;
        const failures = player.failures.filter(
          (date) => date.getTime() > cutoff,
        );
        if (failures.length < LIMIT) {
          const candidate = await hashPin(pin, player.pinSalt);
          if (timingSafeEqual(candidate, player.pinHash)) {
            // Верный PIN не обнуляет ошибки за последние 24 часа.
            return { name: player.name };
          }
          failures.push(new Date());
          await tx.deliveryPlayer.update({
            where,
            data: { failures: { set: failures } },
            select: { playerKey: true },
          });
        }
        return failures.length >= LIMIT
          ? { retryAt: failures[0].getTime() + DAY }
          : { remaining: LIMIT - failures.length };
      },
      { maxWait: 10000, timeout: 10000 },
    );

    // Ошибку отдаём после фиксации транзакции, иначе счётчик откатится.
    if (result.name !== undefined) return result.name;
    if (result.retryAt !== undefined) {
      throw new HttpException(
        { code: 'PIN_LOCKED', retryAt: result.retryAt, remaining: 0 },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    throw new UnauthorizedException({
      code: 'PIN_WRONG',
      remaining: result.remaining,
    });
  }
}
