import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowRight,
  Check,
  CircleDollarSign,
  Clock,
  Repeat2,
  Sparkles,
  TrendingDown,
  Volume2,
  VolumeX,
} from 'lucide-react-native';

import Screen from '../components/Screen';
import { Card, Divider, Pill, ProgressBar, SectionHeader } from '../components/ui';
import { GhostButton, IconButton, PrimaryButton, SegmentedControl } from '../components/buttons';
import { useData } from '../DataContext';
import { useVoice } from '../hooks/useVoice';
import { getCostReductionAdvice, isAIMode } from '../aiService';
import { optimizeLabel } from '../profile';
import { subscriptionCategoryLabel, t } from '../i18n';
import {
  formatCurrency,
  recurringSummary,
  reductionScenario,
  round2,
} from '../mathEngine';
import { colors, radius, spacing, typography } from '../theme';

const CUT_STEPS = [10, 20, 30, 40, 50];

export default function AlternativesScreen() {
  const { subscriptions, budget, receipts, profile, toggleSubscription } = useData();
  const [advice, setAdvice] = useState(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('mock');
  const [filter, setFilter] = useState('all');
  const [cutPercent, setCutPercent] = useState(30);
  const voice = useVoice();

  const summary = useMemo(() => recurringSummary(subscriptions), [subscriptions]);
  const scenario = useMemo(() => reductionScenario(subscriptions, cutPercent), [subscriptions, cutPercent]);
  const currency = budget?.currency || 'EUR';
  const money = useCallback((v, decimals = 2) => formatCurrency(v, currency, { decimals }), [currency]);

  const loadAdvice = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getCostReductionAdvice({ subscriptions, budget, receipts });
      setAdvice(result);
      setMode(result.mode);
    } finally {
      setLoading(false);
    }
  }, [subscriptions, budget, receipts]);

  useEffect(() => {
    if (!subscriptions.length) return undefined;
    const timer = setTimeout(() => loadAdvice(), 0);
    return () => clearTimeout(timer);
  }, [subscriptions.length, loadAdvice]);

  const visible = useMemo(() => {
    const list = subscriptions.slice();
    if (filter === 'unused') return list.filter((s) => Number(s.lastUsedDaysAgo) >= 30);
    if (filter === 'optional') return list.filter((s) => !s.essential);
    if (filter === 'essential') return list.filter((s) => s.essential);
    return list.sort((a, b) => b.monthlyCost - a.monthlyCost);
  }, [subscriptions, filter]);

  const potentialSaving = useMemo(
    () =>
      round2(
        subscriptions
          .filter((s) => !s.essential)
          .reduce((acc, s) => acc + Math.max(s.monthlyCost - Number(s.alternativeCost || s.monthlyCost), 0), 0),
      ),
    [subscriptions],
  );

  return (
    <Screen>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>{t('alt.eyebrow')}</Text>
          <Text style={styles.title}>{t('alt.title')}</Text>
        </View>
        <Pill label={t('alt.active', { n: summary.count })} tone="neutral" icon={Repeat2} />
      </View>

      {profile?.optimize?.length ? (
        <View style={styles.focusRow}>
          <Text style={styles.focusLabel}>{t('alt.focus')}</Text>
          {profile.optimize.slice(0, 3).map((id) => (
            <Pill key={id} label={optimizeLabel(id)} tone="purple" />
          ))}
        </View>
      ) : null}

      {/* Summary hero */}
      <Card style={styles.hero}>
        <View style={styles.heroTop}>
          <View>
            <Text style={styles.heroLabel}>{t('alt.recurringPerMonth')}</Text>
            <Text style={styles.heroAmount}>{money(summary.monthly)}</Text>
            <Text style={styles.heroSub}>{t('alt.perYear', { amount: money(summary.yearly, 0) })}</Text>
          </View>
          <View style={styles.heroBadge}>
            <TrendingDown size={16} color={colors.primary} />
            <Text style={styles.heroBadgeText}>{money(potentialSaving, 0)}</Text>
            <Text style={styles.heroBadgeLabel}>{t('alt.maxSavable')}</Text>
          </View>
        </View>

        <Divider />

        <View style={styles.heroStats}>
          <MiniStat label={t('alt.essential')} value={money(summary.essentialMonthly, 0)} />
          <View style={styles.statDivider} />
          <MiniStat label={t('alt.optional')} value={money(summary.optionalMonthly, 0)} tone={colors.warning} />
          <View style={styles.statDivider} />
          <MiniStat
            label={t('alt.unused30')}
            value={String(summary.unusedCount)}
            hint={money(summary.unusedMonthly, 0)}
            tone={colors.danger}
          />
        </View>
      </Card>

      {/* AI audit */}
      <Card style={styles.adviceCard}>
        <View style={styles.adviceHeader}>
          <View style={styles.adviceTitleRow}>
            <View style={styles.sparkle}>
              <Sparkles size={15} color={colors.primary} />
            </View>
            <Text style={styles.adviceTitle}>{t('alt.audit')}</Text>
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
            accessibilityLabel={t('alt.readAloud')}
            onPress={() => (voice.speaking ? voice.stopSpeaking() : voice.speak(advice?.headline || ''))}
          />
        </View>

        {loading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.loadingText}>{t('alt.auditing')}</Text>
          </View>
        ) : (
          <>
            <Text style={styles.adviceText}>{advice?.headline || t('alt.noRecurring')}</Text>
            {advice?.actions?.length ? (
              <View style={styles.actionList}>
                {advice.actions.map((action, index) => (
                  <View key={`${action.title}-${index}`} style={styles.actionRow}>
                    <View style={styles.actionDot}>
                      <Check size={11} color={colors.primary} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.actionTitle}>{action.title}</Text>
                      <Text style={styles.actionDetail}>{action.detail}</Text>
                    </View>
                    <Text style={styles.actionSaving}>+{money(action.saving, 0)}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <View style={styles.adviceFooter}>
              <GhostButton label={t('alt.rerun')} onPress={loadAdvice} />
              <Text style={styles.adviceTotal}>
                {t('alt.topActions', {
                  n: advice?.actions?.length || 0,
                  monthly: money(advice?.monthlySaving || 0, 0),
                  yearly: money((advice?.monthlySaving || 0) * 12, 0),
                })}
              </Text>
            </View>
          </>
        )}
      </Card>

      {/* Scenario slider */}
      <SectionHeader title={t('alt.whatIf')} subtitle={t('alt.whatIfSub')} />
      <Card style={styles.scenarioCard}>
        <View style={styles.scenarioTop}>
          <Text style={styles.scenarioLabel}>{t('alt.cutBy')}</Text>
          <Text style={styles.scenarioPercent}>{cutPercent}%</Text>
        </View>
        <View style={styles.steps}>
          {CUT_STEPS.map((step) => {
            const active = step === cutPercent;
            return (
              <Pressable
                key={step}
                onPress={() => setCutPercent(step)}
                style={[styles.step, active && styles.stepActive]}
              >
                <Text style={[styles.stepText, active && styles.stepTextActive]}>{step}%</Text>
              </Pressable>
            );
          })}
        </View>
        <ProgressBar value={cutPercent * 2} />
        <View style={styles.scenarioResults}>
          <View style={styles.scenarioResult}>
            <Text style={styles.scenarioResultLabel}>{t('alt.monthlySaving')}</Text>
            <Text style={styles.scenarioResultValue}>{money(scenario.monthly)}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.scenarioResult}>
            <Text style={styles.scenarioResultLabel}>{t('alt.yearlySaving')}</Text>
            <Text style={[styles.scenarioResultValue, { color: colors.primary }]}>{money(scenario.yearly, 0)}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.scenarioResult}>
            <Text style={styles.scenarioResultLabel}>{t('alt.newTotal')}</Text>
            <Text style={styles.scenarioResultValue}>{money(scenario.newMonthlyTotal, 0)}</Text>
          </View>
        </View>
      </Card>

      {/* Subscription list */}
      <SectionHeader title={t('alt.yourSubs')} subtitle={t('alt.tapShield')} />
      <SegmentedControl
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: t('alt.filterAll') },
          { value: 'unused', label: t('alt.filterUnused') },
          { value: 'optional', label: t('alt.filterOptional') },
          { value: 'essential', label: t('alt.filterEssential') },
        ]}
        style={{ marginBottom: spacing.md }}
      />

      {visible.length === 0 ? (
        <Card>
          <Text style={styles.muted}>{t('alt.nothingFilter')}</Text>
        </Card>
      ) : (
        <View style={styles.list}>
          {visible.map((sub) => {
            const saving = round2(Math.max(sub.monthlyCost - Number(sub.alternativeCost || sub.monthlyCost), 0));
            const unused = Number(sub.lastUsedDaysAgo) >= 30;
            return (
              <Card key={sub.id} style={styles.subCard}>
                <View style={styles.subTop}>
                  <View style={styles.flex}>
                    <View style={styles.subNameRow}>
                      <Text style={styles.subName}>{sub.name}</Text>
                      {sub.essential ? <Pill label={t('alt.essentialPill')} tone="info" /> : null}
                      {unused && !sub.essential ? <Pill label={t('alt.unusedPill')} tone="danger" /> : null}
                    </View>
                    <View style={styles.subMetaRow}>
                      <Clock size={11} color={colors.textFaint} />
                      <Text style={styles.subMeta}>
                        {sub.lastUsedDaysAgo === 0
                          ? t('alt.usedToday')
                          : t('alt.lastUsed', { n: sub.lastUsedDaysAgo })}{' '}
                        В· {subscriptionCategoryLabel(sub.category)}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.subCost}>{money(sub.monthlyCost)}</Text>
                </View>

                {sub.alternative ? (
                  <View style={styles.altBox}>
                    <ArrowRight size={13} color={colors.primary} />
                    <View style={styles.flex}>
                      <Text style={styles.altText}>{sub.alternative}</Text>
                      {saving > 0 ? (
                        <Text style={styles.altSaving}>
                          {t('alt.savesPerMonth', { monthly: money(saving), yearly: money(saving * 12, 0) })}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ) : null}

                <View style={styles.subFooter}>
                  <Text style={styles.subNote} numberOfLines={2}>
                    {sub.note}
                  </Text>
                  <GhostButton
                    label={sub.essential ? t('alt.essentialPill') : t('alt.markEssential')}
                    icon={CircleDollarSign}
                    active={sub.essential}
                    onPress={() => toggleSubscription(sub.id)}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}

      <Card style={styles.tipCard}>
        <Text style={styles.tipTitle}>Rule of thumb</Text>
        <Text style={styles.tipText}>
          Anything you have not opened in 30 days is a candidate for cancellation. Re-subscribe the month you
          actually need it вЂ” most services let you do that in two taps.
        </Text>
        <PrimaryButton
          label="Open cheaper swaps"
          icon={ArrowRight}
          tone="secondary"
          onPress={() => {}}
          style={{ marginTop: spacing.md }}
        />
      </Card>
    </Screen>
  );
}

function MiniStat({ label, value, hint, tone = colors.text }) {
  return (
    <View style={styles.miniStat}>
      <Text style={styles.miniLabel}>{label}</Text>
      <Text style={[styles.miniValue, { color: tone }]}>{value}</Text>
      {hint ? <Text style={styles.miniHint}>{hint}</Text> : null}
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
  focusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  focusLabel: { ...typography.micro, color: colors.textFaint, textTransform: 'uppercase' },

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
  actionList: { gap: spacing.md },
  actionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  actionDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  actionTitle: { ...typography.caption, color: colors.text, fontWeight: '700' },
  actionDetail: { ...typography.micro, color: colors.textFaint, marginTop: 2, lineHeight: 15, letterSpacing: 0, textTransform: 'none' },
  actionSaving: { ...typography.caption, color: colors.primary, fontWeight: '700' },
  adviceFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  adviceTotal: { ...typography.micro, color: colors.textMuted, letterSpacing: 0, textTransform: 'none' },

  scenarioCard: { gap: spacing.md },
  scenarioTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scenarioLabel: { ...typography.caption, color: colors.textMuted },
  scenarioPercent: { ...typography.section, color: colors.primary },
  steps: { flexDirection: 'row', gap: spacing.sm },
  step: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
  },
  stepActive: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
  stepText: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  stepTextActive: { color: colors.primary },
  scenarioResults: { flexDirection: 'row' },
  scenarioResult: { flex: 1, gap: 2 },
  scenarioResultLabel: { ...typography.micro, color: colors.textFaint, textTransform: 'uppercase' },
  scenarioResultValue: { ...typography.section, fontSize: 15, color: colors.text },

  list: { gap: spacing.md },
  subCard: { gap: spacing.md },
  subTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  subNameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  subName: { ...typography.body, color: colors.text, fontWeight: '700' },
  subMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  subMeta: { ...typography.micro, color: colors.textFaint, letterSpacing: 0, textTransform: 'none' },
  subCost: { ...typography.section, color: colors.text },
  altBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.md,
  },
  altText: { ...typography.caption, color: colors.textMuted, lineHeight: 18 },
  altSaving: { ...typography.micro, color: colors.primary, marginTop: 4, letterSpacing: 0, textTransform: 'none' },
  subFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  subNote: { ...typography.micro, color: colors.textFaint, flex: 1, lineHeight: 15, letterSpacing: 0, textTransform: 'none' },

  tipCard: { marginTop: spacing.xl, gap: spacing.sm },
  tipTitle: { ...typography.section, color: colors.text },
  tipText: { ...typography.caption, color: colors.textMuted, lineHeight: 19 },
  muted: { ...typography.caption, color: colors.textFaint },
});
