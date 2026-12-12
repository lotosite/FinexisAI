/**
 * mathEngine.js
 *
 * Pure, deterministic money math. The AI never does arithmetic: every number
 * shown in the UI (balances, allowances, savings, projections) is produced here
 * and then handed to the model as already-computed facts.
 *
 * All functions are pure and side-effect free so they are trivial to unit test.
 */

/** Round to 2 decimals without floating point drift (e.g. 0.1 + 0.2). */
export function round2(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function toNumber(value, fallback = 0) {
  const n = typeof value === 'string' ? Number(value.replace(/[^0-9.-]/g, '')) : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function sum(values) {
  return round2(values.reduce((acc, v) => acc + toNumber(v), 0));
}

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function percent(part, whole) {
  const w = toNumber(whole);
  if (w <= 0) return 0;
  return round2((toNumber(part) / w) * 100);
}

/** 'YYYY-MM' key used to group receipts by month. */
export function monthKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return monthKey(new Date());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(key) {
  const [year, month] = String(key).split('-').map(Number);
  if (!year || !month) return String(key);
  return new Date(year, month - 1, 1).toLocaleDateString('bg-BG', {
    month: 'long',
    year: 'numeric',
  });
}

export function daysInMonth(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

export function daysElapsed(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return d.getDate();
}

export function daysRemaining(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return Math.max(daysInMonth(d) - d.getDate(), 0);
}

export function isSameMonth(dateString, key = monthKey()) {
  return monthKey(dateString) === key;
}

export function receiptsForMonth(receipts = [], key = monthKey()) {
  return receipts.filter((r) => isSameMonth(r.date, key));
}

/**
 * The user's financial month can start on any day (payday). Returns the
 * half-open range [start, end) for the cycle that contains `now`.
 */
export function cycleRange(now = new Date(), startDay = 1) {
  const d = now instanceof Date ? now : new Date(now);
  const day = clamp(Math.round(toNumber(startDay, 1)), 1, 28);
  const start = new Date(d.getFullYear(), d.getMonth(), day);
  if (d.getDate() < day) start.setMonth(start.getMonth() - 1);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, day);
  return { start, end, startDay: day };
}

export function receiptsForCycle(receipts = [], now = new Date(), startDay = 1) {
  const { start, end } = cycleRange(now, startDay);
  return receipts.filter((receipt) => {
    const d = new Date(receipt.date);
    return !Number.isNaN(d.getTime()) && d >= start && d < end;
  });
}

/** Day counts for the current financial cycle. */
export function cycleDays(now = new Date(), startDay = 1) {
  const d = now instanceof Date ? now : new Date(now);
  const { start, end } = cycleRange(d, startDay);
  const totalDays = Math.round((end - start) / 86400000);
  const elapsed = Math.min(Math.max(Math.floor((d - start) / 86400000) + 1, 1), totalDays);
  return { totalDays, elapsed, remaining: Math.max(totalDays - elapsed, 0) };
}

export function totalSpent(receipts = []) {
  return sum(receipts.map((r) => r.total));
}

/** Group spend per category, sorted high → low. */
export function categoryTotals(receipts = []) {
  const map = new Map();
  receipts.forEach((receipt) => {
    const category = receipt.category || 'Other';
    map.set(category, round2((map.get(category) || 0) + toNumber(receipt.total)));
  });
  return [...map.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);
}

/**
 * The single source of truth for the Home dashboard.
 * Returns every derived number the UI and the AI advisor need.
 */
export function budgetSnapshot({ budget = {}, receipts = [], now = new Date() } = {}) {
  const key = monthKey(now);
  const startDay = clamp(Math.round(toNumber(budget.monthStartDay, 1)), 1, 28);
  const monthReceipts = receiptsForCycle(receipts, now, startDay);
  const spent = totalSpent(monthReceipts);

  const monthlyBudget = toNumber(budget.monthlyBudget);
  const monthlyIncome = toNumber(budget.monthlyIncome);
  const savingsGoal = toNumber(budget.savingsGoal);

  const remaining = round2(monthlyBudget - spent);
  const percentUsed = percent(spent, monthlyBudget);
  const { totalDays, elapsed, remaining: left } = cycleDays(now, startDay);

  // Allowance = what is still safe to spend per remaining day.
  const dailyAllowance = left > 0 ? round2(Math.max(remaining, 0) / left) : round2(Math.max(remaining, 0));
  const paceAllowance = totalDays > 0 ? round2(monthlyBudget / totalDays) : 0;
  const projectedSpend = elapsed > 0 ? round2((spent / elapsed) * totalDays) : spent;
  const projectedOverage = round2(Math.max(projectedSpend - monthlyBudget, 0));
  const projectedSavings = round2(Math.max(monthlyIncome - projectedSpend, 0));

  const categories = categoryTotals(monthReceipts);
  const topCategory = categories[0] || null;

  const categoryBudget = budget.categories || {};
  const categoryStatus = Object.entries(categoryBudget).map(([category, limit]) => {
    const used = categories.find((c) => c.category === category)?.total || 0;
    return {
      category,
      limit: round2(limit),
      used,
      remaining: round2(toNumber(limit) - used),
      percentUsed: percent(used, limit),
    };
  });

  const overspentCategories = categoryStatus.filter((c) => c.remaining < 0);

  let status = 'healthy';
  if (monthlyBudget > 0 && spent > monthlyBudget) status = 'over';
  else if (percentUsed >= 85) status = 'tight';
  else if (percentUsed >= 60) status = 'watch';

  return {
    monthKey: key,
    monthLabel: monthLabel(key),
    monthStartDay: startDay,
    monthlyBudget,
    monthlyIncome,
    savingsGoal,
    spent,
    remaining,
    percentUsed,
    totalDays,
    daysElapsed: elapsed,
    daysRemaining: left,
    dailyAllowance,
    paceAllowance,
    projectedSpend,
    projectedOverage,
    projectedSavings,
    savingsRate: percent(projectedSavings, monthlyIncome),
    receiptCount: monthReceipts.length,
    categories,
    categoryStatus,
    overspentCategories,
    topCategory,
    status,
    currency: budget.currency || 'EUR',
  };
}

/** Compare this cycle against the previous one for the trend chip. */
export function spendTrend(receipts = [], now = new Date(), startDay = 1) {
  const { start } = cycleRange(now, startDay);
  const previousDate = new Date(start.getFullYear(), start.getMonth() - 1, start.getDate());

  const current = totalSpent(receiptsForCycle(receipts, now, startDay));
  const previous = totalSpent(receiptsForCycle(receipts, previousDate, startDay));
  const delta = round2(current - previous);
  const deltaPercent = previous > 0 ? percent(delta, previous) : 0;

  return { current, previous, delta, deltaPercent, direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat' };
}

/** Spend per day for the last `days` days, oldest first. */
export function dailySpendSeries(receipts = [], days = 7, now = new Date()) {
  const series = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const dayTotal = sum(
      receipts
        .filter((r) => {
          const d = new Date(r.date);
          return (
            d.getFullYear() === day.getFullYear() &&
            d.getMonth() === day.getMonth() &&
            d.getDate() === day.getDate()
          );
        })
        .map((r) => r.total),
    );
    series.push({
      date: day,
      label: day.toLocaleDateString('bg-BG', { weekday: 'short' }).slice(0, 2),
      total: dayTotal,
    });
  }
  return series;
}

/** Recurring subscriptions / habits rolled up to a monthly and yearly cost. */
export function recurringSummary(subscriptions = []) {
  const monthly = sum(subscriptions.map((s) => s.monthlyCost));
  const yearly = round2(monthly * 12);
  const unused = subscriptions.filter((s) => toNumber(s.lastUsedDaysAgo) >= 30);
  const unusedMonthly = sum(unused.map((s) => s.monthlyCost));
  const essentialMonthly = sum(subscriptions.filter((s) => s.essential).map((s) => s.monthlyCost));

  return {
    count: subscriptions.length,
    monthly,
    yearly,
    unusedCount: unused.length,
    unusedMonthly,
    unusedYearly: round2(unusedMonthly * 12),
    essentialMonthly,
    optionalMonthly: round2(monthly - essentialMonthly),
    items: subscriptions,
  };
}

/** Savings for a single 1-to-1 product swap. */
export function swapSavings(swap = {}) {
  const current = toNumber(swap.currentPrice);
  const alternative = toNumber(swap.altPrice);
  const perUnit = round2(current - alternative);
  const quantity = Math.max(toNumber(swap.quantity, 1), 1);
  const monthly = round2(perUnit * quantity);
  return {
    perUnit,
    monthly,
    yearly: round2(monthly * 12),
    percentSaved: percent(perUnit, current),
    isCheaper: perUnit > 0,
  };
}

export function swapsSummary(swaps = []) {
  const rows = swaps.map((swap) => ({ ...swap, savings: swapSavings(swap) }));
  const monthly = sum(rows.map((r) => r.savings.monthly));
  return {
    rows,
    monthly,
    yearly: round2(monthly * 12),
    count: rows.length,
    best: rows.slice().sort((a, b) => b.savings.monthly - a.savings.monthly)[0] || null,
  };
}

/** Cheapest store for a given item across the price alert table. */
export function cheapestStoreFor(itemName, priceAlerts = []) {
  const needle = String(itemName || '').toLowerCase().trim();
  if (!needle) return null;
  const matches = priceAlerts.filter((alert) => {
    const haystack = `${alert.item} ${alert.store}`.toLowerCase();
    return haystack.includes(needle) || needle.includes(String(alert.item || '').toLowerCase());
  });
  if (!matches.length) return null;
  return matches.slice().sort((a, b) => toNumber(a.price) - toNumber(b.price))[0];
}

/** Price change between the last two observations of an alert. */
export function priceChange(alert = {}) {
  const price = toNumber(alert.price);
  const previous = toNumber(alert.previousPrice, price);
  const delta = round2(price - previous);
  return {
    delta,
    percent: percent(delta, previous),
    direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
  };
}

/* ------------------------------------------------------------------ */
/* Store price table (kolkostruva.bg snapshot)                         */
/* ------------------------------------------------------------------ */

/**
 * The synced snapshot stores one row per product per chain. Group it into
 * "this product, these chains, this spread" so the model can answer
 * "where is X cheapest" without doing any comparison itself.
 */
export function storePriceTable(prices, { limit = 40 } = {}) {
  const rows = Array.isArray(prices?.products) ? prices.products : [];
  if (!rows.length) return [];

  const byKey = new Map();
  rows.forEach((row) => {
    const key = row.key || String(row.name || '').toLowerCase();
    if (!key) return;
    if (!byKey.has(key)) byKey.set(key, { key, name: row.name, offers: [] });
    byKey.get(key).offers.push({
      store: row.chainLabel || row.chain,
      price: round2(toNumber(row.price)),
    });
  });

  return [...byKey.values()]
    .map((entry) => {
      const offers = entry.offers
        .slice()
        .sort((a, b) => a.price - b.price)
        .filter((offer, index, list) => list.findIndex((o) => o.store === offer.store) === index);
      const cheapest = offers[0];
      const dearest = offers[offers.length - 1];
      return {
        item: entry.name,
        cheapestStore: cheapest?.store || '',
        cheapestPrice: cheapest?.price ?? 0,
        dearestPrice: dearest?.price ?? 0,
        spread: round2((dearest?.price ?? 0) - (cheapest?.price ?? 0)),
        offers,
      };
    })
    .filter((entry) => entry.offers.length > 1)
    .sort((a, b) => b.spread - a.spread || a.item.localeCompare(b.item, 'bg'))
    .slice(0, limit);
}

/**
 * Match the items a user actually bought against the synced price table, so the
 * chat can say "you paid 8.49 for coffee, Kaufland has it at 6.49".
 */
export function receiptItemPrices(receipts = [], prices, { limit = 12 } = {}) {
  const table = storePriceTable(prices, { limit: 400 });
  if (!table.length) return [];

  const bought = new Map();
  receipts.slice(0, 8).forEach((receipt) => {
    (receipt.items || []).forEach((item) => {
      const name = String(item?.name || '').trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (!bought.has(key)) {
        bought.set(key, { item: name, paid: round2(toNumber(item.price)), store: receipt.merchant || '' });
      }
    });
  });

  const matches = [];
  bought.forEach((entry) => {
    const needle = entry.item.toLowerCase();
    const hit = table.find((row) => {
      const haystack = row.item.toLowerCase();
      return haystack.includes(needle) || needle.includes(haystack);
    });
    if (!hit) return;
    const saving = round2(entry.paid - hit.cheapestPrice);
    if (saving <= 0) return;
    matches.push({
      item: entry.item,
      paid: entry.paid,
      paidAt: entry.store,
      cheapestStore: hit.cheapestStore,
      cheapestPrice: hit.cheapestPrice,
      saving,
    });
  });

  return matches.sort((a, b) => b.saving - a.saving).slice(0, limit);
}

/** Compact store facts for the chat prompt: no arithmetic left for the model. */
export function storeFacts({ prices, priceAlerts = [], receipts = [] } = {}) {
  const table = storePriceTable(prices, { limit: 12 });
  const savings = receiptItemPrices(receipts, prices, { limit: 8 });
  const alerts = priceAlerts.slice(0, 12).map((alert) => ({
    item: alert.item,
    store: alert.store,
    price: round2(toNumber(alert.price)),
    previousPrice: round2(toNumber(alert.previousPrice, alert.price)),
  }));

  // Chain ids are internal; the model should only ever see display names.
  const stores = [
    ...new Set(
      (Array.isArray(prices?.products) ? prices.products : [])
        .map((row) => row.chainLabel || row.chain)
        .filter(Boolean),
    ),
  ];

  return {
    priceDate: prices?.date || null,
    stores,
    productCount: toNumber(prices?.productCount),
    cheapestByItem: table.map((row) => ({
      item: row.item,
      store: row.cheapestStore,
      price: row.cheapestPrice,
      dearest: row.dearestPrice,
      spread: row.spread,
    })),
    cheaperThanPaid: savings,
    potentialMonthlySaving: sum(savings.map((row) => row.saving)),
    alerts,
  };
}

/**
 * How much a user would save by cutting optional recurring costs by a given
 * percentage (used by the Alternatives screen slider).
 */
export function reductionScenario(subscriptions = [], cutPercent = 30) {
  const summary = recurringSummary(subscriptions);
  const cut = clamp(toNumber(cutPercent), 0, 100);
  const monthly = round2((summary.optionalMonthly * cut) / 100);
  return {
    cutPercent: cut,
    monthly,
    yearly: round2(monthly * 12),
    newMonthlyTotal: round2(summary.monthly - monthly),
  };
}

/** Goal progress for the savings ring on Home. */
export function savingsProgress(budget = {}, receipts = [], now = new Date()) {
  const snapshot = budgetSnapshot({ budget, receipts, now });
  const goal = toNumber(budget.savingsGoal);
  const saved = snapshot.projectedSavings;
  const rawPercent = percent(saved, goal);
  return {
    goal,
    saved,
    remaining: round2(Math.max(goal - saved, 0)),
    percent: rawPercent,
    // The ring can never overflow, so the bar uses a clamped value.
    barPercent: clamp(rawPercent, 0, 100),
    reached: goal > 0 ? saved >= goal : true,
    onTrack: goal > 0 ? saved >= goal : true,
  };
}

export function formatCurrency(value, currency = 'EUR', options = {}) {
  const amount = toNumber(value);
  try {
    return new Intl.NumberFormat('bg-BG', {
      style: 'currency',
      currency,
      maximumFractionDigits: options.decimals ?? 2,
      minimumFractionDigits: options.decimals ?? 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export function formatCompactCurrency(value, currency = 'EUR') {
  const amount = toNumber(value);
  const abs = Math.abs(amount);
  if (abs >= 1000) {
    return `${amount < 0 ? '-' : ''}${(abs / 1000).toFixed(1)}k ${currency}`;
  }
  return formatCurrency(amount, currency, { decimals: 0 });
}

export function formatDate(dateString) {
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('bg-BG', { day: '2-digit', month: 'short' });
}

export function formatDateLong(dateString) {
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('bg-BG', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Build the compact fact sheet the AI receives (already computed numbers). */
export function buildFinancialFacts({ budget, receipts, subscriptions, priceAlerts, now = new Date() }) {
  const snapshot = budgetSnapshot({ budget, receipts, now });
  const recurring = recurringSummary(subscriptions);
  const trend = spendTrend(receipts, now, snapshot.monthStartDay);

  return {
    currency: snapshot.currency,
    month: snapshot.monthLabel,
    monthlyBudget: snapshot.monthlyBudget,
    monthlyIncome: snapshot.monthlyIncome,
    spentSoFar: snapshot.spent,
    remaining: snapshot.remaining,
    percentUsed: snapshot.percentUsed,
    daysRemaining: snapshot.daysRemaining,
    safeDailySpend: snapshot.dailyAllowance,
    projectedMonthEndSpend: snapshot.projectedSpend,
    projectedOverage: snapshot.projectedOverage,
    projectedSavings: snapshot.projectedSavings,
    savingsGoal: snapshot.savingsGoal,
    status: snapshot.status,
    topCategories: snapshot.categories.slice(0, 4),
    overspentCategories: snapshot.overspentCategories.map((c) => ({
      category: c.category,
      over: round2(Math.abs(c.remaining)),
    })),
    lastMonthSpend: trend.previous,
    monthOverMonthChange: trend.delta,
    recurringMonthly: recurring.monthly,
    unusedSubscriptions: recurring.unusedCount,
    unusedSubscriptionCost: recurring.unusedMonthly,
    priceAlertCount: priceAlerts.length,
  };
}
