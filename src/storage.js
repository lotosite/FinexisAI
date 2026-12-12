/**
 * storage.js
 *
 * All local persistence lives here. There is no SQL and no backend: every
 * collection is a JSON array stored under a single AsyncStorage key.
 *
 * On first launch `ensureSeeded()` writes a realistic demo dataset so all five
 * tabs have something meaningful to show immediately.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export const KEYS = {
  budget: '@finexis/budget',
  receipts: '@finexis/receipts',
  subscriptions: '@finexis/subscriptions',
  priceAlerts: '@finexis/priceAlerts',
  swaps: '@finexis/swaps',
  chat: '@finexis/chat',
  settings: '@finexis/settings',
  profile: '@finexis/profile',
  seeded: '@finexis/seeded/v1',
  seedLocale: '@finexis/seed-locale',
};

/** Bump when the demo dataset changes language or content. */
const SEED_LOCALE = 'bg-v1';

/* ------------------------------------------------------------------ */
/* Low level helpers                                                   */
/* ------------------------------------------------------------------ */

export async function readJSON(key, fallback) {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw == null) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (error) {
    console.warn(`[storage] failed to read ${key}`, error);
    return fallback;
  }
}

export async function writeJSON(key, value) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
    return value;
  } catch (error) {
    console.warn(`[storage] failed to write ${key}`, error);
    return value;
  }
}

export function makeId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/* ------------------------------------------------------------------ */
/* Date helpers for the seed data                                      */
/* ------------------------------------------------------------------ */

function isoDaysAgo(days) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function isoMonthsAgo(months, day = 12) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - months, day, 12, 0, 0, 0);
  return d.toISOString();
}

/* ------------------------------------------------------------------ */
/* Seed data                                                           */
/* ------------------------------------------------------------------ */

export function seedBudget() {
  return {
    monthlyBudget: 2400,
    monthlyIncome: 3200,
    savingsGoal: 600,
    currency: 'EUR',
    monthStartDay: 1,
    categories: {
      Groceries: 520,
      Dining: 260,
      Transport: 180,
      Subscriptions: 120,
      Utilities: 240,
      Shopping: 220,
      Health: 120,
      Other: 140,
    },
    updatedAt: new Date().toISOString(),
  };
}

