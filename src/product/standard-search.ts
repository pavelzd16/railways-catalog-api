import type { Prisma } from 'generated/prisma/client';

// Стандарты записаны и в ГОСТе, и в отдельных строках характеристик
// (в том числе «Стандарт», «Пропитка» и обозначения прежних редакций).
export function normalizeStandards(text: string): string {
  return text
    .replace(/(\d)\s*[‐‑‒–—−-]\s*(?=\d)/gu, '$1-')
    .replace(/(?:^|\s)ГОСТ\s*(?:Р\s*)?(?=\d)/giu, ' ')
    .trim();
}

export function standardSources(code: string): Prisma.ProductWhereInput[] {
  const match = { contains: code, mode: 'insensitive' as const };
  const full = /^\d+(?:\.\d+)*-\d{2,4}$/.test(code);
  const documents = ['ГОСТ', 'стандарт', 'норматив', 'пропитка'].map(
    (label) => ({ label: { contains: label, mode: 'insensitive' as const } }),
  );
  return [
    { gost: match },
    {
      specs: {
        some: {
          OR: [
            { label: match },
            {
              value: match,
              ...(!full && {
                OR: [
                  ...documents,
                  { value: { contains: 'ГОСТ', mode: 'insensitive' as const } },
                ],
              }),
            },
          ],
        },
      },
    },
    ...(full ? [{ description: match }] : []),
  ];
}
