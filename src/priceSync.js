/**
 * priceSync.js
 *
 * Pulls the official Bulgarian price open data from kolkostruva.bg (КЗП) and
 * keeps a compact, offline-ready price table on the device.
 *
 * Flow on every app start:
 *   1. If there is no connection, keep whatever was downloaded last time.
 *   2. If the cached snapshot is from today, do nothing.
 *   3. Otherwise probe the newest daily archive (today, then yesterday, …) with
 *      a HEAD request and download only the chains the user cares about.
 *   4. Parse the CSVs straight out of the ZIP stream, aggregate to one row per
 *      product per chain, and persist the result.
 *
 * The archive is ~20 MB and holds ~440k rows, so the ZIP is never written to
 * disk: it is streamed through fflate and only the aggregated table is stored.
 */

import { Directory, File, Paths } from 'expo-file-system';
import * as Network from 'expo-network';
import { Unzip, UnzipInflate } from 'fflate';

import { readJSON, writeJSON } from './storage';

const BASE_URL = 'https://kolkostruva.bg/opendata_files';
const CACHE_KEY = '@finexis/prices/v1';
const MAX_LOOKBACK_DAYS = 7;
const MAX_PRODUCTS_PER_CHAIN = 900;

/** Chains we can match by the file name inside the archive. */
export const CHAINS = [
  { id: 'lidl', label: 'Lidl', match: (name) => name.startsWith('Лидл') },
  { id: 'kaufland', label: 'Kaufland', match: (name) => name.startsWith('Кауфланд') },
  { id: 'billa', label: 'Billa', match: (name) => name.startsWith('Билла') },
];

