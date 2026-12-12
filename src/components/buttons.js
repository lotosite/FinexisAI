import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '../theme';

export function PrimaryButton({
  label,
  onPress,
  icon: Icon,
  loading = false,
  disabled = false,
  tone = 'primary',
  style,
}) {
  const palette = TONES[tone] || TONES.primary;
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: palette.bg, borderColor: palette.border },
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : (
        <>
          {Icon ? <Icon size={17} color={palette.fg} /> : null}
          <Text style={[styles.label, { color: palette.fg }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function GhostButton({ label, onPress, icon: Icon, style, active = false }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.ghost, active && styles.ghostActive, pressed && styles.pressed, style]}
      accessibilityRole="button"
    >
      {Icon ? <Icon size={15} color={active ? colors.primary : colors.textMuted} /> : null}
      <Text style={[styles.ghostLabel, active && { color: colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ icon: Icon, onPress, tone = 'neutral', size = 18, style, accessibilityLabel }) {
  const palette = TONES[tone] || TONES.neutral;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.iconButton,
        { backgroundColor: palette.bg, borderColor: palette.border },
        pressed && styles.pressed,
        style,
      ]}
    >
      <Icon size={size} color={palette.fg} />
    </Pressable>
  );
}

export function SegmentedControl({ options, value, onChange, style }) {
  return (
    <View style={[styles.segmented, style]}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            style={[styles.segment, active && styles.segmentActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const TONES = {
  primary: { bg: colors.primary, border: colors.primary, fg: '#04140E' },
  secondary: { bg: colors.surfaceRaised, border: colors.border, fg: colors.text },
  danger: { bg: colors.dangerSoft, border: 'rgba(248,113,113,0.4)', fg: colors.danger },
  neutral: { bg: colors.surfaceRaised, border: colors.border, fg: colors.textMuted },
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: 14,
    // Optical alignment: the icon side gets 2px less padding than the text side.
    paddingStart: spacing.lg - 2,
    paddingEnd: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    minHeight: 48,
  },
  label: { ...typography.body, fontWeight: '700' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.45 },
  ghost: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  ghostActive: { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
  ghostLabel: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    // 14 = 10 (segment) + 3 (padding) + 1 (border): concentric corners.
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    gap: 3,
  },
  segment: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: { backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primaryBorder },
  segmentLabel: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  segmentLabelActive: { color: colors.primary },
});