export function seedReceipts() {
  return [
    {
      id: 'rcpt_seed_1',
      merchant: 'Лидл',
      date: isoDaysAgo(1),
      total: 64.37,
      category: 'Groceries',
      paymentMethod: 'Card',
      source: 'camera',
      items: [
        { name: 'Прясно мляко 1л', price: 1.49, quantity: 2 },
        { name: 'Пилешки гърди 400г', price: 5.99, quantity: 1 },
        { name: 'Басмати ориз 1кг', price: 2.79, quantity: 1 },
        { name: 'Домати 500г', price: 2.19, quantity: 1 },
        { name: 'Гауда 400г', price: 3.49, quantity: 1 },
        { name: 'Слънчогледово олио 1л', price: 2.99, quantity: 1 },
        { name: 'Кафе на зърна 500г', price: 8.49, quantity: 1 },
        { name: 'Прах за пране 20WL', price: 6.95, quantity: 1 },
        { name: 'Овесени ядки 500г', price: 1.29, quantity: 2 },
        { name: 'Банани 1кг', price: 1.99, quantity: 1 },
        { name: 'Кисело мляко 500г', price: 1.19, quantity: 2 },
        { name: 'Препарат за съдове 500мл', price: 1.45, quantity: 1 },
      ],
    },
    {
      id: 'rcpt_seed_2',
      merchant: 'Кафе Братя',
      date: isoDaysAgo(2),
      total: 12.8,
      category: 'Dining',
      paymentMethod: 'Card',
      source: 'camera',
      items: [
        { name: 'Капучино', price: 4.2, quantity: 2 },
        { name: 'Кроасан с бадеми', price: 4.4, quantity: 1 },
      ],
    },
    {
      id: 'rcpt_seed_3',
      merchant: 'Лукойл',
      date: isoDaysAgo(3),
      total: 58.4,
      category: 'Transport',
      paymentMethod: 'Card',
      source: 'camera',
      items: [{ name: 'Бензин А95 (38.2л)', price: 58.4, quantity: 1 }],
    },
    {
      id: 'rcpt_seed_4',
      merchant: 'Кауфланд',
      date: isoDaysAgo(4),
      total: 47.86,
      category: 'Groceries',
      paymentMethod: 'Card',
      source: 'camera',
      items: [
        { name: 'Пълнозърнест хляб', price: 1.89, quantity: 1 },
        { name: 'Масло 250г', price: 2.29, quantity: 1 },
        { name: 'Яйца 10 бр.', price: 3.19, quantity: 1 },
        { name: 'Картофи 2кг', price: 2.49, quantity: 1 },
        { name: 'Чушки 500г', price: 2.19, quantity: 1 },
        { name: 'Кисело мляко 500г', price: 1.09, quantity: 2 },
        { name: 'Тоалетна хартия 8 бр.', price: 4.29, quantity: 1 },
        { name: 'Замразени зеленчуци 400г', price: 1.99, quantity: 2 },
        { name: 'Кайма 500г', price: 4.49, quantity: 1 },
        { name: 'Спагети 500г', price: 0.79, quantity: 2 },
        { name: 'Ябълки 1кг', price: 1.99, quantity: 1 },
        { name: 'Кашкавал 300г', price: 2.39, quantity: 1 },
        { name: 'Минерална вода 6x1.5л', price: 2.99, quantity: 1 },
      ],
    },
    {
      id: 'rcpt_seed_5',
      merchant: 'Зара',
      date: isoDaysAgo(5),
      total: 85.75,
      category: 'Shopping',
      paymentMethod: 'Card',
      source: 'manual',
      items: [
        { name: 'Памучна риза', price: 49.9, quantity: 1 },
        { name: 'Тениска', price: 12.95, quantity: 2 },
        { name: 'Чорапи 3 чифта', price: 9.95, quantity: 1 },
      ],
    },
    {
      id: 'rcpt_seed_6',
      merchant: 'Netflix',
      date: isoDaysAgo(6),
      total: 13.99,
      category: 'Subscriptions',
      paymentMethod: 'Card',
      source: 'manual',
      items: [{ name: 'Стандартен план', price: 13.99, quantity: 1 }],
    },
    {
      id: 'rcpt_seed_7',
      merchant: 'Ресторант Да Винчи',
      date: isoDaysAgo(7),
      total: 46.5,
      category: 'Dining',
      paymentMethod: 'Card',
      source: 'manual',
      items: [
        { name: 'Паста Карбонара', price: 14.5, quantity: 2 },
        { name: 'Пица Маргарита', price: 11.5, quantity: 1 },
        { name: 'Червено вино 0.5л', price: 6.0, quantity: 1 },
      ],
    },
    {
      id: 'rcpt_seed_8',
      merchant: 'Аптека Марея',
      date: isoDaysAgo(8),
      total: 23.75,
      category: 'Health',
      paymentMethod: 'Card',
      source: 'manual',
      items: [
        { name: 'Витамин D3 1000IU', price: 12.95, quantity: 1 },
        { name: 'Ибупрофен 400мг', price: 6.4, quantity: 1 },
        { name: 'Лепенки', price: 4.4, quantity: 1 },
      ],
    },
    {
      id: 'rcpt_seed_9',
      merchant: 'Енерго-Про',
      date: isoDaysAgo(9),
      total: 96.3,
      category: 'Utilities',
      paymentMethod: 'Card',
      source: 'manual',
      items: [{ name: 'Ток за месеца', price: 96.3, quantity: 1 }],
    },
    {
      id: 'rcpt_seed_10',
      merchant: 'Билла',
      date: isoDaysAgo(10),
      total: 31.35,
      category: 'Groceries',
      paymentMethod: 'Card',
      source: 'camera',
      items: [
        { name: 'Сьомга 250г', price: 8.99, quantity: 1 },
        { name: 'Макарони 500г', price: 1.39, quantity: 3 },
        { name: 'Домати консерва', price: 0.99, quantity: 4 },
        { name: 'Пармезан 200г', price: 4.49, quantity: 1 },
        { name: 'Минерална вода 6x1.5л', price: 3.99, quantity: 1 },
        { name: 'Плодове микс', price: 6.5, quantity: 1 },
      ],
    },
    {
      id: 'rcpt_seed_11',
      merchant: 'Spotify',
      date: isoDaysAgo(11),
      total: 10.99,
      category: 'Subscriptions',
      paymentMethod: 'Card',
      source: 'manual',
      items: [{ name: 'Premium Individual', price: 10.99, quantity: 1 }],
    },
    {
      id: 'rcpt_seed_12',
      merchant: 'БДЖ',
      date: isoDaysAgo(12),
      total: 39.9,
      category: 'Transport',
      paymentMethod: 'Card',
      source: 'manual',
      items: [{ name: 'София - Варна', price: 39.9, quantity: 1 }],
    },
    {
      id: 'rcpt_seed_13',
      merchant: 'dm',
      date: isoDaysAgo(13),
      total: 19.1,
      category: 'Health',
      paymentMethod: 'Card',
      source: 'manual',
      items: [
        { name: 'Паста за зъби', price: 2.45, quantity: 2 },
        { name: 'Шампоан 250мл', price: 3.95, quantity: 1 },
        { name: 'Дезодорант', price: 2.75, quantity: 1 },
        { name: 'Слънцезащитен крем SPF50', price: 9.95, quantity: 1 },
      ],
    },
    {
      id: 'rcpt_seed_14',
      merchant: 'Технополис',
      date: isoDaysAgo(14),
      total: 129.0,
      category: 'Shopping',
      paymentMethod: 'Card',
      source: 'manual',
      items: [
        { name: 'USB-C хъб 7-в-1', price: 39.0, quantity: 1 },
        { name: 'Безжична мишка', price: 29.0, quantity: 1 },
        { name: 'HDMI кабел 2м', price: 12.0, quantity: 1 },
        { name: 'Калъф за лаптоп 14 инча', price: 49.0, quantity: 1 },
      ],
    },
    {
      id: 'rcpt_seed_15',
      merchant: 'Виктория',
      date: isoMonthsAgo(1, 14),
      total: 38.2,
      category: 'Dining',
      paymentMethod: 'Card',
      source: 'manual',
      items: [{ name: 'Обяд за двама', price: 38.2, quantity: 1 }],
    },
    {
      id: 'rcpt_seed_16',
      merchant: 'Лидл',
      date: isoMonthsAgo(1, 8),
      total: 92.15,
      category: 'Groceries',
      paymentMethod: 'Card',
      source: 'manual',
      items: [{ name: 'Седмичен пазар', price: 92.15, quantity: 1 }],
    },
    {
      id: 'rcpt_seed_17',
      merchant: 'Емаг',
      date: isoMonthsAgo(1, 22),
      total: 54.99,
      category: 'Shopping',
      paymentMethod: 'Card',
      source: 'manual',
      items: [{ name: 'Настолна лампа и кабели', price: 54.99, quantity: 1 }],
    },
  ];
}

