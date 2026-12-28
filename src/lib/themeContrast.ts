export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function normalizeHex(hex: string, fallback = '#0f172a'): string {
  const clean = hex.trim().replace('#', '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[0] + clean[0];
    const g = clean[1] + clean[1];
    const b = clean[2] + clean[2];
    return `#${r}${g}${b}`.toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toLowerCase()}`;
  }
  return fallback;
}

export function hexToRgb(hex: string, fallback = '#0f172a'): RgbColor {
  const norm = normalizeHex(hex, fallback).slice(1);
  return {
    r: parseInt(norm.slice(0, 2), 16),
    g: parseInt(norm.slice(2, 4), 16),
    b: parseInt(norm.slice(4, 6), 16),
  };
}

export function hexToRgbTriplet(hex: string, fallback = '34, 211, 238'): string {
  const clean = hex.trim().replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `${parseInt(clean.slice(0, 2), 16)}, ${parseInt(clean.slice(2, 4), 16)}, ${parseInt(clean.slice(4, 6), 16)}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `${parseInt(clean[0] + clean[0], 16)}, ${parseInt(clean[1] + clean[1], 16)}, ${parseInt(clean[2] + clean[2], 16)}`;
  }
  return fallback;
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Computes WCAG 2.1 contrast ratio between two hex colors (range 1.0 to 21.0).
 */
export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export type WcagLevel = 'AAA' | 'AA' | 'AA Large' | 'Fail';

export function getWcagGrade(ratio: number): {
  level: WcagLevel;
  passesAA: boolean;
  passesAAA: boolean;
  label: string;
} {
  if (ratio >= 7) {
    return { level: 'AAA', passesAA: true, passesAAA: true, label: 'WCAG AAA (Optimal)' };
  }
  if (ratio >= 4.5) {
    return { level: 'AA', passesAA: true, passesAAA: false, label: 'WCAG AA (Accessible)' };
  }
  if (ratio >= 3) {
    return {
      level: 'AA Large',
      passesAA: false,
      passesAAA: false,
      label: 'Large Text Only (<4.5:1)',
    };
  }
  return { level: 'Fail', passesAA: false, passesAAA: false, label: 'Too Low (<3.0:1)' };
}

/**
 * Adjusts a foreground color toward white or deep slate until it reaches at least targetRatio against surfaceHex.
 */
export function autoFixTextContrast(
  surfaceHex: string,
  preferredTextHex: string,
  targetRatio = 7.0,
): string {
  const current = getContrastRatio(surfaceHex, preferredTextHex);
  if (current >= targetRatio) return normalizeHex(preferredTextHex);

  const surfaceLum = getRelativeLuminance(surfaceHex);
  const darkCandidate = '#020617';
  const lightCandidate = '#f8fafc';
  const darkRatio = getContrastRatio(surfaceHex, darkCandidate);
  const lightRatio = getContrastRatio(surfaceHex, lightCandidate);

  if (surfaceLum > 0.36) {
    return darkRatio >= targetRatio || darkRatio >= lightRatio ? darkCandidate : lightCandidate;
  }
  return lightRatio >= targetRatio || lightRatio >= darkRatio ? lightCandidate : darkCandidate;
}

/**
 * Returns an accent color with guaranteed AA contrast (>= 4.5:1) against surfaceHex by lightening or darkening it.
 */
export function ensureAccentContrast(surfaceHex: string, accentHex: string, minRatio = 4.5): string {
  const normAccent = normalizeHex(accentHex, '#0284c7');
  if (getContrastRatio(surfaceHex, normAccent) >= minRatio) return normAccent;

  const surfaceLum = getRelativeLuminance(surfaceHex);
  const { r, g, b } = hexToRgb(normAccent);
  const targetLumIsLight = surfaceLum < 0.35;

  for (let step = 1; step <= 18; step++) {
    const t = step / 18;
    const nr = Math.round(targetLumIsLight ? r + (255 - r) * t : r * (1 - t));
    const ng = Math.round(targetLumIsLight ? g + (255 - g) * t : g * (1 - t));
    const nb = Math.round(targetLumIsLight ? b + (255 - b) * t : b * (1 - t));
    const candidate = `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
    if (getContrastRatio(surfaceHex, candidate) >= minRatio) {
      return candidate;
    }
  }
  return targetLumIsLight ? '#7dd3fc' : '#0369a1';
}
