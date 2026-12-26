import { ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';

// Keep a key tied to one immutable payload, including uploaded files.
// Analytics may become available between the initial submission and a retry.
export function submissionHash(
  dto: object,
  ...files: (Express.Multer.File | undefined)[]
) {
  const values = Object.entries(dto)
    .filter(([key, value]) => key !== 'metrikaClientId' && value != null)
    .sort(([a], [b]) => a.localeCompare(b));
  const uploads = files.map(
    (file) =>
      file && [
        file.originalname,
        createHash('sha256').update(file.buffer).digest('hex'),
      ],
  );
  return createHash('sha256')
    .update(JSON.stringify([values, uploads]))
    .digest('hex');
}

export function sameSubmission<T extends { submissionHash: string | null }>(
  record: T,
  hash: string | undefined,
) {
  if (!hash || hash !== record.submissionHash) {
    throw new ConflictException(
      'Ключ уже использован для другой заявки. Повторите отправку.',
    );
  }
  return record;
}

export function uniqueConflict(error: unknown) {
  return error instanceof Object && 'code' in error && error.code === 'P2002';
}
