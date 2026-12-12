// Симуляция и команды синхронны с railways-catalog-api/src/delivery-game/igra.ts.
// «Рейс 1500». Фиксированный шаг и воспроизводимый маршрут, независимые от canvas и частоты экрана.
export const DNI = [
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
  'Воскресенье',
] as const;
export const SUTKI = 1500;
export const NEDELYA = SUTKI * DNI.length;
// Скорость прокрутки и интервалы между препятствиями заданы в игровых единицах.
export const KM_NA_EDINICU = 7;
export const HZ = 60;
export const VERSIYA = 4;
export const KREYSERSKAYA = 17;
export const MAKS_SKOROST = KREYSERSKAYA * 4;
// Даже на максимуме между рядами остаётся 0,4 с на реакцию и 0,2 с на перестроение.
const SHAG_RYADOV = Math.ceil(MAKS_SKOROST * 0.6);
export const RAZGON = 40;
export const KOFE = 30;
export const SCHIT_KOFE = 10;
export const KOMANDY = ['levo', 'pravo', 'gaz', 'tormoz', 'pryzhok'] as const;
export type Komanda = (typeof KOMANDY)[number];
export const PREGRADY = [
  'avto',
  'barier',
  'konusy',
  'maslo',
  'furgon',
] as const;
export const BONUSY = [
  'moneta',
  'kofe',
  'krylya',
  'nitro',
  'schit',
  'remont',
  'magnit',
] as const;
export type Vid = (typeof PREGRADY)[number] | (typeof BONUSY)[number];
export type Predmet = { km: number; polosa: number; vid: Vid };
export type Signal =
  Vid | 'udar' | 'zashchita' | 'obgon' | 'pryzhok' | 'proigrysh' | 'etap';

export function pregrada(v: Vid) {
  return (PREGRADY as readonly string[]).includes(v);
}

function trassa(seed: number, week = 0) {
  let s = (seed + Math.imul(week, 0x9e3779b9)) >>> 0;
  const vybor = (n: number) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * n);
  };
  const plan: Predmet[] = [];
  function dobavit(km: number, polosa: number, vid: Vid) {
    plan.push({ km: week * NEDELYA + km * KM_NA_EDINICU, polosa, vid });
  }
  // Понедельник. Первая чашка в центральной полосе, сразу за ней — монеты.
  dobavit(13, 1, 'kofe');
  for (const km of [22, 30, 38]) dobavit(km, 1, 'moneta');
  dobavit(60, 1, 'barier');
  dobavit(60, 0, 'schit');
  dobavit(60, 2, 'moneta');
  dobavit(60 + SHAG_RYADOV, 2, 'avto');
  dobavit(60 + SHAG_RYADOV, 1, 'krylya');
  const nagrady: Vid[] = ['nitro', 'magnit', 'schit', 'remont', 'krylya'];
  let pred = 1;
  let bonus = vybor(nagrady.length);
  const sleduyushchiyKofe = NEDELYA / KM_NA_EDINICU + 13;
  for (
    let km = 60 + 2 * SHAG_RYADOV, n = 0;
    km <= sleduyushchiyKofe - SHAG_RYADOV;
    n++
  ) {
    // В каждом ряду есть проезд. Свободный коридор сдвигается максимум на одну полосу.
    const etap = Math.floor(km / 500);
    const proezd = pred === 1 ? vybor(3) : vybor(3) ? 1 : pred;
    const drugie = [0, 1, 2].filter((p) => p !== proezd);
    if (vybor(2)) drugie.reverse();
    dobavit(km, drugie[0], PREGRADY[vybor(PREGRADY.length)]);
    if (vybor(10) < 3 + 2 * etap)
      dobavit(km, drugie[1], PREGRADY[vybor(PREGRADY.length)]);
    const vid = n % 3 === 1 ? nagrady[bonus++ % nagrady.length] : 'moneta';
    dobavit(km, proezd, vid);
    if (vid === 'moneta' && vybor(2)) dobavit(km + 7, proezd, vid);
    pred = proezd;
    km += SHAG_RYADOV + (2 - etap) * 3 + Math.max(0, 3 - week) + vybor(5);
  }
  return plan.sort((a, b) => a.km - b.km);
}

export function novayaIgra(seed: number) {
  return {
    seed,
    weeks: 1,
    plan: trassa(seed),
    kadr: 0,
    km: 0,
    baza: 0,
    polosa: 1,
    cel: 1,
    etap: 0,
    den: 0,
    kofe: 0,
    zhizni: 3,
    ochki: 0,
    monety: 0,
    seriya: 0,
    prolety: 0,
    gaz: 0,
    tormoz: 0,
    udar: 0,
    zashchita: 0,
    nitro: 0,
    krylya: 0,
    magnit: 0,
    pryzhok: 0,
    zaryadka: 0,
    schit: false,
    konec: false,
  };
}
export type Igra = ReturnType<typeof novayaIgra>;

export function vysota(g: Igra) {
  if (g.krylya) return Math.min(1, g.krylya / 35, (301 - g.krylya) / 30);
  return g.pryzhok ? Math.sin((Math.PI * g.pryzhok) / 66) * 0.68 : 0;
}

export function upravlyat(g: Igra, k: Komanda) {
  if (g.konec) return;
  if (k === 'levo') g.cel = Math.max(0, g.cel - 1);
  if (k === 'pravo') g.cel = Math.min(2, g.cel + 1);
  if (k === 'gaz') {
    g.gaz = 150;
    g.tormoz = 0;
  }
  if (k === 'tormoz') {
    g.tormoz = 86;
    g.gaz = g.nitro = 0;
  }
  if (k === 'pryzhok' && !g.zaryadka && !g.krylya) {
    g.pryzhok = 66;
    g.zaryadka = 204;
  }
}