const SIZE_RE = /\b\d+([.,]\d+)?\s*(л|l|мл|ml|гр|г|g|кг|kg|мг|mg|бр|бр\.|x|х)\b/gi;
const STOP_WORDS = new Set(['и', 'с', 'за', 'от', 'на', 'в', 'със', 'без', 'the', 'and', 'with']);

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function isoDate(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function archiveUrl(dateString) {
  return `${BASE_URL}/${dateString}.zip`;
}

/** Split one CSV line, honouring quoted fields with embedded commas. */
export function parseCsvLine(line) {
  const out = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      out.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out;
}

/**
 * Reduce a product name to a comparable key: lowercase, no brand punctuation,
 * no sizes or numbers. "1Л СЛЪНЧОГЛЕДОВО ОЛИО CLEVER" → "слънчогледово олио clever".
 */
export function productKey(name) {
  const cleaned = String(name || '')
    .toLowerCase()
    .replace(/[®™©]/g, ' ')
    .replace(SIZE_RE, ' ')
    .replace(/\b\d+([.,]\d+)?\b/g, ' ')
    .replace(/[^a-zа-я0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned
    .split(' ')
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token))
    .join(' ');
}

async function isOnline() {
  try {
    const state = await Network.getNetworkStateAsync();
    return Boolean(state.isConnected && state.isInternetReachable !== false);
  } catch {
    // If the module is unavailable, let the download attempt decide.
    return true;
  }
}

/* ------------------------------------------------------------------ */
/* Cache                                                               */
/* ------------------------------------------------------------------ */

export async function getCachedPrices() {
  const cached = await readJSON(CACHE_KEY, null);
  if (!cached || !Array.isArray(cached.products)) return null;
  return cached;
}

export function isStale(snapshot, now = new Date()) {
  if (!snapshot?.date) return true;
  return snapshot.date !== isoDate(now);
}

/* ------------------------------------------------------------------ */
/* Download + parse                                                    */
/* ------------------------------------------------------------------ */

/** Find the newest archive that actually exists, starting from today. */
async function findLatestArchive(now = new Date()) {
  for (let offset = 0; offset <= MAX_LOOKBACK_DAYS; offset += 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const dateString = isoDate(day);
    try {
      const response = await fetch(archiveUrl(dateString), { method: 'HEAD' });
      if (response.ok) return dateString;
    } catch {
      // Network hiccup — stop probing and let the caller fall back to cache.
      return null;
    }
  }
  return null;
}

/**
 * Stream a ZIP archive through fflate and aggregate prices per chain.
 * Only the chains in `wanted` are decompressed.
 *
 * The archive is ~20 MB and inflating it is synchronous CPU work, so the bytes
 * are pushed in slices with a yield between them. Without that the JS thread
 * stalls for seconds and the UI (including the tab bar) stops responding.
 */
async function aggregateArchive(bytes, wanted) {
  const perChain = {};
  const decoder = new TextDecoder('utf-8');

  const unzip = new Unzip();
  unzip.register(UnzipInflate);
  unzip.onfile = (file) => {
    const chain = CHAINS.find((candidate) => wanted.includes(candidate.id) && candidate.match(file.name));
    if (!chain) return;

    const products = (perChain[chain.id] = perChain[chain.id] || new Map());
    let tail = '';
    let isHeader = true;

    file.ondata = (error, chunk, final) => {
      if (error) return;
      const text = tail + decoder.decode(chunk, { stream: !final });
      const lines = text.split('\n');
      tail = final ? '' : lines.pop() || '';

      for (const raw of lines) {
        const line = raw.replace(/\r$/, '');
        if (!line) continue;
        if (isHeader) {
          isHeader = false;
          continue;
        }

        const cols = parseCsvLine(line);
        if (cols.length < 6) continue;

        const name = cols[2].trim();
        const price = Number(cols[5]);
        if (!name || !Number.isFinite(price) || price <= 0) continue;

        const key = productKey(name);
        if (!key) continue;

        const existing = products.get(key);
        if (!existing) {
          products.set(key, { name, min: price, max: price, count: 1 });
        } else {
          existing.min = Math.min(existing.min, price);
          existing.max = Math.max(existing.max, price);
          existing.count += 1;
        }
      }
    };

    file.start();
  };

  const SLICE = 512 * 1024;
  for (let offset = 0; offset < bytes.length; offset += SLICE) {
    const end = Math.min(offset + SLICE, bytes.length);
    unzip.push(bytes.subarray(offset, end), end === bytes.length);
    // Hand control back to the event loop so touches and animations keep running.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  const rows = [];
  for (const [chainId, products] of Object.entries(perChain)) {
    const chain = CHAINS.find((candidate) => candidate.id === chainId);
    const sorted = [...products.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, MAX_PRODUCTS_PER_CHAIN);

    for (const [key, value] of sorted) {
      rows.push({
        key,
        name: value.name,
        chain: chainId,
        chainLabel: chain?.label || chainId,
        price: Math.round(value.min * 100) / 100,
        maxPrice: Math.round(value.max * 100) / 100,
        offers: value.count,
      });
    }
  }

  return rows;
}

async function parseArchive(dateString, wanted) {
  const response = await fetch(archiveUrl(dateString));
  if (!response.ok) throw new Error(`ARCHIVE_${response.status}`);
  return aggregateArchive(new Uint8Array(await response.arrayBuffer()), wanted);
}

/** Group rows by product key so the UI can compare chains side by side. */
export function groupByProduct(rows = []) {
  const map = new Map();
  rows.forEach((row) => {
    if (!map.has(row.key)) {
      map.set(row.key, { key: row.key, name: row.name, offers: {} });
    }
    const entry = map.get(row.key);
    const current = entry.offers[row.chain];
    if (!current || row.price < current.price) {
      entry.offers[row.chain] = { chain: row.chain, chainLabel: row.chainLabel, price: row.price };
    }
  });

  return [...map.values()]
    .map((entry) => {
      const prices = Object.values(entry.offers).map((offer) => offer.price);
      const cheapest = Math.min(...prices);
      const dearest = Math.max(...prices);
      return {
        ...entry,
        cheapest,
        dearest,
        spread: Math.round((dearest - cheapest) * 100) / 100,
        chainCount: prices.length,
      };
    })
    .sort((a, b) => b.spread - a.spread || a.name.localeCompare(b.name, 'bg'));
}

/* ------------------------------------------------------------------ */
/* Public sync entry point                                             */
/* ------------------------------------------------------------------ */

let inFlight = null;

/**
 * Refresh the local price table when needed.
 *
 * @param {object} options
 * @param {string[]} [options.chains]  Chain ids to keep (defaults to all).
 * @param {boolean}  [options.force]   Ignore the "already fresh" check.
 * @returns {Promise<{status: 'fresh'|'updated'|'offline'|'failed'|'empty', snapshot: object|null}>}
 */
export async function syncPrices({ chains, force = false } = {}) {
  if (inFlight) return inFlight;

  const wanted = chains?.length ? chains : CHAINS.map((chain) => chain.id);

  inFlight = (async () => {
    const cached = await getCachedPrices();

    if (!force && cached && !isStale(cached)) {
      return { status: 'fresh', snapshot: cached };
    }

    if (!(await isOnline())) {
      return { status: cached ? 'offline' : 'empty', snapshot: cached };
    }

    try {
      const dateString = await findLatestArchive();
      if (!dateString) {
        return { status: cached ? 'offline' : 'empty', snapshot: cached };
      }

      if (!force && cached?.date === dateString) {
        return { status: 'fresh', snapshot: cached };
      }

      const rows = await parseArchive(dateString, wanted);
      if (!rows.length) {
        return { status: cached ? 'failed' : 'empty', snapshot: cached };
      }

      const snapshot = {
        date: dateString,
        downloadedAt: new Date().toISOString(),
        chains: wanted,
        products: rows,
        productCount: new Set(rows.map((row) => row.key)).size,
        offerCount: rows.length,
      };

      await writeJSON(CACHE_KEY, snapshot);
      return { status: 'updated', snapshot };
    } catch {
      return { status: cached ? 'failed' : 'empty', snapshot: cached };
    }
  })();

  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

/** Remove the cached table (used by "clear data"). */
export async function clearPriceCache() {
  await writeJSON(CACHE_KEY, null);
  try {
    const dir = new Directory(Paths.cache, 'kolkostruva');
    if (dir.exists) dir.delete();
  } catch {
    // Cache cleanup is best effort.
  }
}

/** Exposed for tests: parse a local ZIP file without touching the network. */
export async function parseArchiveFile(uri, chains) {
  const file = new File(uri);
  const bytes = new Uint8Array(await file.bytes());
  const wanted = chains?.length ? chains : CHAINS.map((chain) => chain.id);
  return aggregateArchive(bytes, wanted);
}
