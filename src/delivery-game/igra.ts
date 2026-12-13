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
export const VERSIYA = 9;
export const OBGON = 120 * HZ;
export const PROBKA = 240 * HZ;
export const ZVONOK = Math.round(1.5 * HZ);
export const PROEZD = 7 * HZ;
export const POVOROT = Math.round(1.8 * HZ);
export const TRAFIK = 180 * HZ;
export const VTOROY_RAZGON = 240 * HZ;
export const KREYSERSKAYA = 17;
export const MAKS_GAZ = KREYSERSKAYA * 15;
export const NABOR = HZ * 15;
export const NAKAT = HZ * 30;
export const PREDUPREZHDENIE = 3 * HZ;
export const PUNKTY = [
  { nazvanie: 'Инспектор ДПС', cena: 200 },
  { nazvanie: 'Автосервис', cena: 100 },
  { nazvanie: 'Шинка', cena: 100 },
] as const;
export const BONUS_OBEZDA = 300;
export const MAKS_SKOROST = KREYSERSKAYA * 4;
// Даже на максимуме между рядами остаётся 0,4 с на реакцию и 0,2 с на перестроение.
const SHAG_RYADOV = Math.ceil(MAKS_SKOROST * 0.6);
export const RAZGON = 40;
export const KOFE = 30;
export const SCHIT_KOFE = 10;
export const MASLO = 5;
export const KOMANDY = [
  'levo',
  'pravo',
  'gaz',
  'tormoz',
  'pryzhok',
  'otpustit',
] as const;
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
export type Predmet = { km: number; polosa: number; vid: Vid; hod?: number };
type Manevr = { start: number; polosa: number; bok: number; zapas: number };
type Probka = {
  start: number;
  doTormozheniya: number;
  put: number[];
  ryad: number;
  hod: number;
  ozhidanie: number;
  skorost: number;
};
export type Signal =
  | Vid
  | 'udar'
  | 'zashchita'
  | 'obgon'
  | 'pryzhok'
  | 'proigrysh'
  | 'etap'
  | 'povorot'
  | 'vyezd'
  | 'oplata'
  | 'obezd';

export function pregrada(v: Vid) {
  return (PREGRADY as readonly string[]).includes(v);
}

function trassa(seed: number, week: number, kadr: number, pedal: number) {
  const shagRyadov =
    kadr >= VTOROY_RAZGON
      ? 2 * SHAG_RYADOV + 8
      : kadr >= TRAFIK
        ? SHAG_RYADOV + 8
        : SHAG_RYADOV;
  let s = (seed + Math.imul(week, 0x9e3779b9)) >>> 0;
  const vybor = (n: number) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * n);
  };
  const plan: Predmet[] = [];
  function dobavit(km: number, polosa: number, vid: Vid) {
    plan.push({ km: week * NEDELYA + km * KM_NA_EDINICU, polosa, vid });
  }
  // На ×8 неделя длится около 11 с. За следующей чашкой нужно перестроиться.
  const kofe = pedal || kadr >= VTOROY_RAZGON ? [0, 1, 2, 1][week % 4] : 1;
  dobavit(13, kofe, 'kofe');
  for (const km of [22, 30, 38]) dobavit(km, kofe, 'moneta');
  const pervyy = Math.max(60, 13 + shagRyadov);
  dobavit(pervyy, 1, 'barier');
  dobavit(pervyy, kofe === 2 ? 2 : 0, 'schit');
  dobavit(pervyy, kofe === 2 ? 0 : 2, 'moneta');
  dobavit(pervyy + shagRyadov, 2, 'avto');
  dobavit(pervyy + shagRyadov, 1, 'krylya');
  const nagrady: Vid[] = ['nitro', 'magnit', 'schit', 'remont', 'krylya'];
  let pred = 1;
  let bonus = vybor(nagrady.length);
  const sleduyushchiyKofe = NEDELYA / KM_NA_EDINICU + 13;
  for (
    let km = pervyy + 2 * shagRyadov, n = 0;
    km <= sleduyushchiyKofe - shagRyadov;
    n++
  ) {
    // В каждом ряду есть проезд. Свободный коридор сдвигается максимум на одну полосу.
    const etap = Math.floor(km / 500);
    const peredKofe =
      (pedal || kadr >= VTOROY_RAZGON) &&
      km + 2 * shagRyadov + 10 > sleduyushchiyKofe;
    const proezd = peredKofe ? 1 : pred === 1 ? vybor(3) : vybor(3) ? 1 : pred;
    const drugie = [0, 1, 2].filter((p) => p !== proezd);
    if (vybor(2)) drugie.reverse();
    dobavit(km, drugie[0], PREGRADY[vybor(PREGRADY.length)]);
    if (vybor(10) < 3 + 2 * etap)
      dobavit(km, drugie[1], PREGRADY[vybor(PREGRADY.length)]);
    const vid = n % 3 === 1 ? nagrady[bonus++ % nagrady.length] : 'moneta';
    dobavit(km, proezd, vid);
    if (vid === 'moneta' && vybor(2)) dobavit(km + 7, proezd, vid);
    pred = proezd;
    km += shagRyadov + (2 - etap) * 3 + Math.max(0, 3 - week) + vybor(5);
  }
  // Запас с обеих сторон ряда не даёт машинам сократить интервал между препятствиями.
  const ryady = [
    ...new Set(
      plan.filter((p) => pregrada(p.vid) || p.vid === 'kofe').map((p) => p.km),
    ),
  ];
  ryady.push((week + 1) * NEDELYA + 13 * KM_NA_EDINICU);
  const min = kadr >= VTOROY_RAZGON ? 2 * SHAG_RYADOV : SHAG_RYADOV;
  for (const p of plan) {
    if ((p.vid !== 'avto' && p.vid !== 'furgon') || !vybor(3)) continue;
    const i = ryady.indexOf(p.km);
    const gap =
      Math.min(p.km - ryady[i - 1], ryady[i + 1] - p.km) / KM_NA_EDINICU;
    p.hod = Math.min(4, (gap - min) / 2);
  }
  return plan.sort((a, b) => a.km - b.km);
}

