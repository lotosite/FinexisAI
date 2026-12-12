import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  ChevronRight,
  LogOut,
  Mic,
  Sparkles,
  TrendingDown,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react-native';

import Screen from '../components/Screen';
import { Card, Divider, Pill, ProgressBar, SectionHeader } from '../components/ui';
import { GhostButton, IconButton } from '../components/buttons';
import { useAuth } from '../AuthContext';
import { useData } from '../DataContext';
import { useVoice } from '../hooks/useVoice';
import { getFinancialAdvice, isAIMode, isCloudEnabled } from '../aiService';
import { categoryLabel, t } from '../i18n';
import {
  budgetSnapshot,
  dailySpendSeries,
  formatCurrency,
  formatDate,
  savingsProgress,
  spendTrend,
} from '../mathEngine';
import { categoryColors, colors, spacing, typography } from '../theme';

export default function HomeScreen({ navigation }) {
  const { budget, receipts, subscriptions, priceAlerts, settings, loading } = useData();
  const { user, signOut } = useAuth();
  const [advice, setAdvice] = useState(null);
  const [adviceLoading, setAdviceLoading] = useState(false);
  const [adviceMode, setAdviceMode] = useState('mock');
  const voice = useVoice();

  const snapshot = useMemo(
    () => budgetSnapshot({ budget: budget || {}, receipts }),
    [budget, receipts],
  );
  const trend = useMemo(
    () => spendTrend(receipts, new Date(), snapshot.monthStartDay),
    [receipts, snapshot.monthStartDay],
  );
  const series = useMemo(() => dailySpendSeries(receipts, 7), [receipts]);
  const goal = useMemo(() => savingsProgress(budget || {}, receipts), [budget, receipts]);
  const categories = useMemo(() => snapshot.categories.slice(0, 4), [snapshot]);
  const recent = useMemo(
    () => receipts.slice().sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5),
    [receipts],
  );

  const currency = snapshot.currency;
  const money = useCallback((v, decimals = 2) => formatCurrency(v, currency, { decimals }), [currency]);

  const loadAdvice = useCallback(async () => {
    setAdviceLoading(true);
    try {
      const result = await getFinancialAdvice({ budget, receipts, subscriptions, priceAlerts });
      setAdvice(result.text);
      setAdviceMode(result.mode);
    } finally {
      setAdviceLoading(false);
    }
  }, [budget, receipts, subscriptions, priceAlerts]);

  useEffect(() => {
    if (loading || !budget) return undefined;
    const timer = setTimeout(() => loadAdvice(), 0);
    return () => clearTimeout(timer);
  }, [loading, budget, loadAdvice]);

  const statusTone =
    snapshot.status === 'over' ? 'danger' : snapshot.status === 'tight' ? 'warning' : 'success';
  const statusLabel = t(`status.${snapshot.status}`);

  const maxBar = Math.max(...series.map((s) => s.total), 1);

  const confirmSignOut = useCallback(() => {
    Alert.alert(t('home.signOutTitle'), t('home.signOutBody'), [
      { text: t('home.cancel'), style: 'cancel' },
      { text: t('home.signOut'), style: 'destructive', onPress: () => signOut() },
    ]);
  }, [signOut]);

  const initials = useMemo(() => {
    const source = user?.name || user?.email || 'FX';
    return source
      .split(/[\s@.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }, [user]);

  if (loading) {
    return (
      <Screen scroll={false} contentStyle={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>{snapshot.monthLabel}</Text>
          <Text style={styles.greeting}>
            {user?.name ? t('home.greeting', { name: user.name.split(' ')[0] }) : t('home.greetingFallback')}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <IconButton
            icon={Bell}
            accessibilityLabel={t('home.recentReceipts')}
            onPress={() => navigation.navigate('Cheaper')}
          />
          <Pressable
            onPress={confirmSignOut}
            accessibilityRole="button"
            accessibilityLabel={t('home.account')}
            style={styles.avatar}
          >
            <Text style={styles.avatarText}>{initials || 'FX'}</Text>
          </Pressable>
        </View>
      </View>

      {/* Budget hero */}
      <Card style={styles.hero}>
        <View style={styles.heroTop}>
          <View>
            <Text style={styles.heroLabel}>{t('home.leftToSpend')}</Text>
            <Text style={[styles.heroAmount, snapshot.remaining < 0 && { color: colors.danger }]}>
              {money(snapshot.remaining)}
            </Text>
          </View>
          <Pill label={statusLabel} tone={statusTone} />
        </View>

        <ProgressBar
          value={snapshot.percentUsed}
          tone={snapshot.status === 'over' ? colors.danger : snapshot.status === 'tight' ? colors.warning : colors.primary}
          height={10}
        />

        <View style={styles.heroMeta}>
          <Text style={styles.heroMetaText}>
            {t('home.spentOf', { spent: money(snapshot.spent, 0), budget: money(snapshot.monthlyBudget, 0) })}
          </Text>
          <Text style={styles.heroMetaText}>{Math.round(snapshot.percentUsed)}%</Text>
        </View>

        <Divider />

        <View style={styles.statRow}>
          <Stat
            label={t('home.safePerDay')}
            value={money(snapshot.dailyAllowance, 0)}
            hint={t('home.daysLeft', { n: snapshot.daysRemaining })}
          />
          <View style={styles.statDivider} />
          <Stat
            label={t('home.projected')}
            value={money(snapshot.projectedSpend, 0)}
            hint={
              snapshot.projectedOverage > 0
                ? t('home.over', { amount: money(snapshot.projectedOverage, 0) })
                : t('home.withinBudget')
            }
            tone={snapshot.projectedOverage > 0 ? colors.warning : colors.primary}
          />
          <View style={styles.statDivider} />
          <Stat
            label={t('home.vsLastMonth')}
            value={`${trend.deltaPercent > 0 ? '+' : ''}${Math.round(trend.deltaPercent)}%`}
            hint={money(trend.previous, 0)}
            tone={trend.direction === 'up' ? colors.danger : colors.primary}
            icon={trend.direction === 'up' ? ArrowUpRight : ArrowDownRight}
          />
        </View>
      </Card>

      {/* AI insight */}
      <Card style={styles.insight}>
        <View style={styles.insightHeader}>
          <View style={styles.insightTitleRow}>
            <View style={styles.sparkle}>
              <Sparkles size={15} color={colors.primary} />
            </View>
            <Text style={styles.insightTitle}>{t('home.insight')}</Text>
            <Pill
              label={
                adviceMode === 'cloud'
                  ? t('home.cloud')
                  : adviceMode === 'model'
                    ? t('home.onDevice')
                    : t('home.demo')
              }
              tone={isAIMode(adviceMode) ? 'success' : 'neutral'}
            />
          </View>
          <View style={styles.insightActions}>
            <IconButton
              icon={voice.speaking ? VolumeX : Volume2}
              tone={voice.speaking ? 'primary' : 'neutral'}
              accessibilityLabel={t('home.readAloud')}
              onPress={() => (voice.speaking ? voice.stopSpeaking() : voice.speak(advice || ''))}
            />
            <IconButton
              icon={Mic}
              tone={voice.listening ? 'primary' : 'neutral'}
              accessibilityLabel={t('home.askByVoice')}
              onPress={() => navigation.navigate('AI')}
            />
          </View>
        </View>

        {adviceLoading ? (
          <View style={styles.adviceLoading}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.adviceLoadingText}>{t('home.readingMonth')}</Text>
          </View>
        ) : (
          <Text style={styles.adviceText}>{advice || t('home.addReceipt')}</Text>
        )}

        <View style={styles.insightFooter}>
          <GhostButton label={t('home.refresh')} onPress={loadAdvice} />
          <GhostButton
            label={t('home.openCopilot')}
            icon={ChevronRight}
            onPress={() => navigation.navigate('AI')}
          />
        </View>
      </Card>

      {/* 7 day chart */}
      <SectionHeader
        title={t('home.last7')}
        subtitle={t('home.spent', { amount: money(series.reduce((a, b) => a + b.total, 0), 0) })}
      />
      <Card>
        <View style={styles.chart}>
          {series.map((day) => {
            const height = Math.max((day.total / maxBar) * 88, day.total > 0 ? 6 : 3);
            const isToday = day === series[series.length - 1];
            return (
              <View key={day.date.toISOString()} style={styles.chartCol}>
                <Text style={styles.chartValue}>{day.total > 0 ? Math.round(day.total) : ''}</Text>
                <View
                  style={[
                    styles.chartBar,
                    {
                      height,
                      backgroundColor: isToday ? colors.primary : colors.primarySoft,
                      borderColor: isToday ? colors.primary : colors.primaryBorder,
                    },
                  ]}
                />
                <Text style={[styles.chartLabel, isToday && { color: colors.primary }]}>{day.label}</Text>
              </View>
            );
          })}
        </View>
      </Card>

      {/* Categories */}
      <SectionHeader
        title={t('home.whereItGoes')}
        subtitle={snapshot.topCategory ? t('home.leads', { category: categoryLabel(snapshot.topCategory.category) }) : undefined}
        action={
          <GhostButton label={t('home.scan')} onPress={() => navigation.navigate('Scanner')} />
        }
      />
      <Card>
        {categories.length === 0 ? (
          <Text style={styles.muted}>{t('home.noSpending')}</Text>
        ) : (
          categories.map((cat, index) => {
            const share = snapshot.spent > 0 ? (cat.total / snapshot.spent) * 100 : 0;
            return (
              <View key={cat.category} style={[styles.catRow, index > 0 && styles.catRowSpaced]}>
                <View style={styles.catTop}>
                  <View style={styles.catNameRow}>
                    <View
                      style={[styles.dot, { backgroundColor: categoryColors[cat.category] || colors.textMuted }]}
                    />
                    <Text style={styles.catName}>{categoryLabel(cat.category)}</Text>
                  </View>
                  <Text style={styles.catAmount}>{money(cat.total)}</Text>
                </View>
                <ProgressBar
                  value={share}
                  height={6}
                  tone={categoryColors[cat.category] || colors.primary}
                />
              </View>
            );
          })
        )}
      </Card>

      {/* Savings goal */}
      <SectionHeader
        title={t('home.savingsGoal')}
        subtitle={
          goal.reached
            ? t('home.goalVs', { saved: money(goal.saved, 0), goal: money(goal.goal, 0) })
            : t('home.goalPercent', { percent: Math.round(goal.percent), goal: money(goal.goal, 0) })
        }
      />
      <Card style={styles.goalCard}>
        <View style={styles.goalRow}>
          <View style={styles.goalIcon}>
            <Wallet size={18} color={colors.primary} />
          </View>
          <View style={styles.goalText}>
            <Text style={styles.goalTitle}>
              {goal.reached ? t('home.goalCovered') : t('home.toGo', { amount: money(goal.remaining, 0) })}
            </Text>
            <Text style={styles.goalSub}>
              {t('home.projectedSavings', {
                amount: money(goal.saved, 0),
                rate: Math.round(snapshot.savingsRate),
              })}
            </Text>
          </View>
          <TrendingDown size={18} color={goal.reached ? colors.primary : colors.warning} />
        </View>
        <ProgressBar value={goal.barPercent} tone={goal.reached ? colors.primary : colors.warning} />
      </Card>

      {/* Recent receipts */}
      <SectionHeader
        title={t('home.recentReceipts')}
        action={<GhostButton label={t('home.seeAll')} onPress={() => navigation.navigate('Scanner')} />}
      />
      <Card padded={false}>
        {recent.length === 0 ? (
          <Text style={[styles.muted, styles.paddedText]}>{t('home.nothingScanned')}</Text>
        ) : (
          recent.map((receipt, index) => (
            <Pressable
              key={receipt.id}
              onPress={() => navigation.navigate('Scanner', { focusReceiptId: receipt.id })}
              style={({ pressed }) => [
                styles.receiptRow,
                index > 0 && styles.receiptBorder,
                pressed && { backgroundColor: colors.surfaceAlt },
              ]}
            >
              <View
                style={[
                  styles.receiptIcon,
                  { backgroundColor: `${categoryColors[receipt.category] || colors.primary}22` },
                ]}
              >
                <Text style={styles.receiptInitial}>{receipt.merchant?.[0]?.toUpperCase() || '?'}</Text>
              </View>
              <View style={styles.receiptText}>
                <Text style={styles.receiptMerchant} numberOfLines={1}>
                  {receipt.merchant}
                </Text>
                <Text style={styles.receiptMeta}>
                  {formatDate(receipt.date)} В· {categoryLabel(receipt.category)} В· {receipt.items?.length || 0}
                </Text>
              </View>
              <Text style={styles.receiptAmount}>{money(receipt.total)}</Text>
            </Pressable>
          ))
        )}
      </Card>

      <View style={styles.footerRow}>
        <Text style={styles.footerNote}>
          {isCloudEnabled()
            ? t('home.cloudReady')
            : settings?.modelDownloaded
              ? t('home.modelReady')
              : t('home.demoMode')}
        </Text>
        <GhostButton label={t('home.signOut')} icon={LogOut} onPress={confirmSignOut} />
      </View>
    </Screen>
  );
}

function Stat({ label, value, hint, tone = colors.text, icon: Icon }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <View style={styles.statValueRow}>
        {Icon ? <Icon size={13} color={tone} /> : null}
        <Text style={[styles.statValue, { color: tone }]}>{value}</Text>
      </View>
      <Text style={styles.statHint} numberOfLines={1}>
        {hint}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  eyebrow: { ...typography.micro, color: colors.primary, textTransform: 'uppercase' },
  greeting: { ...typography.title, color: colors.text, marginTop: 4 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...typography.caption, color: colors.primary, fontWeight: '800' },

  hero: { gap: spacing.md },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  heroLabel: { ...typography.caption, color: colors.textMuted },
  heroAmount: { ...typography.display, color: colors.text, marginTop: 2 },
  heroMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  heroMetaText: { ...typography.caption, color: colors.textFaint },
  statRow: { flexDirection: 'row', alignItems: 'stretch' },
  stat: { flex: 1, gap: 3 },
  statDivider: { width: 1, backgroundColor: colors.borderSoft, marginHorizontal: spacing.md },
  statLabel: { ...typography.micro, color: colors.textFaint, textTransform: 'uppercase' },
  statValueRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  statValue: { ...typography.section, fontSize: 15 },
  statHint: { ...typography.micro, color: colors.textFaint, textTransform: 'none', letterSpacing: 0 },

  insight: { marginTop: spacing.lg, gap: spacing.md, borderColor: colors.primaryBorder },
  insightHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  insightTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  sparkle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insightTitle: { ...typography.section, color: colors.text },
  insightActions: { flexDirection: 'row', gap: spacing.sm },
  adviceText: { ...typography.body, color: colors.textMuted, lineHeight: 21 },
  adviceLoading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  adviceLoadingText: { ...typography.caption, color: colors.textFaint },
  insightFooter: { flexDirection: 'row', justifyContent: 'space-between' },

  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 130 },
  chartCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  chartValue: { ...typography.micro, color: colors.textFaint, letterSpacing: 0 },
  chartBar: { width: 22, borderRadius: 6, borderWidth: 1 },
  chartLabel: { ...typography.micro, color: colors.textFaint, letterSpacing: 0 },

  catRow: {},
  catRowSpaced: { marginTop: spacing.lg },
  catTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  catNameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  catName: { ...typography.caption, color: colors.text, fontWeight: '600' },
  catAmount: { ...typography.caption, color: colors.textMuted },

  goalCard: { gap: spacing.md },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  goalIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalText: { flex: 1 },
  goalTitle: { ...typography.body, color: colors.text, fontWeight: '700' },
  goalSub: { ...typography.micro, color: colors.textFaint, marginTop: 2, letterSpacing: 0, textTransform: 'none' },

  receiptRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  receiptBorder: { borderTopWidth: 1, borderTopColor: colors.borderSoft },
  receiptIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  receiptInitial: { ...typography.section, color: colors.text },
  receiptText: { flex: 1 },
  receiptMerchant: { ...typography.body, color: colors.text, fontWeight: '600' },
  receiptMeta: { ...typography.micro, color: colors.textFaint, marginTop: 2, letterSpacing: 0, textTransform: 'none' },
  receiptAmount: { ...typography.body, color: colors.text, fontWeight: '700' },

  muted: { ...typography.caption, color: colors.textFaint },
  paddedText: { padding: spacing.lg },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  footerNote: {
    ...typography.micro,
    color: colors.textFaint,
    flex: 1,
    letterSpacing: 0,
    textTransform: 'none',
  },
});