export function seedSubscriptions() {
  return [
    {
      id: 'sub_netflix',
      name: 'Netflix Стандарт',
      category: 'Streaming',
      monthlyCost: 13.99,
      essential: false,
      lastUsedDaysAgo: 4,
      alternative: 'Мини на плана с реклами за 4.99/мес',
      alternativeCost: 4.99,
      note: 'Гледано 3 вечери тази седмица.',
    },
    {
      id: 'sub_spotify',
      name: 'Spotify Premium',
      category: 'Music',
      monthlyCost: 10.99,
      essential: false,
      lastUsedDaysAgo: 1,
      alternative: 'Duo план с партньор за 14.99/мес общо',
      alternativeCost: 7.5,
      note: 'Слушаш всеки ден, задръж го.',
    },
    {
      id: 'sub_gym',
      name: 'Фитнес Pulse',
      category: 'Fitness',
      monthlyCost: 34.9,
      essential: false,
      lastUsedDaysAgo: 46,
      alternative: 'Градска спортна карта на посещение за 12/мес',
      alternativeCost: 12,
      note: 'Последно влизане преди 46 дни.',
    },
    {
      id: 'sub_icloud',
      name: 'iCloud+ 200GB',
      category: 'Storage',
      monthlyCost: 2.99,
      essential: true,
      lastUsedDaysAgo: 0,
      alternative: 'Google One 100GB за 1.99/мес',
      alternativeCost: 1.99,
      note: 'Бекъпите зависят от него.',
    },
    {
      id: 'sub_adobe',
      name: 'Adobe Photography',
      category: 'Software',
      monthlyCost: 11.89,
      essential: false,
      lastUsedDaysAgo: 63,
      alternative: 'Affinity Photo еднократен лиценз 74.99',
      alternativeCost: 6.25,
      note: 'Отварян два пъти от март.',
    },
    {
      id: 'sub_mobile',
      name: 'A1 Мобилен',
      category: 'Phone',
      monthlyCost: 24.99,
      essential: true,
      lastUsedDaysAgo: 0,
      alternative: 'SIM-only план 20GB за 9.99/мес',
      alternativeCost: 9.99,
      note: 'Договорът изтича след 4 месеца.',
    },
    {
      id: 'sub_news',
      name: 'Капитал Digital',
      category: 'News',
      monthlyCost: 29.99,
      essential: false,
      lastUsedDaysAgo: 38,
      alternative: 'Седмичен дигитален достъп за 6.99/мес',
      alternativeCost: 6.99,
      note: 'Прочетени 2 статии миналия месец.',
    },
    {
      id: 'sub_cloud',
      name: 'Dropbox Plus',
      category: 'Storage',
      monthlyCost: 11.99,
      essential: false,
      lastUsedDaysAgo: 71,
      alternative: 'Обедини в iCloud+ 2TB за 9.99/мес',
      alternativeCost: 9.99,
      note: 'Дублира iCloud съхранението.',
    },
  ];
}