function dobavitUchastok(g: Igra, week: number) {
  for (const p of trassa(g.seed, week, g.kadr, g.pedal)) {
    if (p.km <= g.km) continue;
    // Считаем и первые крылья недели, и обычные бонусы. Расстановка машин не меняется.
    if (p.vid === 'krylya' && ++g.nomerKrylev % 3 !== 0) p.vid = 'moneta';
    if (p.vid === 'schit' && ++g.nomerSchitov % 3 !== 0) p.vid = 'moneta';
    g.plan.push(p);
  }
}

export function novayaIgra(seed: number) {
  const g = {
    seed,
    weeks: 1,
    plan: [] as Predmet[],
    nomerKrylev: 0,
    nomerSchitov: 0,
    doRyada: 0,
    punkt: null as { tip: number; proezd: number; itog: number } | null,
    nomerPunkta: 0,
    obezdy: 0,
    rashody: 0,
    kadr: 0,
    manevr: null as Manevr | null,
    probka: null as Probka | null,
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
    pedal: 0,
    nakat: 0,
    tormoz: 0,
    maslo: 0,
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
  dobavitUchastok(g, 0);
  return g;
}
export type Igra = ReturnType<typeof novayaIgra>;

export function vysota(g: Igra) {
  if (g.krylya) return Math.min(1, g.krylya / 35, (301 - g.krylya) / 30);
  return g.pryzhok ? Math.sin((Math.PI * g.pryzhok) / 66) * 0.68 : 0;
}

export function deystvie(k: Komanda, maslo: number): Komanda {
  if (!maslo) return k;
  return k === 'levo' ? 'pravo' : k === 'pravo' ? 'levo' : k;
}

function sbros(g: Igra) {
  g.pedal = g.nakat = 0;
}

export function upravlyat(g: Igra, knopka: Komanda) {
  if (g.konec) return;
  const k = deystvie(knopka, g.maslo);
  if (
    g.probka &&
    (g.kadr - g.probka.start < PROEZD || (k !== 'levo' && k !== 'pravo'))
  )
    return;
  if (k === 'levo') g.cel = Math.max(0, g.cel - 1);
  if (k === 'pravo') g.cel = Math.min(2, g.cel + 1);
  if (k === 'gaz') {
    g.gaz = 1;
    g.nakat = 0;
    g.tormoz = 0;
  }
  if (k === 'otpustit' && g.gaz) {
    g.gaz = 0;
    g.nakat = g.pedal ? NAKAT : 0;
  }
  if (k === 'tormoz') {
    sbros(g);
    g.tormoz = 86;
    g.gaz = g.nitro = 0;
  }
  if (k === 'pryzhok' && !g.zaryadka && !g.krylya) {
    g.pryzhok = 66;
    g.zaryadka = 204;
  }
}

// Считаем только кадры движения. Пауза и смена недели не влияют на разгон.
function plavno(dolya: number) {
  const t = Math.max(0, Math.min(1, dolya));
  return t * t * (3 - 2 * t);
}
function usilenie(g: Igra) {
  return 1 + plavno((g.kadr - VTOROY_RAZGON) / (HZ * RAZGON));
}
const avtomat = (g: Igra) => MAKS_SKOROST * usilenie(g);
export const predel = (g: Igra) => (g.gaz || g.pedal ? MAKS_GAZ : avtomat(g));
export function temp(g: Igra) {
  return (1 + plavno(g.kadr / (HZ * RAZGON))) * usilenie(g) * (g.kofe ? 2 : 1);
}

export function skorost(g: Igra) {
  if (g.probka) return g.probka.skorost;
  const baza = Math.min(g.baza * temp(g), avtomat(g));
  return baza + (MAKS_GAZ - baza) * (g.pedal / NABOR);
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
    g.seriya = g.nitro = 0;
    sbros(g);
    g.zashchita = 115;
    g.udar = 45;
    g.baza = 5;
    if (v === 'maslo') {
      g.tormoz = 95;
      g.maslo = MASLO * HZ;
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

// Одна координата для отрисовки и столкновений. Фаза зависит от ряда и полосы.
function fazaAvto(g: Igra, p: Predmet) {
  return (g.kadr - TRAFIK) / 22 + p.km * 0.03 + p.polosa * 2;
}
export function poziciya(g: Igra, p: Predmet) {
  if (!p.hod || g.kadr <= TRAFIK) return p.km;
  const delta =
    plavno((g.kadr - TRAFIK) / HZ) * p.hod * Math.sin(fazaAvto(g, p));
  return p.km + delta * KM_NA_EDINICU;
}
export function stopSignaly(g: Igra, p: Predmet) {
  return !!p.hod && g.kadr > TRAFIK && Math.cos(fazaAvto(g, p)) < -0.3;
}

const TORMOZHENIE = 2.4 * HZ;
const SBLIZHENIE = 3.6 * HZ;
const OBEZD = 4.5 * HZ;
const VYEZD = 6 * HZ;

export function legkovaya(g: Igra) {
  const m = g.manevr;
  if (!m) return null;
  const t = g.kadr - m.start;
  const vpered = plavno(t / (1.7 * HZ));
  const vRyad = plavno((t - 1.45 * HZ) / (0.85 * HZ));
  const uhod = plavno((t - SBLIZHENIE) / (OBEZD - SBLIZHENIE));
  const naObochinu = m.polosa === 0 ? -1 : m.polosa === 2 ? 3 : 1 + 2 * m.bok;
  const polosa =
    m.polosa + m.bok * (1 - vRyad) + (naObochinu - m.polosa) * uhod;
  const stop = t >= TORMOZHENIE && t < OBEZD;
  const sblizhenie = plavno((t - TORMOZHENIE) / (SBLIZHENIE - TORMOZHENIE));
  const d =
    -10 +
    46 * vpered -
    36 * sblizhenie +
    23 * m.zapas +
    17 * uhod -
    (32 + 23 * m.zapas) * plavno((t - OBEZD) / (VYEZD - OBEZD));
  const fraza = t < SBLIZHENIE ? 'мне надо!' : 'поеду отдохну';
  const mig = t % (HZ / 2) < HZ / 4;
  const povorot = !mig
    ? 0
    : t >= SBLIZHENIE
      ? Math.sign(naObochinu - 1)
      : t > 1.2 * HZ && vRyad < 1
        ? -m.bok
        : 0;
  const naklon =
    0.13 *
    (Math.sign(naObochinu - 1) * Math.sin(Math.PI * uhod) -
      m.bok * Math.sin(Math.PI * vRyad));
  const vidimost = plavno(Math.min(t, VYEZD - t) / (0.35 * HZ));
  const opasno = t >= 1.6 * HZ && t < SBLIZHENIE && m.zapas < 0.35;
  return { polosa, d, stop, fraza, povorot, naklon, opasno, vidimost };
}

function obgon(g: Igra, signal?: (s: Signal) => void) {
  // В конце каждой четвёртой минуты легковушка успевает уйти до затора.
  if (g.kadr % PROBKA === OBGON || (g.kadr + VYEZD) % PROBKA === 0) {
    const polosa = Math.round(g.polosa);
    const bok =
      polosa === 1 ? (Math.round(g.kadr / OBGON) % 2 ? -1 : 1) : 1 - polosa;
    g.manevr = { start: g.kadr, polosa, bok, zapas: 0 };
  }
  const m = g.manevr;
  if (!m) return;
  const t = g.kadr - m.start;
  if (t >= TORMOZHENIE && t <= SBLIZHENIE && g.tormoz) {
    m.zapas = Math.min(1, m.zapas + 1 / (0.55 * HZ));
  }
  if (t === SBLIZHENIE) {
    if (m.polosa === 1 && g.cel !== 1) m.bok = 1 - g.cel;
    if (Math.round(g.polosa) === m.polosa && m.zapas < 0.35) {
      const s = vstrecha(g, 'avto');
      signal?.(s);
    }
  }
  if (t === OBEZD) {
    // Возвращаем поток вдали от грузовика, с запасом на первый манёвр.
    const granica = g.km + predel(g) * KM_NA_EDINICU * 1.1;
    g.plan = g.plan.filter((p) => p.vid === 'kofe' || p.km > granica);
  }
  if (t >= VYEZD) g.manevr = null;
}

export const dorogaSvobodna = (g: Igra) =>
  !!g.manevr &&
  (g.kadr - g.manevr.start < OBEZD || (g.manevr.start + VYEZD) % PROBKA === 0);

function nachatProbku(g: Igra) {
  const polosa = Math.round(g.polosa);
  const bok = ((g.seed + g.kadr / PROBKA) % 2) * 2;
  const put =
    polosa === 1 ? [bok, 1, 2 - bok, 1, bok] : [1, bok, 1, 2 - bok, 1];
  const doTormozheniya = skorost(g);
  g.probka = {
    start: g.kadr,
    doTormozheniya,
    put,
    ryad: 0,
    hod: 0,
    ozhidanie: 0,
    skorost: doTormozheniya,
  };
  g.cel = polosa;
  g.manevr = null;
  sbros(g);
  g.punkt = null;
  g.doRyada = 0;
  g.nitro = g.gaz = g.krylya = g.pryzhok = g.tormoz = 0;
  // На следующем участке между рядами уже есть запас для разгона до ×8.
  if (g.kadr === VTOROY_RAZGON) {
    g.plan = [];
    for (let w = Math.floor(g.km / NEDELYA); w < g.weeks; w++) {
      dobavitUchastok(g, w);
    }
  }
}

function proehatProbku(g: Igra, p: Probka, signal?: (s: Signal) => void) {
  const t = g.kadr - p.start;
  if (t < PROEZD) {
    p.skorost = p.doTormozheniya * (1 - plavno(t / ZVONOK));
    return;
  }
  const vProeme = Math.abs(g.polosa - p.put[p.ryad]) < 0.35;
  // У закрытой полосы останавливаемся. Защита спасает от удара, но не пропускает сквозь машины.
  if (!vProeme && p.hod >= (POVOROT * 2) / 3) {
    p.skorost = 0;
    p.ozhidanie++;
    if ((p.hod + p.ozhidanie) % POVOROT === 0) {
      const s = vstrecha(g, 'avto');
      signal?.(s);
    }
    return;
  }
  p.skorost = (28 * HZ) / POVOROT;
  p.hod++;
  if (p.hod < POVOROT) return;
  p.ryad++;
  p.hod = p.ozhidanie = 0;
  if (p.ryad < p.put.length) {
    signal?.('povorot');
    return;
  }
  g.baza = p.skorost / temp(g);
  g.probka = null;
  const granica = g.km + predel(g) * KM_NA_EDINICU * 1.1;
  g.plan = g.plan.filter((item) => item.vid === 'kofe' || item.km > granica);
  signal?.('vyezd');
}

// Ряды за горизонтом прореживаем заранее. Пропущенные машины не появляются
// снова при сбросе газа. Понедельничный кофе всегда на своём километре.
function intervaly(g: Igra) {
  const v = skorost(g);
  const horizon = g.km + Math.max(160, v * 2) * KM_NA_EDINICU;
  for (let i = 0; i < g.plan.length; i++) {
    const p = g.plan[i];
    if (p.km > horizon) break;
    if (!pregrada(p.vid) || p.km <= g.doRyada) continue;
    // Запас на ускорение и продольные перемещения двух машин по 4 единицы.
    const delta = Math.min(MAKS_GAZ, v + (g.gaz ? 34 : 0));
    const gap = (0.6 * delta + 8) * KM_NA_EDINICU;
    if (p.km - g.doRyada < gap && g.doRyada > 0) {
      let end = i + 1;
      while (g.plan[end]?.km <= p.km + 7 * KM_NA_EDINICU) end++;
      g.plan.splice(i, end - i);
      i--;
    } else g.doRyada = p.km;
  }
}

function obochina(g: Igra, signal?: (s: Signal) => void) {
  // Участки по 24 с. Не совмещаем их с обгоном или лабиринтом.
  if (
    !g.manevr &&
    g.kadr % (24 * HZ) === 17 * HZ &&
    g.kadr % PROBKA < PROBKA - VYEZD - PREDUPREZHDENIE
  ) {
    g.punkt = {
      tip: g.nomerPunkta++ % PUNKTY.length,
      proezd: g.kadr + PREDUPREZHDENIE,
      itog: 0,
    };
  }
  const p = g.punkt;
  if (!p) return;
  if (g.kadr === p.proezd) {
    if (Math.round(g.polosa) === 2) {
      p.itog = -PUNKTY[p.tip].cena;
      g.rashody -= p.itog;
      g.obezdy = 0;
    } else if (++g.obezdy === 3) {
      p.itog = BONUS_OBEZDA;
      g.obezdy = 0;
    }
    g.ochki += p.itog;
    signal?.(p.itog < 0 ? 'oplata' : 'obezd');
  }
  if (g.kadr >= p.proezd + 2 * HZ) g.punkt = null;
}

/** Один шаг заезда. Таймеры заданы в кадрах по 1/60 секунды. */
export function shag(g: Igra, signal?: (s: Signal) => void) {
  if (g.konec) return;
  g.kadr++;
  for (const key of [
    'tormoz',
    'maslo',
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
  if (g.kadr % PROBKA === 0) nachatProbku(g);
  const cel = g.udar ? 6 : g.tormoz ? 9 : g.nitro ? 37 : KREYSERSKAYA;
  if (g.gaz && !g.udar && !g.tormoz) g.pedal = Math.min(NABOR, g.pedal + 1);
  if (g.nakat) {
    // Ровно 30 с от любой набранной скорости, в том числе после повторного нажатия.
    g.pedal *= (g.nakat - 1) / g.nakat;
    g.nakat--;
  }
  // Не копим разгон сверх предела, чтобы тормоз срабатывал с первого кадра.
  const limit = avtomat(g) / temp(g);
  const baza = Math.min(limit, g.baza);
  g.baza = Math.min(limit, baza + Math.max(-1.25, Math.min(0.38, cel - baza)));
  // На высокой скорости оставляем возможность перестроиться между соседними рядами.
  const shagVbok = g.probka
    ? 0.085
    : 0.075 * Math.sqrt(Math.max(temp(g), skorost(g) / KREYSERSKAYA));
  g.polosa += Math.max(-shagVbok, Math.min(shagVbok, g.cel - g.polosa));
  if (g.probka) proehatProbku(g, g.probka, signal);
  g.km += (skorost(g) * KM_NA_EDINICU) / HZ;
  // Подгружаем трассу за горизонт, не сбрасывая жизни, очки и активные бонусы.
  if (g.km >= g.weeks * NEDELYA - 2 * SUTKI) {
    dobavitUchastok(g, g.weeks);
    g.weeks++;
  }
  const den = Math.floor(g.km / SUTKI) % DNI.length;
  if (den !== g.den) {
    g.den = den;
    g.etap = g.den < 2 ? 0 : g.den < 5 ? 1 : 2;
    signal?.('etap');
  }
  if (!g.probka) {
    obgon(g, signal);
    obochina(g, signal);
    if (g.pedal) intervaly(g);
  }
  // Машина может чуть раньше или позже пересечь ряд. Проверяем каждую отдельно.
  let novyyKofe = false;
  for (
    let i = 0;
    i < g.plan.length && g.plan[i].km <= g.km + 4 * KM_NA_EDINICU;
  ) {
    const p = g.plan[i];
    if (poziciya(g, p) > g.km) {
      i++;
      continue;
    }
    g.plan.splice(i, 1);
    if (g.probka) continue;
    if (dorogaSvobodna(g) && p.vid !== 'kofe') continue;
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