// Считаем только кадры движения. Пауза и смена недели не влияют на разгон.
export function temp(g: Igra) {
  const t = Math.min(1, g.kadr / (HZ * RAZGON));
  return (1 + t * t * (3 - 2 * t)) * (g.kofe ? 2 : 1);
}

export function skorost(g: Igra) {
  const k = temp(g);
  return g.baza >= MAKS_SKOROST / k ? MAKS_SKOROST : g.baza * k;
}
export const schitKofe = (g: Igra) =>
  Math.max(0, g.kofe - (KOFE - SCHIT_KOFE) * HZ);
export const mnozhitel = (g: Igra) =>
  (g.kofe > (KOFE - 5) * HZ ? 2 : 1) *
  Math.min(5, 1 + Math.floor(g.seriya / 4));
export const rezultat = (g: Igra) => Math.floor(g.km) + g.ochki;

function vstrecha(g: Igra, v: Vid): Signal {
  if (pregrada(v)) {
    if (g.krylya || vysota(g) > 0.14) {
      g.prolety++;
      g.ochki += 120;
      return 'obgon';
    }
    if (g.zashchita || schitKofe(g)) return 'zashchita';
    if (g.schit) {
      g.schit = false;
      g.zashchita = 65;
      return 'zashchita';
    }
    g.seriya = g.gaz = g.nitro = 0;
    g.zashchita = 115;
    g.udar = 45;
    g.baza = 5;
    if (v === 'maslo') {
      g.tormoz = 95;
      return v;
    }
    g.zhizni--;
    return 'udar';
  }
  if (v === 'moneta') {
    g.ochki += 50 * mnozhitel(g);
    g.monety++;
    g.seriya++;
  } else {
    g.ochki += 75;
    if (v === 'kofe') {
      g.kofe = HZ * KOFE;
      g.tormoz = 0;
    }
    if (v === 'schit') g.schit = true;
    if (v === 'magnit') g.magnit = 360;
    if (v === 'nitro') {
      g.nitro = 192;
      g.tormoz = 0;
    }
    if (v === 'krylya') {
      g.krylya = 300;
      g.pryzhok = g.zaryadka = 0;
    }
    if (v === 'remont') {
      if (g.zhizni < 3) g.zhizni++;
      else g.ochki += 200;
    }
  }
  return v;
}

/** Один шаг заезда. Таймеры заданы в кадрах по 1/60 секунды. */
export function shag(g: Igra, signal?: (s: Signal) => void) {
  if (g.konec) return;
  g.kadr++;
  for (const key of [
    'gaz',
    'tormoz',
    'udar',
    'zashchita',
    'krylya',
    'pryzhok',
    'zaryadka',
    'magnit',
    'nitro',
  ] as const) {
    if (g[key]) g[key]--;
  }
  const cel = g.udar
    ? 6
    : g.tormoz
      ? 9
      : g.nitro
        ? 37
        : g.gaz
          ? 29
          : KREYSERSKAYA;
  // Не копим разгон сверх предела, чтобы тормоз срабатывал с первого кадра.
  const limit = MAKS_SKOROST / temp(g);
  const baza = Math.min(limit, g.baza);
  g.baza = Math.min(limit, baza + Math.max(-1.25, Math.min(0.38, cel - baza)));
  // На высокой скорости оставляем возможность перестроиться между соседними рядами.
  const shagVbok = 0.075 * Math.sqrt(temp(g));
  g.polosa += Math.max(-shagVbok, Math.min(shagVbok, g.cel - g.polosa));
  g.km += (skorost(g) * KM_NA_EDINICU) / HZ;
  // Подгружаем трассу за горизонт, не сбрасывая жизни, очки и активные бонусы.
  if (g.km >= g.weeks * NEDELYA - SUTKI) {
    g.plan.push(...trassa(g.seed, g.weeks));
    g.weeks++;
  }
  const den = Math.floor(g.km / SUTKI) % DNI.length;
  if (den !== g.den) {
    g.den = den;
    g.etap = g.den < 2 ? 0 : g.den < 5 ? 1 : 2;
    signal?.('etap');
  }
  // Считаем ряд один раз при пересечении носом машины, без пропусков на высокой скорости.
  let novyyKofe = false;
  while (g.plan.length && g.plan[0].km <= g.km) {
    const p = g.plan.shift()!;
    if (p.vid === 'moneta' && (g.magnit || g.krylya)) {
      signal?.('moneta');
      vstrecha(g, p.vid);
    } else if (p.polosa === Math.round(g.polosa)) {
      const s = vstrecha(g, p.vid);
      if (s === 'kofe') novyyKofe = true;
      signal?.(s);
    }
  }
  // Чашка подобрана в конце шага. Отсчёт начинается со следующего метра пути.
  if (g.kofe && !novyyKofe) g.kofe--;
  if (g.zhizni <= 0) {
    g.konec = true;
    signal?.('proigrysh');
  }
}

export const MAX_KOMAND = 1200;

export function imyaIgroka(s: string) {
  const name = s.trim().replace(/ +/g, ' ');
  return /^[a-zа-яё][a-zа-яё0-9 _-]{1,15}$/i.test(name) && !/\d{4}/.test(name)
    ? name
    : '';
}