export function seedPriceAlerts() {
  return [
    { id: 'pa_1', item: 'Слънчогледово олио 1л', store: 'Кауфланд', price: 2.99, previousPrice: 2.49, unit: 'бутилка', updatedAt: isoDaysAgo(1) },
    { id: 'pa_2', item: 'Слънчогледово олио 1л', store: 'Лидл', price: 1.68, previousPrice: 1.68, unit: 'бутилка', updatedAt: isoDaysAgo(2) },
    { id: 'pa_3', item: 'Слънчогледово олио 1л', store: 'Билла', price: 2.04, previousPrice: 2.19, unit: 'бутилка', updatedAt: isoDaysAgo(3) },
    { id: 'pa_4', item: 'Кафе на зърна 500г', store: 'Кауфланд', price: 5.99, previousPrice: 6.49, unit: 'пакет', updatedAt: isoDaysAgo(2) },
    { id: 'pa_5', item: 'Кафе на зърна 500г', store: 'Лидл', price: 8.49, previousPrice: 8.49, unit: 'пакет', updatedAt: isoDaysAgo(4) },
    { id: 'pa_6', item: 'Кафе на зърна 500г', store: 'Билла', price: 7.99, previousPrice: 8.29, unit: 'пакет', updatedAt: isoDaysAgo(5) },
    { id: 'pa_7', item: 'Пилешки гърди 400г', store: 'Кауфланд', price: 5.99, previousPrice: 5.49, unit: 'пакет', updatedAt: isoDaysAgo(1) },
    { id: 'pa_8', item: 'Пилешки гърди 400г', store: 'Лидл', price: 4.79, previousPrice: 4.79, unit: 'пакет', updatedAt: isoDaysAgo(3) },
    { id: 'pa_9', item: 'Басмати ориз 1кг', store: 'Билла', price: 2.79, previousPrice: 2.49, unit: 'пакет', updatedAt: isoDaysAgo(6) },
    { id: 'pa_10', item: 'Басмати ориз 1кг', store: 'Азия Маркет', price: 1.89, previousPrice: 1.99, unit: 'пакет', updatedAt: isoDaysAgo(7) },
    { id: 'pa_11', item: 'Гауда 400г', store: 'Кауфланд', price: 3.49, previousPrice: 3.29, unit: 'пакет', updatedAt: isoDaysAgo(2) },
    { id: 'pa_12', item: 'Гауда 400г', store: 'Лидл', price: 2.79, previousPrice: 2.79, unit: 'пакет', updatedAt: isoDaysAgo(4) },
    { id: 'pa_13', item: 'Прах за пране 20WL', store: 'dm', price: 6.95, previousPrice: 7.45, unit: 'кутия', updatedAt: isoDaysAgo(3) },
    { id: 'pa_14', item: 'Прах за пране 20WL', store: 'Кауфланд', price: 5.49, previousPrice: 5.99, unit: 'кутия', updatedAt: isoDaysAgo(5) },
    { id: 'pa_15', item: 'Овесено мляко 1л', store: 'Кауфланд', price: 1.99, previousPrice: 1.79, unit: 'кутия', updatedAt: isoDaysAgo(1) },
    { id: 'pa_16', item: 'Овесено мляко 1л', store: 'Лидл', price: 1.29, previousPrice: 1.29, unit: 'кутия', updatedAt: isoDaysAgo(2) },
  ];
}

