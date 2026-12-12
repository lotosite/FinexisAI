import React, { useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MapPin,
  Mic,
  ShieldCheck,
  Sparkles,
  Store,
  Wallet,
} from 'lucide-react-native';

import { GhostButton, PrimaryButton } from '../components/buttons';
import { Card, Divider, Pill, ProgressBar } from '../components/ui';
import { useAuth } from '../AuthContext';
import { useData } from '../DataContext';
import { t } from '../i18n';
import {
  BUDGET_PRESETS,
  CYCLE_DAYS,
  MUNICIPALITY_OPTIONS,
  OPTIMIZE_OPTIONS,
  STORE_OPTIONS,
  SWAP_OPTIONS,
  toggleValue,
} from '../profile';
import { formatCurrency, toNumber } from '../mathEngine';
import { colors, radius, spacing, typography } from '../theme';

const STEP_COUNT = 5;

export default function OnboardingScreen() {
  const { user, completeOnboarding } = useAuth();
  const { budget, updateBudget, updateProfile, updateSettings } = useData();

  const [step, setStep] = useState(0);
  const [monthlyBudget, setMonthlyBudget] = useState(String(budget?.monthlyBudget ?? 1250));
  const [monthStartDay, setMonthStartDay] = useState(budget?.monthStartDay ?? 1);
  const [stores, setStores] = useState([]);
  const [municipality, setMunicipality] = useState('');
  const [optimize, setOptimize] = useState([]);
  const [swapPreference, setSwapPreference] = useState('always');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [busy, setBusy] = useState(false);

  const currency = budget?.currency || 'EUR';
  const parsedBudget = useMemo(() => toNumber(monthlyBudget), [monthlyBudget]);
  const canContinue = step !== 0 || parsedBudget > 0;

  const finish = useCallback(
    async ({ skip = false } = {}) => {
      if (busy) return;
      setBusy(true);
      try {
        if (!skip) {
          await updateBudget({
            ...(budget || {}),
            monthlyBudget: parsedBudget,
            monthStartDay,
          });
          await updateProfile({
            stores,
            municipality,
            optimize,
            swapPreference,
            voiceEnabled,
            completedAt: new Date().toISOString(),
          });
          await updateSettings({ voiceEnabled });
        }
        await completeOnboarding();
      } finally {
        setBusy(false);
      }
    },
    [
      busy,
      budget,
      parsedBudget,
      monthStartDay,
      stores,
      municipality,
      optimize,
      swapPreference,
      voiceEnabled,
      updateBudget,
      updateProfile,
      updateSettings,
      completeOnboarding,
    ],
  );

  const next = useCallback(() => {
    if (step < STEP_COUNT - 1) setStep((current) => current + 1);
    else finish();
  }, [step, finish]);

  const back = useCallback(() => setStep((current) => Math.max(current - 1, 0)), []);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.flex}>
              <Text style={styles.eyebrow}>{t('onb.step', { n: step + 1, total: STEP_COUNT })}</Text>
              <Text style={styles.title}>
                {user?.name ? t('onb.hi', { name: user.name.split(' ')[0] }) : t('onb.welcome')}
              </Text>
            </View>
            <Pill label={t('onb.onDevice')} tone="success" icon={ShieldCheck} />
          </View>
          <ProgressBar value={((step + 1) / STEP_COUNT) * 100} height={6} />
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {step === 0 ? (
            <Card style={styles.card}>
              <StepTitle
                icon={Wallet}
                title={t('onb.budget.title')}
                subtitle={t('onb.budget.subtitle')}
              />

              <Text style={styles.label}>{t('onb.budget.label')}</Text>
              <View style={styles.amountRow}>
                <TextInput
                  value={monthlyBudget}
                  onChangeText={setMonthlyBudget}
                  keyboardType="decimal-pad"
                  style={styles.amountInput}
                  placeholder="1250"
                  placeholderTextColor={colors.textFaint}
                />
                <Text style={styles.amountCurrency}>{currency}</Text>
              </View>
              <View style={styles.chips}>
                {BUDGET_PRESETS.map((preset) => (
                  <Chip
                    key={preset}
                    label={formatCurrency(preset, currency, { decimals: 0 })}
                    active={parsedBudget === preset}
                    onPress={() => setMonthlyBudget(String(preset))}
                  />
                ))}
              </View>

              <Divider />

              <Text style={styles.label}>{t('onb.budget.cycle')}</Text>
              <Text style={styles.hint}>{t('onb.budget.cycleHint')}</Text>
              <View style={styles.chips}>
                {CYCLE_DAYS.map((day) => (
                  <Chip
                    key={day}
                    label={t('onb.budget.day', { n: day })}
                    active={monthStartDay === day}
                    onPress={() => setMonthStartDay(day)}
                  />
                ))}
              </View>
            </Card>
          ) : null}

          {step === 1 ? (
            <Card style={styles.card}>
              <StepTitle
                icon={Store}
                title={t('onb.stores.title')}
                subtitle={t('onb.stores.subtitle')}
              />

              <Text style={styles.label}>{t('onb.stores.label')}</Text>
              <View style={styles.chips}>
                {STORE_OPTIONS.map((store) => (
                  <Chip
                    key={store}
                    label={store}
                    active={stores.includes(store)}
                    onPress={() => setStores((current) => toggleValue(current, store))}
                  />
                ))}
              </View>

              <Divider />

              <Text style={styles.label}>{t('onb.stores.city')}</Text>
              <View style={styles.chips}>
                {MUNICIPALITY_OPTIONS.map((city) => (
                  <Chip
                    key={city}
                    label={city}
                    icon={MapPin}
                    active={municipality === city}
                    onPress={() => setMunicipality(city)}
                  />
                ))}
              </View>
            </Card>
          ) : null}

          {step === 2 ? (
            <Card style={styles.card}>
              <StepTitle
                icon={Sparkles}
                title={t('onb.habits.title')}
                subtitle={t('onb.habits.subtitle')}
              />
              <View style={styles.options}>
                {OPTIMIZE_OPTIONS.map((option) => (
                  <OptionRow
                    key={option.id}
                    label={option.label}
                    active={optimize.includes(option.id)}
                    onPress={() => setOptimize((current) => toggleValue(current, option.id))}
                  />
                ))}
              </View>
            </Card>
          ) : null}

          {step === 3 ? (
            <Card style={styles.card}>
              <StepTitle
                icon={Sparkles}
                title={t('onb.swaps.title')}
                subtitle={t('onb.swaps.subtitle')}
              />
              <View style={styles.options}>
                {SWAP_OPTIONS.map((option) => (
                  <OptionRow
                    key={option.id}
                    label={option.label}
                    active={swapPreference === option.id}
                    onPress={() => setSwapPreference(option.id)}
                  />
                ))}
              </View>
            </Card>
          ) : null}

          {step === 4 ? (
            <Card style={styles.card}>
              <StepTitle
                icon={Mic}
                title={t('onb.voice.title')}
                subtitle={t('onb.voice.subtitle')}
              />
              <View style={styles.options}>
                <OptionRow
                  label={t('onb.voice.yes')}
                  active={voiceEnabled}
                  onPress={() => setVoiceEnabled(true)}
                />
                <OptionRow
                  label={t('onb.voice.no')}
                  active={!voiceEnabled}
                  onPress={() => setVoiceEnabled(false)}
                />
              </View>

              <View style={styles.privacyBox}>
                <ShieldCheck size={16} color={colors.primary} />
                <Text style={styles.privacyText}>{t('onb.voice.privacy')}</Text>
              </View>
            </Card>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          {step > 0 ? <GhostButton label={t('onb.back')} icon={ArrowLeft} onPress={back} /> : <View />}
          <View style={styles.footerRight}>
            {step === STEP_COUNT - 1 ? (
              <GhostButton label={t('onb.skip')} onPress={() => finish({ skip: true })} />
            ) : null}
            <PrimaryButton
              label={step === STEP_COUNT - 1 ? t('onb.start') : t('onb.next')}
              icon={step === STEP_COUNT - 1 ? Check : ArrowRight}
              loading={busy}
              disabled={!canContinue}
              onPress={next}
              style={styles.nextButton}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function StepTitle({ icon: Icon, title, subtitle }) {
  return (
    <View style={styles.stepTitle}>
      <View style={styles.stepIcon}>
        <Icon size={18} color={colors.primary} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.stepTitleText}>{title}</Text>
        <Text style={styles.stepSubtitle}>{subtitle}</Text>
      </View>
    </View>
  );
}

function Chip({ label, active, onPress, icon: Icon }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      {Icon ? <Icon size={12} color={active ? colors.primary : colors.textMuted} /> : null}
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function OptionRow({ label, active, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.optionRow, active && styles.optionRowActive]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <View style={[styles.checkbox, active && styles.checkboxActive]}>
        {active ? <Check size={12} color="#04140E" /> : null}
      </View>
      <Text style={[styles.optionLabel, active && { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  eyebrow: { ...typography.micro, color: colors.primary, textTransform: 'uppercase' },
  title: { ...typography.title, color: colors.text, marginTop: 2 },

  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  card: { gap: spacing.md },
  stepTitle: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  stepIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTitleText: { ...typography.section, color: colors.text },
  stepSubtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2, lineHeight: 18 },

  label: { ...typography.caption, color: colors.text, fontWeight: '700' },
  hint: { ...typography.micro, color: colors.textFaint, letterSpacing: 0, textTransform: 'none' },

  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  amountInput: { flex: 1, ...typography.title, color: colors.text, paddingVertical: spacing.md },
  amountCurrency: { ...typography.caption, color: colors.textFaint, fontWeight: '700' },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  chipActive: { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
  chipText: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  chipTextActive: { color: colors.primary },

  options: { gap: spacing.sm },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  optionRowActive: { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionLabel: { flex: 1, ...typography.body, color: colors.textMuted },

  privacyBox: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  privacyText: { flex: 1, ...typography.caption, color: colors.textMuted, lineHeight: 18 },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  footerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  nextButton: { minWidth: 130 },
});
