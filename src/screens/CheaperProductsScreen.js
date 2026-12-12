import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BadgePercent,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  RefreshCw,
  Sparkles,
  Store,
  Tag,
  Volume2,
  VolumeX,
} from 'lucide-react-native';

import Screen from '../components/Screen';
import { Card, Divider, Pill, ProgressBar, SectionHeader } from '../components/ui';
import { GhostButton, IconButton, SegmentedControl } from '../components/buttons';
import { useData } from '../DataContext';
import { useVoice } from '../hooks/useVoice';
import { getCheaperSwapAdvice, isAIMode } from '../aiService';
import { swapLabel } from '../profile';
import { t } from '../i18n';
import {
  cheapestStoreFor,
  formatCurrency,
  formatDateLong,
  priceChange,
  round2,
  swapSavings,
  swapsSummary,
} from '../mathEngine';
import { colors, radius, spacing, typography } from '../theme';

export default function CheaperProductsScreen() {
  const { swaps, priceAlerts, receipts, budget, profile, prices, priceStatus, refreshPrices, toggleSwap } =
    useData();
  const [advice, setAdvice] = useState(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('mock');
  const [tab, setTab] = useState('swaps');
  const [expanded, setExpanded] = useState(null);
  const voice = useVoice();

  const currency = budget?.currency || 'EUR';
  const money = useCallback((v, decimals = 2) => formatCurrency(v, currency, { decimals }), [currency]);

  const summary = useMemo(() => swapsSummary(swaps), [swaps]);
  const applied = useMemo(() => swaps.filter((s) => s.applied), [swaps]);
  const appliedSaving = useMemo(
    () => round2(applied.reduce((acc, s) => acc + swapSavings(s).monthly, 0)),
    [applied],
  );

  const loadAdvice = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getCheaperSwapAdvice({ receipts, priceAlerts, swaps, budget });
      setAdvice(result);
      setMode(result.mode);
    } finally {
      setLoading(false);
    }
  }, [receipts, priceAlerts, swaps, budget]);

  useEffect(() => {
    if (!swaps.length) return undefined;
    const timer = setTimeout(() => loadAdvice(), 0);
    return () => clearTimeout(timer);
  }, [swaps.length, loadAdvice]);

  const groupedAlerts = useMemo(() => {
    const preferred = profile?.stores || [];
    const source = preferred.length
      ? priceAlerts.filter((alert) => preferred.some((store) => alert.store.toLowerCase().includes(store.toLowerCase())))
      : priceAlerts;
    const rows = source.length ? source : priceAlerts;

    const map = new Map();
    rows.forEach((alert) => {
      if (!map.has(alert.item)) map.set(alert.item, []);
      map.get(alert.item).push(alert);
    });
    return [...map.entries()].map(([item, rows]) => ({
      item,
      rows: rows.slice().sort((a, b) => a.price - b.price),
      cheapest: rows.slice().sort((a, b) => a.price - b.price)[0],
      dearest: rows.slice().sort((a, b) => b.price - a.price)[0],
    }));
  }, [priceAlerts, profile]);

  return (
    <Screen>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>{t('swap.eyebrow')}</Text>
          <Text style={styles.title}>{t('swap.title')}</Text>
        </View>
        <Pill label={t('swap.matches', { n: summary.count })} tone="neutral" icon={Tag} />
      </View>

      {profile?.municipality || profile?.stores?.length ? (
        <View style={styles.contextRow}>
          <Store size={12} color={colors.textFaint} />
          <Text style={styles.contextText} numberOfLines={1}>
            {[profile?.municipality, profile?.stores?.slice(0, 3).join(', ')].filter(Boolean).join(' В· ')}
          </Text>
          <Pill label={swapLabel(profile?.swapPreference)} tone="purple" />
        </View>
      ) : null}

      <PriceSyncCard prices={prices} status={priceStatus} onRefresh={() => refreshPrices({ force: true })} />

      {/* Hero */}
      <Card style={styles.hero}>
        <View style={styles.heroTop}>
          <View>
            <Text style={styles.heroLabel}>{t('swap.potential')}</Text>
            <Text style={styles.heroAmount}>{money(summary.monthly)}</Text>
            <Text style={styles.heroSub}>{t('swap.perYear', { amount: money(summary.yearly, 0) })}</Text>
          </View>
          <View style={styles.heroBadge}>
            <BadgePercent size={16} color={colors.primary} />
            <Text style={styles.heroBadgeText}>{summary.count}</Text>
            <Text style={styles.heroBadgeLabel}>{t('swap.swaps')}</Text>
          </View>
        </View>

        <Divider />

        <View style={styles.heroStats}>
          <MiniStat
            label={t('swap.applied')}
            value={String(applied.length)}
            hint={money(appliedSaving, 0)}
            tone={colors.primary}
          />
          <View style={styles.statDivider} />
          <MiniStat
            label={t('swap.bestSwap')}
            value={summary.best ? money(summary.best.savings.monthly, 0) : 'вЂ”'}
            hint={summary.best?.item || 'вЂ”'}
          />
          <View style={styles.statDivider} />
          <MiniStat
            label={t('swap.tracked')}
            value={String(groupedAlerts.length)}
            hint={t('swap.prices', { n: priceAlerts.length })}
          />
        </View>
      </Card>

      {/* AI advice */}
      <Card style={styles.adviceCard}>
        <View style={styles.adviceHeader}>
          <View style={styles.adviceTitleRow}>
            <View style={styles.sparkle}>
              <Sparkles size={15} color={colors.primary} />
            </View>
            <Text style={styles.adviceTitle}>{t('swap.analysis')}</Text>
            <Pill
              label={
                mode === 'cloud'
                  ? t('home.cloud')
                  : mode === 'model'
                    ? t('home.onDevice')
                    : t('home.demo')
              }
              tone={isAIMode(mode) ? 'success' : 'neutral'}
            />
          </View>
          <IconButton
            icon={voice.speaking ? VolumeX : Volume2}
            tone={voice.speaking ? 'primary' : 'neutral'}
            accessibilityLabel={t('swap.readAloud')}
            onPress={() => (voice.speaking ? voice.stopSpeaking() : voice.speak(advice?.headline || ''))}
          />
        </View>

        {loading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.loadingText}>{t('swap.comparing')}</Text>
          </View>
        ) : (
          <>
            <Text style={styles.adviceText}>{advice?.headline || t('swap.scanToUnlock')}</Text>
            {advice?.swaps?.length ? (
              <View style={styles.adviceList}>
                {advice.swaps.map((swap, index) => (
                  <View key={`${swap.item}-${index}`} style={styles.adviceRow}>
                    <View style={styles.adviceDot}>
                      <Check size={11} color={colors.primary} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.adviceItem}>{swap.item}</Text>
                      <Text style={styles.adviceNote}>{swap.note}</Text>
                    </View>
                    <Text style={styles.adviceSaving}>+{money(swap.saving, 0)}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <View style={styles.adviceFooter}>
              <GhostButton label={t('swap.reanalyse')} onPress={loadAdvice} />
              <Text style={styles.adviceTotal}>
                {t('swap.topSwaps', {
                  n: advice?.swaps?.length || 0,
                  monthly: money(advice?.monthlySaving || 0, 0),
                  yearly: money((advice?.monthlySaving || 0) * 12, 0),
                })}
              </Text>
            </View>
          </>
        )}
      </Card>

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { value: 'swaps', label: t('swap.tabSwaps') },
          { value: 'prices', label: t('swap.tabPrices') },
        ]}
        style={{ marginTop: spacing.xl }}
      />

      {tab === 'swaps' ? (
        <>
          <SectionHeader title={t('swap.replacements')} subtitle={t('swap.tapCard')} />
          <View style={styles.list}>
            {summary.rows.map((swap) => {
              const isOpen = expanded === swap.id;
              const savings = swap.savings;
              const cheapest = cheapestStoreFor(swap.item, priceAlerts);
              return (
                <Card key={swap.id} padded={false} style={swap.applied ? styles.appliedCard : undefined}>
                  <Pressable
                    onPress={() => setExpanded(isOpen ? null : swap.id)}
                    style={({ pressed }) => [styles.swapRow, pressed && { backgroundColor: colors.surfaceAlt }]}
                  >
                    <View style={styles.swapIcon}>
                      <Coins size={16} color={colors.primary} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.swapItem} numberOfLines={1}>
                        {swap.item}
                      </Text>
                      <View style={styles.swapStores}>
                        <Text style={styles.swapStore}>{swap.currentStore}</Text>
                        <ArrowRight size={11} color={colors.textFaint} />
                        <Text style={[styles.swapStore, { color: colors.primary }]}>{swap.altStore}</Text>
                      </View>
                    </View>
                    <View style={styles.swapRight}>
                      <Text style={styles.swapSaving}>{money(savings.monthly, 0)}</Text>
                      <Text style={styles.swapPerMonth}>{t('swap.savedPerMonth')}</Text>
                    </View>
                    {isOpen ? (
                      <ChevronUp size={16} color={colors.textFaint} />
                    ) : (
                      <ChevronDown size={16} color={colors.textFaint} />
                    )}
                  </Pressable>

                  {isOpen ? (
                    <View style={styles.swapDetail}>
                      <View style={styles.compareRow}>
                        <View style={styles.compareCol}>
                          <Text style={styles.compareLabel}>{t('swap.now')}</Text>
                          <Text style={styles.compareStore}>{swap.currentStore}</Text>
                          <Text style={styles.comparePrice}>{money(swap.currentPrice)}</Text>
                        </View>
                        <ArrowRight size={16} color={colors.textFaint} />
                        <View style={styles.compareCol}>
                          <Text style={styles.compareLabel}>{t('swap.swapTo')}</Text>
                          <Text style={styles.compareStore}>{swap.altStore}</Text>
                          <Text style={[styles.comparePrice, { color: colors.primary }]}>{money(swap.altPrice)}</Text>
                        </View>
                      </View>

                      <Text style={styles.altProduct}>{swap.altProduct}</Text>
                      <Text style={styles.reason}>{swap.reason}</Text>

                      <View style={styles.mathBox}>
                        <MathRow label={t('swap.savingPerUnit')} value={money(savings.perUnit)} />
                        <MathRow label={t('swap.qtyPerMonth')} value={`Г— ${swap.quantity || 1}`} />
                        <MathRow label={t('swap.monthlySaving')} value={money(savings.monthly)} highlight />
                        <MathRow label={t('swap.yearlySaving')} value={money(savings.yearly, 0)} highlight />
                        <MathRow label={t('swap.cheaperBy')} value={`${Math.round(savings.percentSaved)}%`} />
                      </View>

                      {cheapest ? (
                        <View style={styles.cheapestRow}>
                          <Store size={13} color={colors.info} />
                          <Text style={styles.cheapestText}>
                            {t('swap.cheapestTracked', {
                              store: cheapest.store,
                              price: money(cheapest.price),
                            })}
                          </Text>
                        </View>
                      ) : null}

                      <GhostButton
                        label={swap.applied ? t('swap.appliedBtn') : t('swap.markApplied')}
                        icon={Check}
                        active={swap.applied}
                        onPress={() => toggleSwap(swap.id)}
                      />
                    </View>
                  ) : null}
                </Card>
              );
            })}
          </View>
        </>
      ) : (
        <>
          <SectionHeader title={t('swap.priceComparison')} subtitle={t('swap.cheapestFirst')} />
          <View style={styles.list}>
            {groupedAlerts.map((group) => {
              const spread = round2(group.dearest.price - group.cheapest.price);
              const spreadPercent = group.dearest.price > 0 ? (spread / group.dearest.price) * 100 : 0;
              return (
                <Card key={group.item} style={styles.priceCard}>
                  <View style={styles.priceHeader}>
                    <Text style={styles.priceItem}>{group.item}</Text>
                    {spread > 0 ? (
                      <Pill label={t('swap.spread', { amount: money(spread) })} tone="success" />
                    ) : (
                      <Pill label={t('swap.noSpread')} tone="neutral" />
                    )}
                  </View>

                  {group.rows.map((row) => {
                    const change = priceChange(row);
                    const isCheapest = row.store === group.cheapest.store;
                    return (
                      <View key={row.id} style={styles.priceRow}>
                        <View style={styles.priceStoreRow}>
                          {isCheapest ? (
                            <View style={styles.cheapestDot} />
                          ) : (
                            <View style={styles.neutralDot} />
                          )}
                          <Text style={[styles.priceStore, isCheapest && { color: colors.primary }]}>
                            {row.store}
                          </Text>
                        </View>
                        <View style={styles.priceRight}>
                          <Text style={styles.priceValue}>{money(row.price)}</Text>
                          {change.direction !== 'flat' ? (
                            <View style={styles.changeRow}>
                              {change.direction === 'up' ? (
                                <ArrowUpRight size={11} color={colors.danger} />
                              ) : (
                                <ArrowDownRight size={11} color={colors.primary} />
                              )}
                              <Text
                                style={[
                                  styles.changeText,
                                  { color: change.direction === 'up' ? colors.danger : colors.primary },
                                ]}
                              >
                                {Math.abs(Math.round(change.percent))}%
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}

                  {spread > 0 ? (
                    <View style={styles.spreadBar}>
                      <ProgressBar value={Math.min(spreadPercent, 100)} tone={colors.primary} height={6} />
                      <Text style={styles.spreadText}>
                        {t('swap.buyingAt', {
                          cheapest: group.cheapest.store,
                          dearest: group.dearest.store,
                          amount: money(spread),
                        })}
                      </Text>
                    </View>
                  ) : null}
                </Card>
              );
            })}
          </View>
        </>
      )}

      <Card style={styles.tipCard}>
        <Text style={styles.tipTitle}>{t('swap.howItWorks')}</Text>
        <Text style={styles.tipText}>{t('swap.howItWorksText')}</Text>
      </Card>
    </Screen>
  );
}

function PriceSyncCard({ prices, status, onRefresh }) {
  const syncing = status === 'syncing';
  const offline = status === 'offline' || status === 'failed';
  const tone = offline ? 'warning' : prices ? 'success' : 'neutral';

  const subtitle = syncing
    ? t('sync.syncing')
    : offline
      ? t('sync.offline')
      : prices
        ? t('sync.updated', { date: formatDateLong(prices.date) })
        : t('sync.never');

  return (
    <Card style={styles.syncCard}>
      <View style={styles.syncHeader}>
        <View style={styles.syncTitleRow}>
          <View style={styles.syncIcon}>
            <RefreshCw size={14} color={colors.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.syncTitle}>{t('sync.title')}</Text>
            <Text style={styles.syncSubtitle}>{subtitle}</Text>
          </View>
          <Pill label={tone === 'success' ? t('sync.upToDate') : t('sync.offline')} tone={tone} />
        </View>
      </View>

      {prices ? (
        <View style={styles.syncStats}>
          <Text style={styles.syncStat}>{t('sync.products', { n: prices.productCount })}</Text>
          <Text style={styles.syncDot}>В·</Text>
          <Text style={styles.syncStat}>{t('sync.stores', { n: prices.chains?.length || 0 })}</Text>
        </View>
      ) : null}

      <View style={styles.syncFooter}>
        <Text style={styles.syncSource}>{t('sync.source')}</Text>
        <GhostButton
          label={syncing ? t('sync.syncing') : t('sync.refresh')}
          icon={RefreshCw}
          onPress={syncing ? undefined : onRefresh}
        />
      </View>
    </Card>
  );
}

function MiniStat({ label, value, hint, tone = colors.text }) {
  return (
    <View style={styles.miniStat}>
      <Text style={styles.miniLabel}>{label}</Text>
      <Text style={[styles.miniValue, { color: tone }]}>{value}</Text>
      {hint ? (
        <Text style={styles.miniHint} numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

function MathRow({ label, value, highlight = false }) {
  return (
    <View style={styles.mathRow}>
      <Text style={styles.mathLabel}>{label}</Text>
      <Text style={[styles.mathValue, highlight && { color: colors.primary, fontWeight: '700' }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  eyebrow: { ...typography.micro, color: colors.primary, textTransform: 'uppercase' },
  title: { ...typography.title, color: colors.text, marginTop: 4 },
  contextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  contextText: { flex: 1, ...typography.micro, color: colors.textFaint, letterSpacing: 0, textTransform: 'none' },

  syncCard: { marginBottom: spacing.md, gap: spacing.sm },
  syncHeader: { gap: spacing.sm },
  syncTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  syncIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncTitle: { ...typography.caption, color: colors.text, fontWeight: '700' },
  syncSubtitle: { ...typography.micro, color: colors.textFaint, letterSpacing: 0, textTransform: 'none' },
  syncStats: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  syncStat: { ...typography.micro, color: colors.textMuted, letterSpacing: 0, textTransform: 'none' },
  syncDot: { ...typography.micro, color: colors.textFaint },
  syncFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  syncSource: { flex: 1, ...typography.micro, color: colors.textFaint, letterSpacing: 0, textTransform: 'none' },

  hero: { gap: spacing.md },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  heroLabel: { ...typography.caption, color: colors.textMuted },
  heroAmount: { ...typography.display, color: colors.text, marginTop: 2 },
  heroSub: { ...typography.micro, color: colors.textFaint, marginTop: 2, letterSpacing: 0, textTransform: 'none' },
  heroBadge: {
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  heroBadgeText: { ...typography.section, color: colors.primary },
  heroBadgeLabel: { ...typography.micro, color: colors.primary, textTransform: 'none', letterSpacing: 0 },
  heroStats: { flexDirection: 'row' },
  statDivider: { width: 1, backgroundColor: colors.borderSoft, marginHorizontal: spacing.md },
  miniStat: { flex: 1, gap: 2 },
  miniLabel: { ...typography.micro, color: colors.textFaint, textTransform: 'uppercase' },
  miniValue: { ...typography.section, fontSize: 15 },
  miniHint: { ...typography.micro, color: colors.textFaint, letterSpacing: 0, textTransform: 'none' },

  adviceCard: { marginTop: spacing.lg, gap: spacing.md, borderColor: colors.primaryBorder },
  adviceHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  adviceTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sparkle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adviceTitle: { ...typography.section, color: colors.text },
  adviceText: { ...typography.body, color: colors.textMuted, lineHeight: 21 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  loadingText: { ...typography.caption, color: colors.textFaint },
  adviceList: { gap: spacing.md },
  adviceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  adviceDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  adviceItem: { ...typography.caption, color: colors.text, fontWeight: '700' },
  adviceNote: { ...typography.micro, color: colors.textFaint, marginTop: 2, lineHeight: 15, letterSpacing: 0, textTransform: 'none' },
  adviceSaving: { ...typography.caption, color: colors.primary, fontWeight: '700' },
  adviceFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  adviceTotal: { ...typography.micro, color: colors.textMuted, letterSpacing: 0, textTransform: 'none' },

  list: { gap: spacing.md },
  appliedCard: { borderColor: colors.primaryBorder },
  swapRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  swapIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swapItem: { ...typography.body, color: colors.text, fontWeight: '600' },
  swapStores: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  swapStore: { ...typography.micro, color: colors.textFaint, letterSpacing: 0, textTransform: 'none' },
  swapRight: { alignItems: 'flex-end' },
  swapSaving: { ...typography.body, color: colors.primary, fontWeight: '700' },
  swapPerMonth: { ...typography.micro, color: colors.textFaint, letterSpacing: 0, textTransform: 'none' },

  swapDetail: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
    padding: spacing.lg,
    gap: spacing.md,
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  compareCol: { flex: 1, gap: 2 },
  compareLabel: { ...typography.micro, color: colors.textFaint, textTransform: 'uppercase' },
  compareStore: { ...typography.caption, color: colors.textMuted },
  comparePrice: { ...typography.section, color: colors.text },
  altProduct: { ...typography.caption, color: colors.text, fontWeight: '600' },
  reason: { ...typography.micro, color: colors.textFaint, lineHeight: 16, letterSpacing: 0, textTransform: 'none' },
  mathBox: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.md,
    gap: 6,
  },
  mathRow: { flexDirection: 'row', justifyContent: 'space-between' },
  mathLabel: { ...typography.micro, color: colors.textFaint, letterSpacing: 0, textTransform: 'none' },
  mathValue: { ...typography.micro, color: colors.text, letterSpacing: 0, textTransform: 'none' },
  cheapestRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cheapestText: { ...typography.micro, color: colors.info, letterSpacing: 0, textTransform: 'none' },

  priceCard: { gap: spacing.sm },
  priceHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  priceItem: { ...typography.body, color: colors.text, fontWeight: '700', flex: 1 },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
  },
  priceStoreRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cheapestDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  neutralDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.border },
  priceStore: { ...typography.caption, color: colors.textMuted },
  priceRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  priceValue: { ...typography.caption, color: colors.text, fontWeight: '600' },
  changeRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  changeText: { ...typography.micro, letterSpacing: 0, textTransform: 'none' },
  spreadBar: { gap: 6, marginTop: spacing.sm },
  spreadText: { ...typography.micro, color: colors.textFaint, lineHeight: 15, letterSpacing: 0, textTransform: 'none' },

  tipCard: { marginTop: spacing.xl, gap: spacing.sm },
  tipTitle: { ...typography.section, color: colors.text },
  tipText: { ...typography.caption, color: colors.textMuted, lineHeight: 19 },
});