export function seedSwaps() {
  return [
    {
      id: 'swap_1',
      item: 'Слънчогледово олио 1л',
      currentStore: 'Кауфланд',
      currentPrice: 2.99,
      altStore: 'Лидл',
      altProduct: 'Vita D or слънчогледово олио 1л',
      altPrice: 1.68,
      quantity: 1,
      category: 'Groceries',
      reason: 'Същият клас рафинирано олио, цена на собствена марка.',
    },
    {
      id: 'swap_2',
      item: 'Кафе на зърна 500г',
      currentStore: 'Лидл',
      currentPrice: 8.49,
      altStore: 'Кауфланд',
      altProduct: 'K-Classic Crema 500г',
      altPrice: 5.99,
      quantity: 1,
      category: 'Groceries',
      reason: 'Сляпо тестване го оцени еднакво за филтър кафе.',
    },
    {
      id: 'swap_3',
      item: 'Пилешки гърди 400г',
      currentStore: 'Кауфланд',
      currentPrice: 5.99,
      altStore: 'Лидл',
      altProduct: 'Пилешки гърди 400г собствена марка',
      altPrice: 4.79,
      quantity: 2,
      category: 'Groceries',
      reason: 'Същото тегло, 20% по-евтино за пакет.',
    },
    {
      id: 'swap_4',
      item: 'Прах за пране 20WL',
      currentStore: 'dm',
      currentPrice: 6.95,
      altStore: 'Кауфланд',
      altProduct: 'Прах за цветно пране 20WL',
      altPrice: 5.49,
      quantity: 1,
      category: 'Groceries',
      reason: 'Същият брой пранета, по-ниска цена за пране.',
    },
    {
      id: 'swap_5',
      item: 'Басмати ориз 1кг',
      currentStore: 'Билла',
      currentPrice: 2.79,
      altStore: 'Азия Маркет',
      altProduct: 'Royal Basmati 1кг',
      altPrice: 1.89,
      quantity: 2,
      category: 'Groceries',
      reason: 'Цена за внос на едро, същата дължина на зърното.',
    },
    {
      id: 'swap_6',
      item: 'Гауда 400г',
      currentStore: 'Кауфланд',
      currentPrice: 3.49,
      altStore: 'Лидл',
      altProduct: 'Pilos Гауда 400г',
      altPrice: 2.79,
      quantity: 1,
      category: 'Groceries',
      reason: 'Същата масленост, 20% по-евтино.',
    },
    {
      id: 'swap_7',
      item: 'Овесено мляко 1л',
      currentStore: 'Кауфланд',
      currentPrice: 1.99,
      altStore: 'Лидл',
      altProduct: 'Овесена напитка 1л',
      altPrice: 1.29,
      quantity: 4,
      category: 'Groceries',
      reason: 'Купуването на 4 кутии месечно прави това най-голямата печалба.',
    },
  ];
}

export function seedSettings() {
  return {
    voiceEnabled: true,
    hapticsEnabled: true,
    currency: 'EUR',
    modelDownloaded: false,
    onboarded: true,
  };
}

/** Answers collected during onboarding. */
export function seedProfile() {
  return {
    stores: [],
    municipality: '',
    optimize: [],
    swapPreference: 'always',
    voiceEnabled: true,
    completedAt: null,
  };
}

export function seedChat() {
  return [
    {
      id: 'msg_seed_1',
      role: 'assistant',
      text: 'Здравей, аз съм Finexis. Работя изцяло на твоето устройство. Питай ме за бюджета, бележка или къде да намалиш разходите.',
      createdAt: isoDaysAgo(0),
    },
  ];
}


export async function ensureSeeded(force = false) {
  const already = await AsyncStorage.getItem(KEYS.seeded);
  if (already && !force) {
    await migrateSeedLocale();
    return false;
  }

  await Promise.all([
    writeJSON(KEYS.budget, seedBudget()),
    writeJSON(KEYS.receipts, seedReceipts()),
    writeJSON(KEYS.subscriptions, seedSubscriptions()),
    writeJSON(KEYS.priceAlerts, seedPriceAlerts()),
    writeJSON(KEYS.swaps, seedSwaps()),
    writeJSON(KEYS.settings, seedSettings()),
    writeJSON(KEYS.profile, seedProfile()),
    writeJSON(KEYS.chat, seedChat()),
    AsyncStorage.setItem(KEYS.seeded, new Date().toISOString()),
    AsyncStorage.setItem(KEYS.seedLocale, SEED_LOCALE),
  ]);

  return true;
}

/**
 * The demo dataset used to be in English. Replace only the untouched demo
 * records so real user data is never lost.
 */
