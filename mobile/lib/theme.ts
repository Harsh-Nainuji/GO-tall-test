/**
 * GoTall Design System — Apple-Inspired Visual Tokens & Typography
 * All colors, radiuses, shadows, and text metrics must be imported from here.
 */

export const colors = {
  // Brand & Action
  blue600: '#2563EB', // primary Electric Blue CTA, active tabs, rings
  blue500: '#3B82F6', // active state highlight
  blue400: '#60A5FA', // secondary blue for gradient terminations
  blue100: '#DBEAFE', // soft blue badges
  blue50: '#EFF6FF',  // selected pill background

  // Metric Status & Rings
  green600: '#16A34A', // stretches ring, done checks, plate active
  green500: '#10B981', // growth emerald
  purple600: '#9333EA', // sleep ring, bedtime metrics
  purple500: '#8B5CF6', // somatotropin violet
  orange500: '#F97316', // nutrition ring, macro counts
  amber600: '#D97706',  // streak chip, warnings
  amber500: '#F59E0B',  // nutrition amber
  rose600: '#E11D48',   // error, delete, critical limits

  // Slate Neutral Typography
  slate900: '#0F172A', // primary text (high contrast)
  slate700: '#334155', // headings
  slate600: '#475569', // secondary text
  slate400: '#94A3B8', // muted text, units
  slate200: '#E2E8F0', // 1px clean hairline border / dividers
  slate100: '#F1F5F9', // light pill backgrounds
  slate50: '#F8FAFC',  // soft card / canvas

  // Surfaces & Cards (Apple-inspired minimalism)
  cardBackground: '#FFFFFF',
  cardBorder: '#E2E8F0',
  cardShadow: '#0F172A',
  glassBackground: 'rgba(255, 255, 255, 0.95)',
  glassBorder: 'rgba(226, 232, 240, 0.85)',
  glassShadow: '#0F172A',

  // Ambient Lighting
  ambientGlowStart: 'transparent',
  ambientGlowMid: 'rgba(239, 246, 255, 0.25)',
  ambientGlowEnd: 'rgba(191, 219, 254, 0.45)',

  // Canvas Gradients
  canvasGradient: ['#FFFFFF', '#F8FAFC', '#F0F7FF'] as const,
  glowButtonGradient: ['#38BDF8', '#2563EB'] as const,
  primaryRingGradient: ['#38BDF8', '#2563EB'] as const,
} as const;

export const gradients = {
  canvas: ['#FFFFFF', '#F8FAFC', '#F0F7FF'] as const,
  ambientBottom: ['transparent', 'rgba(239, 246, 255, 0.25)', 'rgba(191, 219, 254, 0.45)'] as const,
  glowButton: ['#38BDF8', '#2563EB'] as const,
  ringBlue: ['#60A5FA', '#2563EB'] as const,
  ringSleep: ['#38BDF8', '#8B5CF6'] as const,
  ringNutrition: ['#FBBF24', '#F97316'] as const,
  ringStretches: ['#34D399', '#10B981'] as const,
} as const;

export const radii = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 9999,
} as const;

export const shadows = {
  subtle: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  card: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  button: {
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
} as const;

export const typography = {
  displayMetric: {
    fontSize: 38,
    fontWeight: '700' as const,
    fontVariant: ['tabular-nums' as const],
    color: colors.slate900,
    letterSpacing: -1.0,
  },
  headlineNumber: {
    fontSize: 32,
    fontWeight: '700' as const,
    fontVariant: ['tabular-nums' as const],
    color: colors.slate900,
    letterSpacing: -0.5,
  },
  screenHeadline: {
    fontSize: 26,
    fontWeight: '700' as const,
    color: colors.slate900,
    letterSpacing: -0.5,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '600' as const,
    color: colors.slate900,
    letterSpacing: -0.2,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: colors.slate900,
  },
  body: {
    fontSize: 13,
    fontWeight: '400' as const,
    color: colors.slate600,
    lineHeight: 18,
  },
  bodyMedium: {
    fontSize: 13,
    fontWeight: '500' as const,
    color: colors.slate600,
    lineHeight: 18,
  },
  labelStrong: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: colors.slate900,
  },
  caption: {
    fontSize: 11,
    fontWeight: '500' as const,
    color: colors.slate400,
    letterSpacing: 0.3,
  },
  microTag: {
    fontSize: 10,
    fontWeight: '600' as const,
    color: colors.slate600,
    letterSpacing: 0.5,
    textTransform: 'uppercase' as const,
  },
} as const;

