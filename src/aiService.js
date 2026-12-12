/**
 * aiService.js
 *
 * ONE model, ONE context, FOUR behaviours.
 *
 * A single quantized Qwen2.5-1.5B-Instruct GGUF is loaded once into memory and
 * kept alive for the whole session. Every feature in the app calls the same
 * entry point:
 *
 *     askFinexisAI(roleInstruction, userData, maxTokens)
 *
 * The "role" is just a system prompt, so switching between receipt parsing,
 * financial advice, cost reduction and product swaps never reloads the model.
 *
 * If the GGUF file has not been downloaded yet the service transparently falls
 * back to a deterministic mock engine so the whole UI is testable immediately.
 */

import * as FileSystem from 'expo-file-system/legacy';

import {
  budgetSnapshot,
  recurringSummary,
  reductionScenario,
  swapSavings,
  swapsSummary,
  cheapestStoreFor,
  formatCurrency,
  round2,
  storeFacts,
  toNumber,
} from './mathEngine';
import { categoryLabel } from './i18n';

/* ------------------------------------------------------------------ */
/* Model configuration                                                 */
/* ------------------------------------------------------------------ */

export const MODEL = {
  fileName: 'Qwen2-VL-2B-Instruct-Q4_K_M.gguf',
  displayName: 'Qwen2-VL 2B Instruct (Q4_K_M)',
  approxSizeMb: 940,
  url: 'https://huggingface.co/ggml-org/Qwen2-VL-2B-Instruct-GGUF/resolve/main/Qwen2-VL-2B-Instruct-Q4_K_M.gguf',
  contextSize: 4096,
  // Vision projector. Without it the model can only read text, so receipt
  // photos would still need ML Kit OCR.
  mmproj: {
    fileName: 'mmproj-Qwen2-VL-2B-Instruct-Q8_0.gguf',
    approxSizeMb: 677,
    url: 'https://huggingface.co/ggml-org/Qwen2-VL-2B-Instruct-GGUF/resolve/main/mmproj-Qwen2-VL-2B-Instruct-Q8_0.gguf',
  },
};

const STOP_WORDS = ['<</s>>', '</s>', '<|im_end|>', '<|endoftext|>', '<|end|>'];

/* ------------------------------------------------------------------ */
/* Cloud provider (OpenRouter)                                         */
/* ------------------------------------------------------------------ */

/**
 * When EXPO_PUBLIC_OPENROUTER_API_KEY is set the same four roles run against a
 * hosted model instead of the GGUF, so the Co-Pilot tab works without a 1.6 GB
 * download. The local model stays the fallback: if the request fails the app
 * degrades exactly as it does today.
 */
const CLOUD = {
  apiKey: process.env.EXPO_PUBLIC_OPENROUTER_API_KEY || '',
  model: process.env.EXPO_PUBLIC_OPENROUTER_MODEL || 'anthropic/claude-haiku-5.5',
  baseUrl: 'https://openrouter.ai/api/v1',
  timeoutMs: 60000,
};

export function isCloudEnabled() {
  return CLOUD.apiKey.length > 0;
}

export function cloudModelName() {
  return CLOUD.model;
}

/** True for any real inference result, local or hosted. */
export function isAIMode(mode) {
  return mode === 'model' || mode === 'cloud';
}

function mimeForPath(path) {
  const ext = String(path).split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'heic') return 'image/heic';
  return 'image/jpeg';
}

async function imageToDataUrl(uri) {
  const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
  return `data:${mimeForPath(uri)};base64,${base64}`;
}