async function migrateSeedLocale() {
  const locale = await AsyncStorage.getItem(KEYS.seedLocale);
  if (locale === SEED_LOCALE) return;

  const [receipts, subscriptions, priceAlerts, swaps, chat] = await Promise.all([
    getReceipts(),
    getSubscriptions(),
    getPriceAlerts(),
    getSwaps(),
    getChat(),
  ]);

  const isDemo = (list, prefix) => list.length > 0 && list.every((item) => String(item.id || '').startsWith(prefix));

  const updates = [];
  if (isDemo(receipts, 'rcpt_seed_')) updates.push(writeJSON(KEYS.receipts, seedReceipts()));
  if (isDemo(subscriptions, 'sub_')) updates.push(writeJSON(KEYS.subscriptions, seedSubscriptions()));
  if (isDemo(priceAlerts, 'pa_')) updates.push(writeJSON(KEYS.priceAlerts, seedPriceAlerts()));
  if (isDemo(swaps, 'swap_')) updates.push(writeJSON(KEYS.swaps, seedSwaps()));
  if (isDemo(chat, 'msg_seed_')) updates.push(writeJSON(KEYS.chat, seedChat()));

  updates.push(AsyncStorage.setItem(KEYS.seedLocale, SEED_LOCALE));
  await Promise.all(updates);
}

export async function resetAllData() {
  // AsyncStorage v3 uses removeMany, v2 uses multiRemove. Support both so the
  // app keeps working whichever version Expo resolves.
  const keys = Object.values(KEYS);
  if (typeof AsyncStorage.removeMany === 'function') {
    await AsyncStorage.removeMany(keys);
  } else {
    await AsyncStorage.multiRemove(keys);
  }
  await ensureSeeded(true);
}

/* ------------------------------------------------------------------ */
/* Typed accessors                                                     */
/* ------------------------------------------------------------------ */

export const getBudget = () => readJSON(KEYS.budget, seedBudget());
export const saveBudget = (budget) =>
  writeJSON(KEYS.budget, { ...budget, updatedAt: new Date().toISOString() });

export const getReceipts = () => readJSON(KEYS.receipts, []);
export const saveReceipts = (receipts) => writeJSON(KEYS.receipts, receipts);

export async function addReceipt(receipt) {
  const receipts = await getReceipts();
  const next = [{ ...receipt, id: receipt.id || makeId('rcpt') }, ...receipts];
  await saveReceipts(next);
  return next;
}

export async function deleteReceipt(id) {
  const receipts = await getReceipts();
  const next = receipts.filter((r) => r.id !== id);
  await saveReceipts(next);
  return next;
}

export const getSubscriptions = () => readJSON(KEYS.subscriptions, []);
export const saveSubscriptions = (subs) => writeJSON(KEYS.subscriptions, subs);

export async function toggleSubscription(id) {
  const subs = await getSubscriptions();
  const next = subs.map((s) => (s.id === id ? { ...s, essential: !s.essential } : s));
  await saveSubscriptions(next);
  return next;
}

export const getPriceAlerts = () => readJSON(KEYS.priceAlerts, []);
export const savePriceAlerts = (alerts) => writeJSON(KEYS.priceAlerts, alerts);

export const getSwaps = () => readJSON(KEYS.swaps, []);
export const saveSwaps = (swaps) => writeJSON(KEYS.swaps, swaps);

export async function toggleSwapApplied(id) {
  const swaps = await getSwaps();
  const next = swaps.map((s) => (s.id === id ? { ...s, applied: !s.applied } : s));
  await saveSwaps(next);
  return next;
}

export const getSettings = () => readJSON(KEYS.settings, seedSettings());
export const saveSettings = (settings) => writeJSON(KEYS.settings, settings);

export const getProfile = () => readJSON(KEYS.profile, seedProfile());
export const saveProfile = (profile) => writeJSON(KEYS.profile, profile);

export const getChat = () => readJSON(KEYS.chat, []);
export const saveChat = (messages) => writeJSON(KEYS.chat, messages.slice(-40));

export async function appendChat(message) {
  const chat = await getChat();
  const next = [...chat, { ...message, id: message.id || makeId('msg'), createdAt: message.createdAt || new Date().toISOString() }];
  await saveChat(next);
  return next;
}

/** One call that hydrates everything the app needs at boot. */
export async function loadAll() {
  await ensureSeeded();
  const [budget, receipts, subscriptions, priceAlerts, swaps, settings, profile, chat] = await Promise.all([
    getBudget(),
    getReceipts(),
    getSubscriptions(),
    getPriceAlerts(),
    getSwaps(),
    getSettings(),
    getProfile(),
    getChat(),
  ]);
  return { budget, receipts, subscriptions, priceAlerts, swaps, settings, profile, chat };
}
