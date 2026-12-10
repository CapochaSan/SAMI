/**
 * Tokens de diseño accesibles (+30 años - RN-05).
 * Garantizan alto contraste (WCAG AAA), tipografía >= 16px y áreas táctiles >= 52px.
 */
export const COLORS = {
  background: "#F8FAFC",
  card: "#FFFFFF",
  textPrimary: "#0F172A",
  textSecondary: "#334155",
  textMuted: "#475569",
  primary: "#1D4ED8",
  primaryDark: "#1E40AF",
  primarySoftBg: "#EFF6FF",
  success: "#15803D",
  successSoftBg: "#DCFCE7",
  warningText: "#92400E",
  warningSoftBg: "#FEF3C7",
  danger: "#B91C1C",
  dangerSoftBg: "#FEE2E2",
  border: "#94A3B8",
  borderSubtle: "#CBD5E1",
  white: "#FFFFFF"
} as const;

export const TYPOGRAPHY = {
  body: 16,
  label: 18,
  input: 18,
  cardTitle: 20,
  heading: 22,
  hero: 26
} as const;

export const SIZES = {
  minTouchHeight: 52,
  inputBorderWidth: 1.5,
  borderRadius: 12,
  cardPadding: 20,
  screenPadding: 20,
  gapSm: 10,
  gapMd: 16,
  gapLg: 24
} as const;