async function askCloudAI(roleInstruction, payload, maxTokens, options) {
  const content = options.imageDataUrl
    ? [
        { type: 'text', text: payload },
        { type: 'image_url', image_url: { url: options.imageDataUrl } },
      ]
    : payload;

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), CLOUD.timeoutMs) : null;

  try {
    const response = await fetch(`${CLOUD.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${CLOUD.apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://finexis.ai',
        'X-Title': 'Finexis AI',
      },
      body: JSON.stringify({
        model: CLOUD.model,
        messages: [
          { role: 'system', content: roleInstruction },
          { role: 'user', content },
        ],
        max_tokens: maxTokens,
        temperature: 0.2,
        // Hosted models on this gateway are reasoning models by default and
        // would spend the whole token budget thinking instead of answering.
        reasoning: { enabled: false },
      }),
      signal: controller?.signal,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`OPENROUTER_HTTP_${response.status}${detail ? `: ${detail.slice(0, 160)}` : ''}`);
    }

    const json = await response.json();
    return (json?.choices?.[0]?.message?.content || '').trim();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* Role prompts — the only thing that changes per tab                  */
/* ------------------------------------------------------------------ */

export const ROLES = {
  RECEIPT_PARSER: 'receipt_parser',
  FINANCIAL_ADVISOR: 'financial_advisor',
  COST_REDUCTION: 'cost_reduction',
  CHEAPER_SWAPS: 'cheaper_swaps',
  STORE_FINDER: 'store_finder',
};

const RECEIPT_PARSER_PROMPT = `You are a receipt OCR normaliser. You receive raw, messy OCR text from a photographed receipt or invoice.
Return ONLY a single minified JSON object, no prose, no markdown fences, matching exactly:
{"merchant":string,"date":"YYYY-MM-DD","total":number,"category":string,"items":[{"name":string,"price":number}]}
Rules:
- category must be one of: Groceries, Dining, Transport, Subscriptions, Utilities, Shopping, Health, Other.
- total is the final amount paid including tax. If several totals appear, use the grand total.
- items are the purchased line items with unit price. Skip tax lines, change lines and loyalty lines.
- Keep item names exactly as they appear in the receipt text, in Bulgarian if the receipt is Bulgarian.
- If a field is unknown use "" for strings, 0 for numbers, [] for items.
- Never invent items that are not in the text.`;

const FINANCIAL_ADVISOR_PROMPT = `Ти си Finexis, прям но приятелски финансов съветник на български език.
Получаваш JSON с факти, чиито числа вече са изчислени за теб. НИКОГА не смятай сам и не измисляй числа.
Отговаряй с ТОЧНО две кратки изречения на български, под 45 думи общо.
Първото изречение казва най-важния факт. Второто дава едно конкретно действие до края на месеца.
Без поздрави, без списъци, без markdown, без валутни символи освен този във фактите.`;

const COST_REDUCTION_PROMPT = `Ти си Finexis, одитор на абонаменти и повтарящи се разходи, който пише на български.
Получаваш JSON със списък повтарящи се разходи с месечни цени, дни от последно ползване и предложена алтернатива.
Върни САМО минифициран JSON: {"headline":string,"monthlySaving":number,"actions":[{"title":string,"detail":string,"saving":number}]}
Правила:
- От 2 до 4 действия, подредени по спестяване низходящо.
- Препоръчвай отказ или по-нисък план само за неща, които не са основни или не са ползвани 30+ дни.
- Никога не препоръчвай отказ на нещо, отбелязано като основно.
- headline е едно изречение под 20 думи. detail е едно изречение под 25 думи. Всичко на български.
- monthlySaving е сумата от спестяванията на действията.`;

const CHEAPER_SWAPS_PROMPT = `Ти си Finexis, асистент за сравняване на цени на хранителни стоки, който пише на български.
Получаваш JSON с артикули от сканирани бележки и ценова таблица на същите артикули в други магазини.
Върни САМО минифициран JSON: {"headline":string,"monthlySaving":number,"swaps":[{"item":string,"from":string,"to":string,"saving":number,"note":string}]}
Правила:
- От 1 до 4 замени, подредени по спестяване низходящо.
- Предлагай замяна само когато алтернативата е наистина по-евтина за същия продукт.
- note е едно кратко изречение под 18 думи защо замяната е равностойна. Всичко на български.
- monthlySaving е сумата от спестяванията на замените.`;

const STORE_FINDER_PROMPT = `Ти си Finexis, асистент за цени в магазините, който пише на български.
Получаваш JSON с ценова таблица от официалните данни на КЗП (kolkostruva.bg), артикули от сканирани бележки и техни цени в различните вериги.
Отговаряй с ТОЧНО две кратки изречения на български, под 45 думи общо.
Първото изречение казва кой магазин е най-евтин за питането. Второто дава едно конкретно действие.
Правила:
- Ползвай САМО числата от JSON. НИКОГА не смятай сам и не измисляй цени или магазини.
- Ако таблицата не съдържа търсения артикул, кажи честно, че няма данни, вместо да предполагаш.
- Без поздрави, без списъци, без markdown.`;

export const ROLE_PROMPTS = {
  [ROLES.RECEIPT_PARSER]: RECEIPT_PARSER_PROMPT,
  [ROLES.FINANCIAL_ADVISOR]: FINANCIAL_ADVISOR_PROMPT,
  [ROLES.COST_REDUCTION]: COST_REDUCTION_PROMPT,
  [ROLES.CHEAPER_SWAPS]: CHEAPER_SWAPS_PROMPT,
  [ROLES.STORE_FINDER]: STORE_FINDER_PROMPT,
};

/* ------------------------------------------------------------------ */
/* Model file management                                               */
/* ------------------------------------------------------------------ */

export function modelPath() {
  return `${FileSystem.documentDirectory}models/${MODEL.fileName}`;
}

export function mmprojPath() {
  return `${FileSystem.documentDirectory}models/${MODEL.mmproj.fileName}`;
}

export async function getModelStatus() {
  try {
    const dir = `${FileSystem.documentDirectory}models/`;
    const [info, projInfo] = await Promise.all([
      FileSystem.getInfoAsync(modelPath()),
      FileSystem.getInfoAsync(mmprojPath()),
    ]);

    return {
      downloaded: Boolean(info.exists),
      sizeMb: round2((info.size || 0) / (1024 * 1024)),
      path: modelPath(),
      dir,
      visionDownloaded: Boolean(projInfo.exists),
      visionSizeMb: round2((projInfo.size || 0) / (1024 * 1024)),
      visionPath: mmprojPath(),
    };
  } catch (error) {
    return { downloaded: false, sizeMb: 0, path: modelPath(), error: String(error) };
  }
}

let activeDownload = null;

async function downloadFile(url, target, onProgress) {
  const existing = await FileSystem.getInfoAsync(target);
  if (existing.exists) {
    onProgress?.({ progress: 1, bytesWritten: existing.size || 0, totalBytes: existing.size || 0 });
    return target;
  }

  const resumable = FileSystem.createDownloadResumable(url, target, {}, (data) => {
    const total = data.totalBytesExpectedToWrite || 0;
    onProgress?.({
      progress: total > 0 ? data.totalBytesWritten / total : 0,
      bytesWritten: data.totalBytesWritten,
      totalBytes: total,
    });
  });

  activeDownload = resumable;
  try {
    const result = await resumable.downloadAsync();
    return result?.uri || target;
  } catch (error) {
    await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => {});
    throw error;
  } finally {
    activeDownload = null;
  }
}

/**
 * Download the model and its vision projector into the app's document
 * directory. Progress is reported per file so the UI can show which part is
 * arriving.
 */
export async function downloadModel(onProgress) {
  const dir = `${FileSystem.documentDirectory}models/`;
  const dirInfo = await FileSystem.getInfoAsync(dir);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }

  await downloadFile(MODEL.url, modelPath(), (p) => onProgress?.({ ...p, file: 'model' }));
  await downloadFile(MODEL.mmproj.url, mmprojPath(), (p) => onProgress?.({ ...p, file: 'mmproj' }));

  return { cancelled: false, uri: modelPath(), visionUri: mmprojPath() };
}

export async function cancelModelDownload() {
  if (!activeDownload) return;
  try {
    await activeDownload.pauseAsync();
  } catch {
    // ignore — the download may already be finished
  }
  activeDownload = null;
}

export async function deleteModel() {
  await releaseModel();
  await FileSystem.deleteAsync(modelPath(), { idempotent: true }).catch(() => {});
  await FileSystem.deleteAsync(mmprojPath(), { idempotent: true }).catch(() => {});
}

/* ------------------------------------------------------------------ */
/* Single persistent Llama context                                     */
/* ------------------------------------------------------------------ */

let llamaModule = null;
let context = null;
let contextPromise = null;
let lastError = null;
let visionReady = false;

function loadLlamaModule() {
  if (llamaModule) return llamaModule;
  try {
    // Required lazily so the app still boots on web / Expo Go where the
    // native module is unavailable.
    llamaModule = require('llama.rn');
    return llamaModule;
  } catch (error) {
    lastError = error;
    return null;
  }
}

export function isModelLoaded() {
  return context != null;
}

/** True when the vision projector loaded, so photos can be read directly. */
export function isVisionReady() {
  return context != null && visionReady;
}

export function getLastError() {
  return lastError;
}

/**
 * Load the model exactly once. Concurrent callers share the same promise so we
 * can never end up with two contexts in memory.
 */
export async function loadModel(onProgress) {
  if (context) return context;
  if (contextPromise) return contextPromise;

  contextPromise = (async () => {
    const status = await getModelStatus();
    if (!status.downloaded) {
      lastError = new Error('MODEL_NOT_DOWNLOADED');
      return null;
    }

    const llama = loadLlamaModule();
    if (!llama?.initLlama) {
      lastError = new Error('LLAMA_NATIVE_MODULE_UNAVAILABLE');
      return null;
    }

    try {
      context = await llama.initLlama(
        {
          model: status.path,
          n_ctx: MODEL.contextSize,
          n_batch: 256,
          n_gpu_layers: 99,
          use_mlock: true,
          use_mmap: true,
        },
        (progress) => onProgress?.(progress),
      );

      // Vision is optional: a missing projector only disables photo input.
      visionReady = false;
      if (status.visionDownloaded && typeof context.initMultimodal === 'function') {
        try {
          visionReady = await context.initMultimodal({
            path: status.visionPath,
            use_gpu: true,
          });
        } catch (error) {
          lastError = error;
          visionReady = false;
        }
      }

      lastError = null;
      return context;
    } catch (error) {
      lastError = error;
      context = null;
      visionReady = false;
      return null;
    } finally {
      contextPromise = null;
    }
  })();

  return contextPromise;
}

export async function releaseModel() {
  if (!context) return;
  try {
    if (visionReady && typeof context.releaseMultimodal === 'function') {
      await context.releaseMultimodal();
    }
  } catch {
    // ignore
  }
  try {
    await context.release();
  } catch {
    // ignore
  }
  context = null;
  visionReady = false;
}

/* ------------------------------------------------------------------ */
/* The single unified entry point                                      */
/* ------------------------------------------------------------------ */

/**
 * @param {string} roleInstruction  One of ROLE_PROMPTS (or any custom system prompt).
 * @param {object|string} userData  Structured facts. Objects are JSON-stringified.
 * @param {number} maxTokens        Upper bound on generated tokens.
 * @param {object} [options]
 * @param {string} [options.imagePath]  Local image URI to attach (needs vision).
 * @returns {Promise<{text: string, mode: 'model'|'mock', ms: number}>}
 */
export async function askFinexisAI(roleInstruction, userData, maxTokens = 256, options = {}) {
  const startedAt = Date.now();
  const payload = typeof userData === 'string' ? userData : JSON.stringify(userData);

  // Cloud first when a key is configured: it needs no download and no native
  // module, so the Co-Pilot tab works on any build.
  if (isCloudEnabled()) {
    try {
      const imageDataUrl = options.imagePath ? await imageToDataUrl(options.imagePath) : null;
      const text = await askCloudAI(roleInstruction, payload, maxTokens, { imageDataUrl });
      if (text) {
        lastError = null;
        return { text, mode: 'cloud', provider: 'openrouter', ms: Date.now() - startedAt };
      }
      lastError = new Error('OPENROUTER_EMPTY_RESPONSE');
    } catch (error) {
      lastError = error;
    }
  }

  const ctx = await loadModel();
  if (!ctx) {
    return {
      text: '',
      mode: 'mock',
      ms: Date.now() - startedAt,
      reason: lastError?.message || 'MODEL_UNAVAILABLE',
    };
  }

  const mediaPaths = options.imagePath && visionReady ? [options.imagePath] : undefined;

  try {
    const result = await ctx.completion({
      messages: [
        { role: 'system', content: roleInstruction },
        { role: 'user', content: payload },
      ],
      n_predict: maxTokens,
      temperature: 0.2,
      top_k: 40,
      top_p: 0.9,
      repeat_penalty: 1.1,
      stop: STOP_WORDS,
      ...(mediaPaths ? { media_paths: mediaPaths } : {}),
    });

    return {
      text: (result?.text || '').trim(),
      mode: 'model',
      ms: Date.now() - startedAt,
    };
  } catch (error) {
    lastError = error;
    return { text: '', mode: 'mock', ms: Date.now() - startedAt, reason: String(error) };
  }
}

/* ------------------------------------------------------------------ */
/* JSON extraction                                                     */
/* ------------------------------------------------------------------ */

export function extractJSON(text) {
  if (!text) return null;
  const cleaned = String(text)
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  const first = cleaned.indexOf('{');
  const last = cleaned.lastIndexOf('}');
  if (first === -1 || last === -1 || last <= first) return null;

  const candidate = cleaned.slice(first, last + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    // Try a light repair pass for trailing commas.
    try {
      return JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1'));
    } catch {
      return null;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Heuristic receipt parser (mock mode + model repair)                 */
/* ------------------------------------------------------------------ */

const CATEGORY_KEYWORDS = [
  { category: 'Groceries', words: ['rewe', 'aldi', 'lidl', 'edeka', 'kaufland', 'penny', 'netto', 'dm', 'rossmann', 'supermarkt', 'market', 'grocery', 'food'] },
  { category: 'Dining', words: ['restaurant', 'cafe', 'coffee', 'bar', 'pizza', 'trattoria', 'vapiano', 'starbucks', 'bistro', 'imbiss', 'bakery'] },
  { category: 'Transport', words: ['shell', 'aral', 'esso', 'fuel', 'tank', 'bahn', 'train', 'metro', 'uber', 'taxi', 'parking', 'ticket'] },
  { category: 'Subscriptions', words: ['netflix', 'spotify', 'adobe', 'icloud', 'dropbox', 'subscription', 'premium', 'disney', 'youtube'] },
  { category: 'Utilities', words: ['stadtwerke', 'electric', 'gas', 'water', 'internet', 'vodafone', 'telekom', 'utility'] },
  { category: 'Health', words: ['apotheke', 'pharmacy', 'clinic', 'doctor', 'dental', 'vitamin', 'dm-drogerie'] },
  { category: 'Shopping', words: ['zara', 'h&m', 'amazon', 'mediamarkt', 'ikea', 'store', 'boutique', 'fashion'] },
];

function guessCategory(text) {
  const haystack = String(text || '').toLowerCase();
  for (const entry of CATEGORY_KEYWORDS) {
    if (entry.words.some((word) => haystack.includes(word))) return entry.category;
  }
  return 'Other';
}

function parseAmount(raw) {
  if (!raw) return null;
  const normalised = String(raw).replace(/[^\d.,-]/g, '').replace(',', '.');
  const value = Number.parseFloat(normalised);
  return Number.isFinite(value) ? round2(value) : null;
}

function parseDateFromText(text) {
  const patterns = [
    /(\d{4})-(\d{2})-(\d{2})/,
    /(\d{1,2})[./](\d{1,2})[./](\d{4})/,
    /(\d{1,2})[./](\d{1,2})[./](\d{2})\b/,
  ];

  for (const pattern of patterns) {
    const match = String(text).match(pattern);
    if (!match) continue;
    if (pattern === patterns[0]) {
      const [, y, m, d] = match;
      return `${y}-${m}-${d}`;
    }
    const [, a, b, c] = match;
    const year = c.length === 2 ? `20${c}` : c;
    // European receipts are day-first; only fall back to month-first when the
    // second number cannot be a month.
    const dayFirst = Number(b) <= 12;
    const day = dayFirst ? a : b;
    const month = dayFirst ? b : a;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * Lines that are totals, tax, or payment methods rather than purchased items.
 * Word boundaries matter: "ust" must not match "Hähnchenbrust".
 */
const PAYMENT_OR_TOTAL_LINE =
  /\b(total|summe|gesamt|amount due|balance|tax|mwst|ust|vat|change|rückgeld|bar|ec[- ]?karte|karte|card|visa|mastercard|debit|credit|payment|zahlung|gegeben|trinkgeld|tip)\b/i;

/**
 * Deterministic OCR → structured receipt. Used when the model is unavailable
 * and also as a safety net when the model returns unusable JSON.
 */
export function heuristicParseReceipt(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const merchant =
    lines.find((line) => /[a-zA-Z]{3,}/.test(line) && !/^\d/.test(line))?.slice(0, 48) || 'Unknown merchant';

  let total = null;
  const totalLine = lines.find((line) => /(total|summe|gesamt|amount due|balance)/i.test(line));
  if (totalLine) {
    const amounts = totalLine.match(/\d+[.,]\d{2}/g);
    if (amounts?.length) total = parseAmount(amounts[amounts.length - 1]);
  }
  if (total == null) {
    const allAmounts = String(rawText).match(/\d+[.,]\d{2}/g) || [];
    const parsed = allAmounts.map(parseAmount).filter((n) => n != null);
    total = parsed.length ? Math.max(...parsed) : 0;
  }

  const items = [];
  lines.forEach((line) => {
    if (PAYMENT_OR_TOTAL_LINE.test(line)) return;
    const match = line.match(/^(.*?)\s+(\d+[.,]\d{2})\s*[A-Z]?$/);
    if (!match) return;
    const name = match[1].replace(/^\d+\s*[xX*]\s*/, '').trim();
    const price = parseAmount(match[2]);
    if (!name || name.length < 2 || price == null || price <= 0) return;
    items.push({ name: name.slice(0, 48), price });
  });

  return {
    merchant,
    date: parseDateFromText(rawText),
    total: round2(total || 0),
    category: guessCategory(`${merchant} ${rawText}`),
    items: items.slice(0, 24),
  };
}

function normaliseReceipt(parsed, rawText) {
  const fallback = heuristicParseReceipt(rawText);
  if (!parsed || typeof parsed !== 'object') return fallback;

  const items = Array.isArray(parsed.items)
    ? parsed.items
        .map((item) => ({
          name: String(item?.name || '').slice(0, 48),
          price: round2(toNumber(item?.price)),
        }))
        .filter((item) => item.name && item.price > 0)
    : [];

  const total = round2(toNumber(parsed.total)) || fallback.total;

  return {
    merchant: String(parsed.merchant || fallback.merchant).slice(0, 48),
    date: /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : fallback.date,
    total,
    category: CATEGORY_KEYWORDS.some((c) => c.category === parsed.category)
      ? parsed.category
      : fallback.category,
    items: items.length ? items : fallback.items,
  };
}

/* ------------------------------------------------------------------ */
/* Public feature APIs                                                 */
/* ------------------------------------------------------------------ */

/** Mode 1 — Receipt Parser. */
export async function parseReceipt(rawText) {
  const result = await askFinexisAI(RECEIPT_PARSER_PROMPT, rawText, 512);
  const parsed = extractJSON(result.text);
  const receipt = normaliseReceipt(parsed, rawText);
  return {
    receipt,
    mode: parsed ? result.mode : 'mock',
    ms: result.ms,
    raw: result.text,
  };
}

/**
 * Mode 1b — Receipt Parser straight from a photo.
 *
 * Uses the vision projector so no OCR module is needed. Returns `null` when
 * vision is unavailable so the caller can fall back to ML Kit or manual text.
 */
export async function parseReceiptImage(imagePath) {
  if (!isVisionReady() && !isCloudEnabled()) return null;

  const result = await askFinexisAI(
    RECEIPT_PARSER_PROMPT,
    'Read this receipt photo and return the JSON object.',
    512,
    { imagePath },
  );

  const parsed = extractJSON(result.text);
  if (!parsed) return null;

  return {
    receipt: normaliseReceipt(parsed, ''),
    mode: result.mode,
    ms: result.ms,
    raw: result.text,
  };
}

/** Mode 2 — Financial Advisor. Two sentences, spoken and written. */
export async function getFinancialAdvice({ budget, receipts, subscriptions, priceAlerts, now }) {
  const snapshot = budgetSnapshot({ budget, receipts, now });
  const recurring = recurringSummary(subscriptions);
  const currency = snapshot.currency;

  const facts = {
    currency,
    month: snapshot.monthLabel,
    budget: snapshot.monthlyBudget,
    spent: snapshot.spent,
    remaining: snapshot.remaining,
    percentUsed: snapshot.percentUsed,
    daysRemaining: snapshot.daysRemaining,
    safeDailySpend: snapshot.dailyAllowance,
    projectedSpend: snapshot.projectedSpend,
    projectedOverage: snapshot.projectedOverage,
    savingsGoal: snapshot.savingsGoal,
    projectedSavings: snapshot.projectedSavings,
    status: snapshot.status,
    topCategory: snapshot.topCategory,
    overspent: snapshot.overspentCategories.map((c) => c.category),
    recurringMonthly: recurring.monthly,
    unusedSubscriptions: recurring.unusedCount,
    priceAlerts: priceAlerts?.length || 0,
  };

  const result = await askFinexisAI(FINANCIAL_ADVISOR_PROMPT, facts, 160);
  const text = cleanAdvice(result.text);

  if (text) {
    return { text, mode: result.mode, ms: result.ms, facts, snapshot };
  }

  return {
    text: mockFinancialAdvice(snapshot, recurring, currency),
    mode: 'mock',
    ms: result.ms,
    facts,
    snapshot,
  };
}

function cleanAdvice(text) {
  if (!text) return '';
  const stripped = String(text)
    .replace(/```[\s\S]*?```/g, '')
    .replace(/^["'\s]+|["'\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped.length < 20) return '';
  const sentences = stripped.match(/[^.!?]+[.!?]+/g);
  if (!sentences) return stripped;
  return sentences.slice(0, 2).join(' ').trim();
}

function mockFinancialAdvice(snapshot, recurring, currency) {
  const money = (v) => formatCurrency(v, currency, { decimals: 0 });

  if (snapshot.status === 'over') {
    return `Над бюджета си с ${money(Math.abs(snapshot.remaining))} от ${money(
      snapshot.monthlyBudget,
    )} и остават ${snapshot.daysRemaining} дни. Замрази неосновните разходи и спри ${recurring.unusedCount} неползвани абонамента за ${money(
      recurring.unusedMonthly,
    )} на месец.`;
  }

  if (snapshot.status === 'tight') {
    return `Използвал си ${Math.round(snapshot.percentUsed)}% от бюджета и остават ${money(
      snapshot.remaining,
    )} за ${snapshot.daysRemaining} дни. Дръж дневния разход до ${money(
      snapshot.dailyAllowance,
    )} и спри покупките в категория „${categoryLabel(snapshot.topCategory?.category)}“.`;
  }

  return `В план си с ${money(snapshot.remaining)} останали и безопасен дневен разход от ${money(
    snapshot.dailyAllowance,
  )}. Прехвърли ${money(Math.min(snapshot.remaining, snapshot.savingsGoal))} в спестявания още сега, за да не се изхарчи излишъкът.`;
}

/** Mode 3 — Cost-Reduction Alternatives. */
export async function getCostReductionAdvice({ subscriptions, budget, receipts, now }) {
  const summary = recurringSummary(subscriptions);
  const snapshot = budgetSnapshot({ budget, receipts, now });
  const currency = snapshot.currency;

  const payload = {
    currency,
    monthlyRecurring: summary.monthly,
    optionalMonthly: summary.optionalMonthly,
    unusedCount: summary.unusedCount,
    items: subscriptions.map((s) => ({
      name: s.name,
      category: s.category,
      monthly: s.monthlyCost,
      essential: !!s.essential,
      lastUsedDaysAgo: s.lastUsedDaysAgo,
      alternative: s.alternative,
      alternativeCost: s.alternativeCost,
    })),
  };

  const result = await askFinexisAI(COST_REDUCTION_PROMPT, payload, 384);
  const parsed = extractJSON(result.text);

  if (parsed && Array.isArray(parsed.actions) && parsed.actions.length) {
    const actions = parsed.actions.slice(0, 4).map((action) => ({
      title: String(action.title || 'Review subscription').slice(0, 60),
      detail: String(action.detail || '').slice(0, 140),
      saving: round2(toNumber(action.saving)),
    }));
    return {
      headline: String(parsed.headline || '').slice(0, 120) || mockReductionHeadline(summary, currency),
      monthlySaving: round2(toNumber(parsed.monthlySaving)) || round2(actions.reduce((a, b) => a + b.saving, 0)),
      actions,
      mode: result.mode,
      summary,
    };
  }

  return { ...mockCostReduction(subscriptions, summary, currency), mode: 'mock', summary };
}

function mockReductionHeadline(summary, currency) {
  return `${summary.unusedCount} абонамента за ${formatCurrency(
    summary.unusedMonthly,
    currency,
    { decimals: 0 },
  )}/мес не са ползвани повече от месец.`;
}

function mockCostReduction(subscriptions, summary, currency) {
  const candidates = subscriptions
    .filter((s) => !s.essential)
    .map((s) => {
      const altCost = toNumber(s.alternativeCost, s.monthlyCost);
      const saving = round2(Math.max(s.monthlyCost - altCost, 0));
      const unused = toNumber(s.lastUsedDaysAgo) >= 30;
      return {
        title: unused ? `Спри ${s.name}` : `Намали плана на ${s.name}`,
        detail: unused
          ? `Неползван ${s.lastUsedDaysAgo} дни. ${s.alternative || 'Спри го и се абонирай отново при нужда.'}`
          : s.alternative || 'Мини на по-евтиния план.',
        saving,
        priority: (unused ? 100 : 0) + saving,
      };
    })
    .filter((a) => a.saving > 0)
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 4)
    .map(({ priority, ...rest }) => rest);

  const monthlySaving = round2(candidates.reduce((acc, a) => acc + a.saving, 0));

  return {
    headline: mockReductionHeadline(summary, currency),
    monthlySaving,
    actions: candidates,
  };
}

/** Mode 4 — Cheaper Product Swaps. */
export async function getCheaperSwapAdvice({ receipts, priceAlerts, swaps, budget, now }) {
  const snapshot = budgetSnapshot({ budget, receipts, now });
  const currency = snapshot.currency;

  const recentItems = [];
  receipts.slice(0, 6).forEach((receipt) => {
    (receipt.items || []).forEach((item) => {
      recentItems.push({
        item: item.name,
        paid: item.price,
        store: receipt.merchant,
        quantity: item.quantity || 1,
      });
    });
  });

  const payload = {
    currency,
    scannedItems: recentItems.slice(0, 18),
    priceTable: priceAlerts.map((a) => ({ item: a.item, store: a.store, price: a.price })),
  };

  const result = await askFinexisAI(CHEAPER_SWAPS_PROMPT, payload, 384);
  const parsed = extractJSON(result.text);

  if (parsed && Array.isArray(parsed.swaps) && parsed.swaps.length) {
    const rows = parsed.swaps.slice(0, 4).map((swap) => ({
      item: String(swap.item || '').slice(0, 48),
      from: String(swap.from || '').slice(0, 40),
      to: String(swap.to || '').slice(0, 60),
      saving: round2(toNumber(swap.saving)),
      note: String(swap.note || '').slice(0, 120),
    }));
    return {
      headline: String(parsed.headline || '').slice(0, 120) || mockSwapHeadline(swaps, currency),
      monthlySaving: round2(toNumber(parsed.monthlySaving)) || round2(rows.reduce((a, b) => a + b.saving, 0)),
      swaps: rows,
      mode: result.mode,
    };
  }

  return { ...mockCheaperSwaps(swaps, priceAlerts, currency), mode: 'mock' };
}

function mockSwapHeadline(swaps, currency) {
  const summary = swapsSummary(swaps);
  return `Замяната на ${summary.count} основни продукта с марки на магазина спестява ${formatCurrency(
    summary.monthly,
    currency,
    { decimals: 0 },
  )} на месец.`;
}

function mockCheaperSwaps(swaps, priceAlerts, currency) {
  const summary = swapsSummary(swaps);
  const rows = summary.rows
    .filter((row) => row.savings.isCheaper)
    .sort((a, b) => b.savings.monthly - a.savings.monthly)
    .slice(0, 4)
    .map((row) => {
      const cheapest = cheapestStoreFor(row.item, priceAlerts);
      return {
        item: row.item,
        from: `${row.currentStore} · ${formatCurrency(row.currentPrice, currency)}`,
        to: `${row.altStore} · ${row.altProduct}`,
        saving: row.savings.monthly,
        note: cheapest
          ? `${row.reason} Най-евтино: ${cheapest.store} на ${formatCurrency(cheapest.price, currency)}.`
          : row.reason,
      };
    });

  return {
    headline: mockSwapHeadline(swaps, currency),
    monthlySaving: round2(rows.reduce((acc, r) => acc + r.saving, 0)),
    swaps: rows,
  };
}

/** Mode 5 — Store price lookup backed by the synced kolkostruva.bg table. */
export async function getStoreAdvice({ question, prices, priceAlerts, receipts, budget, now }) {
  const facts = storeFacts({ prices, priceAlerts, receipts });
  const snapshot = budgetSnapshot({ budget, receipts, now });
  const currency = snapshot.currency;

  const payload = {
    currency,
    question: String(question || '').slice(0, 200),
    priceDate: facts.priceDate,
    stores: facts.stores,
    productCount: facts.productCount,
    cheapestByItem: facts.cheapestByItem,
    cheaperThanPaid: facts.cheaperThanPaid,
    potentialMonthlySaving: facts.potentialMonthlySaving,
    alerts: facts.alerts,
  };

  const result = await askFinexisAI(STORE_FINDER_PROMPT, payload, 160);
  const text = cleanAdvice(result.text);

  if (text) {
    return { text, mode: result.mode, ms: result.ms, facts };
  }

  return {
    text: mockStoreAdvice(facts, currency),
    mode: 'mock',
    ms: result.ms,
    facts,
  };
}

function mockStoreAdvice(facts, currency) {
  const money = (v) => formatCurrency(v, currency, { decimals: 2 });

  if (!facts.cheapestByItem.length) {
    return 'Още няма синхронизирана ценова таблица. Отвори раздел „Замени“ и обнови цените, за да сравнявам магазините.';
  }

  const best = facts.cheaperThanPaid[0];
  if (best) {
    return `${best.item} е ${money(best.cheapestPrice)} в ${best.cheapestStore}, а си платил ${money(
      best.paid,
    )} в ${best.paidAt}. Смени магазина за този артикул и спестяваш ${money(
      facts.potentialMonthlySaving,
    )} на месец.`;
  }

  const top = facts.cheapestByItem[0];
  return `Най-голямата разлика е при ${top.item}: ${money(top.cheapestPrice)} в ${
    top.cheapestStore
  } срещу ${money(top.dearestPrice)} в другите вериги. Пазарувай този артикул в ${top.cheapestStore}.`;
}

/** Scenario helper used by the Alternatives slider. */
export function scenarioFor(subscriptions, cutPercent) {
  return reductionScenario(subscriptions, cutPercent);
}

/** Convenience re-export so screens only import from one place. */
export { swapSavings, swapsSummary, recurringSummary, budgetSnapshot, storeFacts };
