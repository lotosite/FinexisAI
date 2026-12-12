/**
 * Finexis AI design tokens.
 * Every screen imports from here so the whole app stays visually consistent.
 */

export const colors = {
  background: '#090D16',
  backgroundAlt: '#0B1220',
  surface: '#111827',
  surfaceAlt: '#0F1626',
  surfaceRaised: '#151F31',
  border: '#1E293B',
  borderSoft: '#162033',

  primary: '#10B981',
  primaryDark: '#059669',
  primarySoft: 'rgba(16, 185, 129, 0.14)',
  primaryBorder: 'rgba(16, 185, 129, 0.35)',

  text: '#F8FAFC',
  textMuted: '#94A3B8',
  textFaint: '#64748B',

  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.14)',
  info: '#60A5FA',
  infoSoft: 'rgba(96, 165, 250, 0.14)',
  purple: '#A78BFA',
  purpleSoft: 'rgba(167, 139, 250, 0.14)',

  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(9, 13, 22, 0.85)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 36,
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
};

/**
 * Concentric radii: an outer surface's radius is the inner radius plus the
 * padding plus the border width, so nested corners stay parallel.
 * `radius.lg` (18) = `radius.sm` (10) + `spacing.sm` (8) + 0 border.
 */
export const concentric = {
  cardInner: radius.sm,
  cardPadding: spacing.sm,
};

export const typography = {
  display: { fontSize: 32, fontWeight: '800', letterSpacing: -0.8 },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  section: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  body: { fontSize: 14, fontWeight: '500' },
  caption: { fontSize: 12, fontWeight: '500' },
  micro: { fontSize: 11, fontWeight: '600', letterSpacing: 0.4 },
};

export const shadows = {
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  /**
   * Dark-mode ring: depth shadows vanish on a near-black background, so the
   * edge is a single white ring at 8% instead of a palette border color.
   */
  ring: {
    shadowColor: '#FFFFFF',
    shadowOpacity: 0.08,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
};

export const categoryColors = {
  Groceries: '#34D399',
  Dining: '#FBBF24',
  Transport: '#60A5FA',
  Subscriptions: '#A78BFA',
  Utilities: '#22D3EE',
  Shopping: '#F472B6',
  Health: '#F87171',
  Other: '#94A3B8',
};

export const categoryIcons = {
  Groceries: 'ShoppingBasket',
  Dining: 'Utensils',
  Transport: 'Car',
  Subscriptions: 'Repeat2',
  Utilities: 'Zap',
  Shopping: 'ShoppingBag',
  Health: 'HeartPulse',
  Other: 'MoreHorizontal',
};

export const CATEGORIES = Object.keys(categoryColors);