// ============================================================================
// Tallgrame Redesign — Sky Clinical Light Design System (Phase 1)
// Coexists alongside legacy tokens so existing screens remain untouched until
// their individual redesign phase.
// ============================================================================

export const skyColors = {
  bgApp: '#F3F8FF',
  surfaceWhite: '#FFFFFF',
  surfaceTint: '#EBF4FE',
  trackBlue: '#E2EEFC',
  primaryBlue: '#158DF2',
  primaryBlueLight: '#2B9BF7',
  primaryBlueDark: '#0E7AE0',
  textNavy: '#041E3A',
  textSecondary: '#5A7189',
  textTertiary: '#8A9EB3',
  borderSubtle: 'rgba(4, 30, 58, 0.06)',
  borderInput: '#DCE7F5',
  borderStrong: '#CBD9EA',
  dangerRed: '#E11D48',
  dangerSoft: '#FFE4E9',
  amber: '#F59E0B',
  amberSoft: '#FEF3C7',
  successGreen: '#10B981',
  successSoft: '#D1FAE5',
} as const;

export const skyGradients = {
  primaryCta: ['#2B9BF7', '#158DF2'] as const,
  heroGlow: ['rgba(21, 141, 242, 0.14)', 'rgba(243, 248, 255, 0)'] as const,
} as const;

export const skyRadii = {
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  sheet: 34,
  pill: 9999,
} as const;

export const skyShadows = {
  sm: {
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  card: {
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 24,
    elevation: 4,
  },
  cta: {
    shadowColor: '#158DF2',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.26,
    shadowRadius: 20,
    elevation: 6,
  },
  nav: {
    shadowColor: '#041E3A',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.12,
    shadowRadius: 32,
    elevation: 10,
  },
} as const;

export const skyFonts = {
  regular: 'Outfit_400Regular',
  medium: 'Outfit_500Medium',
  semiBold: 'Outfit_600SemiBold',
  bold: 'Outfit_700Bold',
  extraBold: 'Outfit_800ExtraBold',
} as const;

export const skyTypography = {
  heroTimer: {
    fontFamily: skyFonts.extraBold,
    fontSize: 56,
    lineHeight: 62,
    letterSpacing: -1.2,
    color: skyColors.textNavy,
    fontVariant: ['tabular-nums' as const],
  },
  heroMetric: {
    fontFamily: skyFonts.extraBold,
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -0.8,
    color: skyColors.textNavy,
    fontVariant: ['tabular-nums' as const],
  },
  pageTitle: {
    fontFamily: skyFonts.bold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.5,
    color: skyColors.textNavy,
  },
  sectionTitle: {
    fontFamily: skyFonts.bold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
    color: skyColors.textNavy,
  },
  cardTitle: {
    fontFamily: skyFonts.semiBold,
    fontSize: 16,
    lineHeight: 22,
    color: skyColors.textNavy,
  },
  body: {
    fontFamily: skyFonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: skyColors.textSecondary,
  },
  bodyMedium: {
    fontFamily: skyFonts.medium,
    fontSize: 14,
    lineHeight: 20,
    color: skyColors.textNavy,
  },
  caption: {
    fontFamily: skyFonts.medium,
    fontSize: 12,
    lineHeight: 16,
    color: skyColors.textTertiary,
  },
} as const;

export const skyTheme = {
  colors: skyColors,
  gradients: skyGradients,
  radii: skyRadii,
  shadows: skyShadows,
  fonts: skyFonts,
  typography: skyTypography,
} as const;
