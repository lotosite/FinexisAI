import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, shadows, spacing, typography } from '../theme';

export function Card({ children, style, padded = true }) {
  return <View style={[styles.card, padded && styles.padded, style]}>{children}</View>;
}

export function SectionHeader({ title, action, subtitle, style }) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={styles.sectionText}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function Pill({ label, tone = 'neutral', icon: Icon, style }) {
  const toneStyle = TONES[tone] || TONES.neutral;
  return (
    <View style={[styles.pill, { backgroundColor: toneStyle.bg, borderColor: toneStyle.border }, style]}>
      {Icon ? <Icon size={12} color={toneStyle.fg} /> : null}
      <Text style={[styles.pillText, { color: toneStyle.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function Divider({ style }) {
  return <View style={[styles.divider, style]} />;
}

export function EmptyState({ icon: Icon, title, message, action }) {
  return (
    <View style={styles.empty}>
      {Icon ? (
        <View style={styles.emptyIcon}>
          <Icon size={26} color={colors.primary} />
        </View>
      ) : null}
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyMessage}>{message}</Text> : null}
      {action}
    </View>
  );
}

export function ProgressBar({ value = 0, tone = colors.primary, height = 8, track = colors.border }) {
  const clamped = Math.max(0, Math.min(Number(value) || 0, 100));
  return (
    <View style={[styles.track, { height, backgroundColor: track, borderRadius: height }]}>
      <View
        style={{
          width: `${clamped}%`,
          height,
          borderRadius: height,
          backgroundColor: tone,
        }}
      />
    </View>
  );
}

const TONES = {
  neutral: { bg: colors.surfaceRaised, border: colors.border, fg: colors.textMuted },
  success: { bg: colors.primarySoft, border: colors.primaryBorder, fg: colors.primary },
  warning: { bg: colors.warningSoft, border: 'rgba(251,191,36,0.35)', fg: colors.warning },
  danger: { bg: colors.dangerSoft, border: 'rgba(248,113,113,0.35)', fg: colors.danger },
  info: { bg: colors.infoSoft, border: 'rgba(96,165,250,0.35)', fg: colors.info },
  purple: { bg: colors.purpleSoft, border: 'rgba(167,139,250,0.35)', fg: colors.purple },
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    // A transparent border keeps the box size while the ring shadow draws the
    // edge, so depth comes from elevation and structure stays on dividers.
    borderWidth: 1,
    borderColor: 'transparent',
    ...shadows.ring,
  },
  padded: { padding: spacing.lg },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    marginTop: spacing.xl,
  },
  sectionText: { flex: 1, paddingRight: spacing.md },
  sectionTitle: { ...typography.section, color: colors.text },
  sectionSubtitle: { ...typography.caption, color: colors.textFaint, marginTop: 2 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  pillText: { ...typography.micro, textTransform: 'uppercase' },
  divider: { height: 1, backgroundColor: colors.borderSoft, marginVertical: spacing.md },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyTitle: { ...typography.section, color: colors.text, textAlign: 'center' },
  emptyMessage: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 18,
  },
  track: { width: '100%', overflow: 'hidden' },
});
