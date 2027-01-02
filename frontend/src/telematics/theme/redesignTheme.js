import { Platform } from 'react-native';

/**
 * Unified Design System tokens matching the Highway Sahayak Manager & Owner spec (R01-R29).
 * Preserves Hindi/Bengali font selection alongside DM Sans / Inter / DM Mono for Latin.
 */
export const R = {
  canvas: '#F3F3F6',
  card: '#FFFFFF',
  border: '#E2E6EF',
  borderStrong: '#D4D9E6',
  inputBorder: '#A6AFC5',

  ink: '#171C30',
  muted: '#555E74',
  subtle: '#8A93A8',

  blue: '#213EA7',
  blueDark: '#172D85',
  blueLive: '#2F58EE',
  blueTint: '#EAEEFF',
  blueSoft: '#DDE4FF',
  blueOnLight: '#C9D3FF',

  green: '#218653',
  greenInk: '#176040',
  greenTint: '#E7F4EA',
  greenBand: '#CDEBD7',
  greenStroke: '#BFE0CB',

  amber: '#B47A00',
  amberInk: '#725000',
  amberTint: '#FDF3E0',
  amberStroke: '#F3D9A6',

  red: '#C83240',
  redInk: '#A22532',
  redTint: '#FBE9EB',
  redStroke: '#EFC0C6',
  redHeroDot: '#FF8A94',

  neutralTint: '#ECEEF3',
  trackBg: '#ECEEF3',
  mapCanvas: '#E9ECE4',
  tabShadow: '#172758',
};

export const TONE_STYLES = {
  bad: { bg: R.redTint, fg: R.redInk, stroke: R.redStroke, dot: R.red },
  red: { bg: R.redTint, fg: R.redInk, stroke: R.redStroke, dot: R.red },
  urgent: { bg: R.redTint, fg: R.redInk, stroke: R.redStroke, dot: R.red },
  warn: { bg: R.amberTint, fg: R.amberInk, stroke: R.amberStroke, dot: R.amber },
  amber: { bg: R.amberTint, fg: R.amberInk, stroke: R.amberStroke, dot: R.amber },
  ok: { bg: R.greenTint, fg: R.greenInk, stroke: R.greenStroke, dot: R.green },
  green: { bg: R.greenTint, fg: R.greenInk, stroke: R.greenStroke, dot: R.green },
  blue: { bg: R.blueTint, fg: R.blue, stroke: R.blueSoft, dot: R.blue },
  neutral: { bg: R.neutralTint, fg: R.muted, stroke: R.border, dot: R.subtle },
};

export function cardShadow() {
  return Platform.select({
    ios: {
      shadowColor: '#0A1024',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 3,
    },
    android: { elevation: 1 },
    default: { boxShadow: '0 1px 3px rgba(10, 16, 36, 0.05)' },
  });
}

export function floatingShadow() {
  return Platform.select({
    ios: {
      shadowColor: R.tabShadow,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.14,
      shadowRadius: 16,
    },
    android: { elevation: 10 },
    default: { boxShadow: '0 6px 22px rgba(23, 39, 88, 0.14)' },
  });
}

export function formatInr(value, compact = false) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  if (compact) {
    const abs = Math.abs(n);
    if (abs >= 100000) return `${n < 0 ? '-' : ''}₹${(abs / 100000).toFixed(1).replace(/\.0$/, '')}L`;
    if (abs >= 1000) return `${n < 0 ? '-' : ''}₹${Math.round(abs / 1000)}k`;
  }
  return `${n < 0 ? '-' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;
}

export function formatShortDuration(minutes) {
  if (!Number.isFinite(minutes) || minutes < 0) return '—';
  const total = Math.round(minutes);
  if (total < 60) return `${total} m`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m > 0 ? `${h} h ${m} m` : `${h} h`;
}

export function getInitials(name, fallbackText = 'DR') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return fallbackText;
  return parts
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function firstName(name, fallbackText = 'Driver') {
  const clean = String(name || '').trim();
  if (!clean) return fallbackText;
  return clean.split(/\s+/)[0] || fallbackText;
}

export const TAB_BAR_CLEARANCE = 104;
export const FLOATING_TAB_ROW_HEIGHT = 64;
export const FLOATING_TAB_TOP_PADDING = 6;
export const floatingTabBarHeight = (bottomInset) =>
  FLOATING_TAB_ROW_HEIGHT + FLOATING_TAB_TOP_PADDING + 1 + Math.max(bottomInset, 8);
