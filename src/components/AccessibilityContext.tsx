import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  autoFixTextContrast,
  ensureAccentContrast,
  getRelativeLuminance,
  hexToRgbTriplet,
} from '../lib/themeContrast';

interface SpeakOptions {
  hd?: boolean;
  voiceName?: 'Kore' | 'Puck' | 'Aoede' | 'Charon' | 'Fenrir';
  interrupt?: boolean;
}

export type ThemeBackgroundMode =
  | 'solid'
  | 'gradient'
  | 'image'
  | 'video'
  | 'ambient_canvas'
  | 'notebook_paper';
export type ThemeSurfaceStyle = 'glass' | 'neumorphic' | 'hybrid';
export type CursorParticleStyle = 'neon_sparks' | 'orbital_stardust' | 'gold_shimmer' | 'off';
export type ThemeFontStyle =
  | 'modern'
  | 'atkinson_easy'
  | 'lexend_clear'
  | 'editorial_serif'
  | 'electric_blue'
  | 'notebook_hand'
  | 'cyber_mono';
export type IconPackStyle = 'lucide_neon' | 'emoji_playful' | 'minimal_mono';

export type ThemeFamily = 'maison' | 'minimal' | 'nexus' | 'custom';

export interface ThemeConfig {
  family?: ThemeFamily;
  presetId: string;
  backgroundMode: ThemeBackgroundMode;
  solidColor: string;
  gradientColor1: string;
  gradientColor2: string;
  gradientColor3: string;
  gradientAngle: number;
  animatedGradient: boolean;
  backgroundImageUrl: string;
  backgroundVideoUrl: string;
  backgroundDimOpacity: number; // 0 to 0.85
  backgroundBlurPx: number; // 0 to 20
  surfaceStyle: ThemeSurfaceStyle;
  glassBlurPx: number; // 0 to 28
  glassOpacity: number; // 0.45 to 0.96
  neonPrimary: string;
  neonSecondary: string;
  metallicGoldAccents: boolean;
  cyberGridOverlay: boolean;
  cursorParticleStyle: CursorParticleStyle;
  cursorParticleDensity: number; // 1 to 10
  fontTheme: ThemeFontStyle;
  iconPack: IconPackStyle;
  customIcons: Record<string, string>;
  // Firefox Color-style custom WCAG palette fields
  customPaletteEnabled: boolean;
  surfaceColor: string;
  textColor: string;
  accentColor: string;
  enforceWcagContrast: boolean;
}

export interface SavedCustomTheme {
  id: string;
  name: string;
  colorMode: 'light' | 'dark';
  config: ThemeConfig;
  createdAt: number;
}

export interface ThemePresetDefinition {
  id: string;
  name: string;
  tagline: string;
  colorMode: 'light' | 'dark';
  config: Omit<ThemeConfig, 'presetId'>;
}

export interface VoiceActionHandlers {
  onNavigateTab?: (tab: string, subTab?: string) => void;
  onOpenAddModal?: () => void;
  onStartTour?: () => void;
  onReadPage?: () => void;
}

export interface AccessibilityPreferenceSyncPayload {
  colorMode?: 'light' | 'dark';
  themePresetId?: string;
  fontTheme?: string;
  textScale?: number;
  speechRate?: number;
  dyslexiaFriendly?: boolean;
  highContrast?: boolean;
  simplifiedFocusMode?: boolean;
  reducedMotion?: boolean;
}

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'ivory_gold_editorial',
    name: 'Maison · Ivory & Champagne',
    tagline: 'White canvas, warm ivory details and refined champagne gold',
    colorMode: 'light',
    config: {
      family: 'maison',
      backgroundMode: 'solid',
      solidColor: '#ffffff',
      gradientColor1: '#fcfaf4',
      gradientColor2: '#f6f0e3',
      gradientColor3: '#faf6ec',
      gradientAngle: 155,
      animatedGradient: false,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0,
      backgroundBlurPx: 0,
      surfaceStyle: 'glass',
      glassBlurPx: 0,
      glassOpacity: 0.96,
      neonPrimary: '#80602e',
      neonSecondary: '#b69a60',
      metallicGoldAccents: true,
      cyberGridOverlay: false,
      cursorParticleStyle: 'off',
      cursorParticleDensity: 4,
      fontTheme: 'editorial_serif',
      iconPack: 'minimal_mono',
      customIcons: {},
      customPaletteEnabled: false,
      surfaceColor: '#ffffff',
      textColor: '#1c1917',
      accentColor: '#80602e',
      enforceWcagContrast: true,
    },
  },
  {
    id: 'maison_noir',
    name: 'Maison · Noir & Gold',
    tagline: 'Black, charcoal and muted champagne gold',
    colorMode: 'dark',
    config: {
      family: 'maison',
      backgroundMode: 'solid',
      solidColor: '#121212',
      gradientColor1: '#fcfaf4',
      gradientColor2: '#f6f0e3',
      gradientColor3: '#faf6ec',
      gradientAngle: 155,
      animatedGradient: false,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0,
      backgroundBlurPx: 0,
      surfaceStyle: 'glass',
      glassBlurPx: 0,
      glassOpacity: 0.96,
      neonPrimary: '#d7bb82',
      neonSecondary: '#b69a60',
      metallicGoldAccents: true,
      cyberGridOverlay: false,
      cursorParticleStyle: 'off',
      cursorParticleDensity: 4,
      fontTheme: 'editorial_serif',
      iconPack: 'minimal_mono',
      customIcons: {},
      customPaletteEnabled: false,
      surfaceColor: '#1e1e1e',
      textColor: '#f8f5ed',
      accentColor: '#d7bb82',
      enforceWcagContrast: true,
    },
  },
  {
    id: 'minimal_light',
    name: 'Minimal · White',
    tagline: 'White, grey and black without decorative effects',
    colorMode: 'light',
    config: {
      family: 'minimal',
      backgroundMode: 'solid',
      solidColor: '#ffffff',
      gradientColor1: '#fcfaf4',
      gradientColor2: '#f6f0e3',
      gradientColor3: '#faf6ec',
      gradientAngle: 155,
      animatedGradient: false,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0,
      backgroundBlurPx: 0,
      surfaceStyle: 'glass',
      glassBlurPx: 0,
      glassOpacity: 0.96,
      neonPrimary: '#242424',
      neonSecondary: '#737373',
      metallicGoldAccents: false,
      cyberGridOverlay: false,
      cursorParticleStyle: 'off',
      cursorParticleDensity: 4,
      fontTheme: 'modern',
      iconPack: 'minimal_mono',
      customIcons: {},
      customPaletteEnabled: false,
      surfaceColor: '#ffffff',
      textColor: '#171717',
      accentColor: '#242424',
      enforceWcagContrast: true,
    },
  },
  {
    id: 'minimal_dark',
    name: 'Minimal · Black',
    tagline: 'Neutral charcoal and high contrast monochrome',
    colorMode: 'dark',
    config: {
      family: 'minimal',
      backgroundMode: 'solid',
      solidColor: '#111111',
      gradientColor1: '#fcfaf4',
      gradientColor2: '#f6f0e3',
      gradientColor3: '#faf6ec',
      gradientAngle: 155,
      animatedGradient: false,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0,
      backgroundBlurPx: 0,
      surfaceStyle: 'glass',
      glassBlurPx: 0,
      glassOpacity: 0.96,
      neonPrimary: '#eeeeee',
      neonSecondary: '#a3a3a3',
      metallicGoldAccents: false,
      cyberGridOverlay: false,
      cursorParticleStyle: 'off',
      cursorParticleDensity: 4,
      fontTheme: 'modern',
      iconPack: 'minimal_mono',
      customIcons: {},
      customPaletteEnabled: false,
      surfaceColor: '#1d1d1d',
      textColor: '#f5f5f5',
      accentColor: '#eeeeee',
      enforceWcagContrast: true,
    },
  },
  {
    id: 'nexus_light',
    name: 'Nexus · Daylight',
    tagline: 'Clean light surfaces with cyan and violet accents',
    colorMode: 'light',
    config: {
      family: 'nexus',
      backgroundMode: 'solid',
      solidColor: '#f4f6ff',
      gradientColor1: '#fcfaf4',
      gradientColor2: '#f6f0e3',
      gradientColor3: '#faf6ec',
      gradientAngle: 155,
      animatedGradient: false,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0,
      backgroundBlurPx: 0,
      surfaceStyle: 'glass',
      glassBlurPx: 0,
      glassOpacity: 0.96,
      neonPrimary: '#2450a0',
      neonSecondary: '#7c3aed',
      metallicGoldAccents: false,
      cyberGridOverlay: false,
      cursorParticleStyle: 'off',
      cursorParticleDensity: 4,
      fontTheme: 'modern',
      iconPack: 'minimal_mono',
      customIcons: {},
      customPaletteEnabled: false,
      surfaceColor: '#ffffff',
      textColor: '#17213a',
      accentColor: '#2450a0',
      enforceWcagContrast: true,
    },
  },
  {
    id: 'obsidian_gold',
    name: 'Nexus · Cyber Neon',
    tagline: 'Deep midnight, electric cyan, violet glow and animated effects',
    colorMode: 'dark',
    config: {
      family: 'nexus',
      backgroundMode: 'gradient',
      solidColor: '#050814',
      gradientColor1: '#040712',
      gradientColor2: '#0b1430',
      gradientColor3: '#18102b',
      gradientAngle: 135,
      animatedGradient: true,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0.25,
      backgroundBlurPx: 0,
      surfaceStyle: 'hybrid',
      glassBlurPx: 16,
      glassOpacity: 0.76,
      neonPrimary: '#22d3ee',
      neonSecondary: '#a855f7',
      metallicGoldAccents: false,
      cyberGridOverlay: true,
      cursorParticleStyle: 'neon_sparks',
      cursorParticleDensity: 6,
      fontTheme: 'modern',
      iconPack: 'lucide_neon',
      customIcons: {},
      customPaletteEnabled: false,
      surfaceColor: '#0f172a',
      textColor: '#f8fafc',
      accentColor: '#22d3ee',
      enforceWcagContrast: true,
    },
  },
  {
    id: 'electric_blue_cyber',
    name: 'Electric Blue Orbitron',
    tagline: 'Glowing electric blue sci-fi typography on deep carbon HUD',
    colorMode: 'dark',
    config: {
      backgroundMode: 'gradient',
      solidColor: '#050810',
      gradientColor1: '#05080f',
      gradientColor2: '#071429',
      gradientColor3: '#050b16',
      gradientAngle: 145,
      animatedGradient: true,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0.2,
      backgroundBlurPx: 0,
      surfaceStyle: 'glass',
      glassBlurPx: 18,
      glassOpacity: 0.78,
      neonPrimary: '#00e5ff',
      neonSecondary: '#2563eb',
      metallicGoldAccents: false,
      cyberGridOverlay: true,
      cursorParticleStyle: 'neon_sparks',
      cursorParticleDensity: 7,
      fontTheme: 'electric_blue',
      iconPack: 'lucide_neon',
      customIcons: {},
      customPaletteEnabled: false,
      surfaceColor: '#091122',
      textColor: '#f8fafc',
      accentColor: '#00e5ff',
      enforceWcagContrast: true,
    },
  },
  {
    id: 'atkinson_accessible',
    name: 'Easy-Read Accessible',
    tagline: 'WCAG AAA calm cream canvas with Atkinson Hyperlegible letters',
    colorMode: 'light',
    config: {
      backgroundMode: 'solid',
      solidColor: '#f8fafc',
      gradientColor1: '#f8fafc',
      gradientColor2: '#f1f5f9',
      gradientColor3: '#e2e8f0',
      gradientAngle: 135,
      animatedGradient: false,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0,
      backgroundBlurPx: 0,
      surfaceStyle: 'glass',
      glassBlurPx: 0,
      glassOpacity: 0.96,
      neonPrimary: '#1d4ed8',
      neonSecondary: '#0f766e',
      metallicGoldAccents: false,
      cyberGridOverlay: false,
      cursorParticleStyle: 'off',
      cursorParticleDensity: 3,
      fontTheme: 'atkinson_easy',
      iconPack: 'minimal_mono',
      customIcons: {},
      customPaletteEnabled: true,
      surfaceColor: '#ffffff',
      textColor: '#020617',
      accentColor: '#1d4ed8',
      enforceWcagContrast: true,
    },
  },
  {
    id: 'lined_notebook_paper',
    name: 'Lined Notebook Paper',
    tagline: 'Ruled stationery paper, red margin, binder holes & playful icons',
    colorMode: 'light',
    config: {
      backgroundMode: 'notebook_paper',
      solidColor: '#fffdf7',
      gradientColor1: '#fffdf7',
      gradientColor2: '#f8fafc',
      gradientColor3: '#fffdf7',
      gradientAngle: 180,
      animatedGradient: false,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0,
      backgroundBlurPx: 0,
      surfaceStyle: 'glass',
      glassBlurPx: 6,
      glassOpacity: 0.9,
      neonPrimary: '#0369a1',
      neonSecondary: '#dc2626',
      metallicGoldAccents: false,
      cyberGridOverlay: false,
      cursorParticleStyle: 'off',
      cursorParticleDensity: 4,
      fontTheme: 'notebook_hand',
      iconPack: 'emoji_playful',
      customIcons: {},
      customPaletteEnabled: false,
      surfaceColor: '#fffef9',
      textColor: '#0f172a',
      accentColor: '#0369a1',
      enforceWcagContrast: true,
    },
  },
  {
    id: 'manifesto_prism',
    name: 'Manifesto Holo Prism',
    tagline: 'Pure carbon canvas with iridescent prism HUD',
    colorMode: 'dark',
    config: {
      backgroundMode: 'ambient_canvas',
      solidColor: '#040508',
      gradientColor1: '#040508',
      gradientColor2: '#090d16',
      gradientColor3: '#0f0a1a',
      gradientAngle: 160,
      animatedGradient: true,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0.3,
      backgroundBlurPx: 0,
      surfaceStyle: 'glass',
      glassBlurPx: 20,
      glassOpacity: 0.72,
      neonPrimary: '#38bdf8',
      neonSecondary: '#f43f5e',
      metallicGoldAccents: false,
      cyberGridOverlay: true,
      cursorParticleStyle: 'orbital_stardust',
      cursorParticleDensity: 7,
      fontTheme: 'electric_blue',
      iconPack: 'lucide_neon',
      customIcons: {},
      customPaletteEnabled: false,
      surfaceColor: '#0b1222',
      textColor: '#f8fafc',
      accentColor: '#38bdf8',
      enforceWcagContrast: true,
    },
  },
  {
    id: 'aurora_edge',
    name: 'Aurora Glass Flow',
    tagline: 'Sunset-to-cyan gradient mesh with frosted glass cards',
    colorMode: 'dark',
    config: {
      backgroundMode: 'gradient',
      solidColor: '#0f1024',
      gradientColor1: '#1a1033',
      gradientColor2: '#0c2745',
      gradientColor3: '#3b1536',
      gradientAngle: 125,
      animatedGradient: true,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0.2,
      backgroundBlurPx: 0,
      surfaceStyle: 'glass',
      glassBlurPx: 22,
      glassOpacity: 0.72,
      neonPrimary: '#fb923c',
      neonSecondary: '#22d3ee',
      metallicGoldAccents: true,
      cyberGridOverlay: false,
      cursorParticleStyle: 'gold_shimmer',
      cursorParticleDensity: 7,
      fontTheme: 'modern',
      iconPack: 'lucide_neon',
      customIcons: {},
      customPaletteEnabled: false,
      surfaceColor: '#111827',
      textColor: '#f8fafc',
      accentColor: '#22d3ee',
      enforceWcagContrast: true,
    },
  },
  {
    id: 'cyber_neomorph',
    name: 'Cyber Neomorph Slate',
    tagline: 'Sculpted tactile surfaces with electric cyan & magenta',
    colorMode: 'dark',
    config: {
      backgroundMode: 'solid',
      solidColor: '#0b1120',
      gradientColor1: '#0b1120',
      gradientColor2: '#111827',
      gradientColor3: '#090d1a',
      gradientAngle: 145,
      animatedGradient: false,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0.1,
      backgroundBlurPx: 0,
      surfaceStyle: 'neumorphic',
      glassBlurPx: 10,
      glassOpacity: 0.88,
      neonPrimary: '#06b6d4',
      neonSecondary: '#e879f9',
      metallicGoldAccents: true,
      cyberGridOverlay: false,
      cursorParticleStyle: 'neon_sparks',
      cursorParticleDensity: 5,
      fontTheme: 'cyber_mono',
      iconPack: 'lucide_neon',
      customIcons: {},
      customPaletteEnabled: false,
      surfaceColor: '#0d1528',
      textColor: '#f1f5f9',
      accentColor: '#22d3ee',
      enforceWcagContrast: true,
    },
  },
  {
    id: 'warm_sand_light',
    name: 'Editorial Light Glass',
    tagline: 'Crisp sunlit light mode with soft neomorphic depth',
    colorMode: 'light',
    config: {
      backgroundMode: 'gradient',
      solidColor: '#f5f2ec',
      gradientColor1: '#f8fafc',
      gradientColor2: '#eef4ff',
      gradientColor3: '#fdf6eb',
      gradientAngle: 135,
      animatedGradient: false,
      backgroundImageUrl: '',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0.05,
      backgroundBlurPx: 0,
      surfaceStyle: 'neumorphic',
      glassBlurPx: 14,
      glassOpacity: 0.88,
      neonPrimary: '#0369a1',
      neonSecondary: '#6d28d9',
      metallicGoldAccents: true,
      cyberGridOverlay: false,
      cursorParticleStyle: 'gold_shimmer',
      cursorParticleDensity: 5,
      fontTheme: 'editorial_serif',
      iconPack: 'lucide_neon',
      customIcons: {},
      customPaletteEnabled: false,
      surfaceColor: '#ffffff',
      textColor: '#0f172a',
      accentColor: '#0369a1',
      enforceWcagContrast: true,
    },
  },
];

function familyForPreset(id: string): ThemeFamily {
  if (id === 'ivory_gold_editorial' || id === 'maison_noir') return 'maison';
  if (id === 'minimal_light' || id === 'minimal_dark') return 'minimal';
  if (id === 'obsidian_gold' || id === 'nexus_light') return 'nexus';
  return 'custom';
}

function pairedTheme(id: string, mode: 'light' | 'dark') {
  const family = familyForPreset(id);
  return family === 'custom' ? undefined : THEME_PRESETS.find(
    (preset) => familyForPreset(preset.id) === family && preset.colorMode === mode,
  );
}

function presetHasFx(config: ThemeConfig) {
  return config.cyberGridOverlay || config.cursorParticleStyle !== 'off' || config.animatedGradient;
}

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  presetId: THEME_PRESETS[0].id,
  ...THEME_PRESETS[0].config,
};

const THEME_STORAGE_KEY = 'studytrack_theme_config_v4';
const SAVED_CUSTOM_THEMES_KEY = 'studytrack_saved_custom_themes_v1';
const TEXT_SCALE_STORAGE_KEY = 'studytrack_text_scale_v1';
const REDUCED_MOTION_STORAGE_KEY = 'studytrack_reduced_motion_v1';

function loadSavedThemeConfig(): ThemeConfig {
  if (typeof window === 'undefined') return DEFAULT_THEME_CONFIG;
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ThemeConfig>;
    return {
      ...DEFAULT_THEME_CONFIG,
      ...parsed,
      family: parsed.family ?? familyForPreset(parsed.presetId ?? DEFAULT_THEME_CONFIG.presetId),
      customIcons:
        parsed.customIcons && typeof parsed.customIcons === 'object' ? parsed.customIcons : {},
    };
  } catch {
    return DEFAULT_THEME_CONFIG;
  }
}

function loadSavedCustomThemes(): SavedCustomTheme[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_CUSTOM_THEMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedCustomTheme[]) : [];
  } catch {
    return [];
  }
}

function loadSavedTextScale(): number {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(TEXT_SCALE_STORAGE_KEY);
    if (!raw) return 1;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.min(2.0, Math.max(0.85, n)) : 1;
  } catch {
    return 1;
  }
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: Event & { error?: string }) => void) | null;
  onend: (() => void) | null;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function setElementValueWithReactEvents(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string,
) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

interface AccessibilityContextValue {
  talkBackEnabled: boolean;
  setTalkBackEnabled: (enabled: boolean) => void;
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  largeText: boolean;
  setLargeText: (enabled: boolean) => void;
  textScale: number;
  setTextScale: (scale: number) => void;
  dyslexiaFriendly: boolean;
  setDyslexiaFriendly: (enabled: boolean) => void;
  simplifiedFocusMode: boolean;
  setSimplifiedFocusMode: (enabled: boolean) => void;
  reducedMotion: boolean;
  setReducedMotion: (enabled: boolean) => void;
  colorMode: 'light' | 'dark';
  setColorMode: (mode: 'light' | 'dark') => void;
  toggleColorMode: () => void;
  sciFiMode: boolean;
  setSciFiMode: (enabled: boolean) => void;
  customCursorEnabled: boolean;
  setCustomCursorEnabled: (enabled: boolean) => void;
  themeConfig: ThemeConfig;
  updateThemeConfig: (partial: Partial<ThemeConfig>) => void;
  applyThemePreset: (presetId: string) => void;
  resetThemeConfig: () => void;
  savedCustomThemes: SavedCustomTheme[];
  saveCustomTheme: (name: string) => SavedCustomTheme;
  applyCustomTheme: (id: string) => void;
  deleteCustomTheme: (id: string) => void;
  importCustomTheme: (jsonText: string) => { ok: boolean; message: string };
  themeEditorOpen: boolean;
  setThemeEditorOpen: (open: boolean) => void;
  speechRate: number;
  setSpeechRate: (rate: number) => void;
  isSpeaking: boolean;
  ttsLoading: boolean;
  liveAnnouncement: string;
  announce: (message: string, shouldSpeak?: boolean) => void;
  speak: (text: string, options?: SpeakOptions) => Promise<void>;
  stopSpeaking: () => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  // Voice Navigation & Voice Input
  voiceNavSupported: boolean;
  voiceNavEnabled: boolean;
  setVoiceNavEnabled: (enabled: boolean) => void;
  voiceDictationActive: boolean;
  triggerVoiceInputForFocused: () => void;
  voiceTranscript: string;
  lastVoiceCommandFeedback: string;
  registerVoiceActions: (handlers: VoiceActionHandlers) => void;
  hydrateAccessibilityPreferences: (prefs: AccessibilityPreferenceSyncPayload) => void;
  applyAccessibilityProfile: (profile: 'easy_read' | 'hands_free' | 'high_visibility') => void;
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);

function extractAccessibleElementLabel(el: HTMLElement): string {
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel?.trim()) return ariaLabel.trim();

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const labelEl = document.getElementById(labelledBy);
    if (labelEl?.textContent?.trim()) return labelEl.textContent.trim();
  }

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    const id = el.id;
    if (id) {
      const explicitLabel = document.querySelector(`label[for="${CSS.escape(id)}"]`);
      if (explicitLabel?.textContent?.trim()) {
        const typeLabel =
          el instanceof HTMLSelectElement
            ? 'selector'
            : el instanceof HTMLTextAreaElement
              ? 'text area'
              : el.type || 'input';
        return `${explicitLabel.textContent.trim()}, ${typeLabel}`;
      }
    }
    const placeholder = el.getAttribute('placeholder');
    if (placeholder?.trim()) return placeholder.trim();
  }

  const text = el.innerText?.replace(/\s+/g, ' ').trim();
  if (text && text.length <= 160) return text;
  if (text) return `${text.slice(0, 150)}...`;

  const title = el.getAttribute('title');
  if (title?.trim()) return title.trim();

  const role = el.getAttribute('role') || el.tagName.toLowerCase();
  return `${role} control`;
}

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [talkBackEnabled, setTalkBackEnabledState] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [textScale, setTextScaleState] = useState<number>(loadSavedTextScale);
  const largeText = textScale >= 1.12;
  const [dyslexiaFriendly, setDyslexiaFriendly] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('studytrack_dyslexia_mode') === '1';
  });
  const [simplifiedFocusMode, setSimplifiedFocusMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('studytrack_focus_mode') === '1';
  });
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(REDUCED_MOTION_STORAGE_KEY) === '1';
  });
  const [colorMode, setColorModeState] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    const saved = window.localStorage.getItem('studytrack_color_mode_v3');
    const preset = THEME_PRESETS.find((p) => p.id === loadSavedThemeConfig().presetId);
    return preset && familyForPreset(preset.id) !== 'custom'
      ? preset.colorMode
      : (saved === 'dark' ? 'dark' : 'light');
  });
  const [sciFiMode, setSciFiMode] = useState(() => presetHasFx(loadSavedThemeConfig()));
  const [customCursorEnabled, setCustomCursorEnabled] = useState(false);
  const [themeConfig, setThemeConfig] = useState<ThemeConfig>(loadSavedThemeConfig);
  const [savedCustomThemes, setSavedCustomThemes] = useState<SavedCustomTheme[]>(loadSavedCustomThemes);
  const [themeEditorOpen, setThemeEditorOpen] = useState(false);
  const [speechRate, setSpeechRate] = useState(1);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Voice Navigation & Voice Input state
  const voiceNavSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);
  const [voiceNavEnabled, setVoiceNavEnabledState] = useState(false);
  const [voiceDictationActive, setVoiceDictationActive] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [lastVoiceCommandFeedback, setLastVoiceCommandFeedback] = useState('');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceNavEnabledRef = useRef(false);
  const lastFocusedInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const voiceActionsRef = useRef<VoiceActionHandlers>({});

  const registerVoiceActions = useCallback((handlers: VoiceActionHandlers) => {
    voiceActionsRef.current = handlers;
  }, []);

  const setTextScale = useCallback((scale: number) => {
    const clamped = Number(Math.min(2.0, Math.max(0.85, scale)).toFixed(2));
    setTextScaleState(clamped);
    try {
      window.localStorage.setItem(TEXT_SCALE_STORAGE_KEY, String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const setLargeText = useCallback(
    (enabled: boolean) => {
      setTextScale(enabled ? 1.15 : 1.0);
    },
    [setTextScale],
  );

  const persistThemeConfig = useCallback((next: ThemeConfig) => {
    try {
      const toStore: ThemeConfig = { ...next };
      if (toStore.backgroundVideoUrl.startsWith('blob:')) {
        toStore.backgroundVideoUrl = '';
      }
      if (toStore.backgroundImageUrl.startsWith('blob:') || toStore.backgroundImageUrl.length > 1_600_000) {
        toStore.backgroundImageUrl = '';
      }
      window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(toStore));
    } catch {
      // Ignore storage quota issues; live state still stays active for session
    }
  }, []);

  const updateThemeConfig = useCallback(
    (partial: Partial<ThemeConfig>) => {
      setThemeConfig((prev) => {
        const next: ThemeConfig = {
          ...prev,
          ...partial,
          presetId: partial.presetId ?? 'custom',
        };
        persistThemeConfig(next);
        return next;
      });
    },
    [persistThemeConfig],
  );

  const applyThemePreset = useCallback(
    (presetId: string) => {
      const found = THEME_PRESETS.find((p) => p.id === presetId);
      if (!found) return;
      setColorModeState(found.colorMode);
      setSciFiMode(presetHasFx({ presetId: found.id, ...found.config }));
      try {
        window.localStorage.setItem('studytrack_color_mode_v3', found.colorMode);
      } catch {
        // ignore
      }
      const next: ThemeConfig = { presetId: found.id, ...found.config };
      setThemeConfig(next);
      persistThemeConfig(next);
    },
    [persistThemeConfig],
  );

  const resetThemeConfig = useCallback(() => {
    applyThemePreset(THEME_PRESETS[0].id);
  }, [applyThemePreset]);

  const saveCustomTheme = useCallback(
    (name: string): SavedCustomTheme => {
      const cleanName = name.trim() || `Custom Theme ${savedCustomThemes.length + 1}`;
      const newTheme: SavedCustomTheme = {
        id: `custom_${Date.now()}`,
        name: cleanName,
        colorMode,
        config: { ...themeConfig, presetId: `saved_${Date.now()}` },
        createdAt: Date.now(),
      };
      setSavedCustomThemes((prev) => {
        const next = [newTheme, ...prev].slice(0, 16);
        try {
          window.localStorage.setItem(SAVED_CUSTOM_THEMES_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      return newTheme;
    },
    [colorMode, savedCustomThemes.length, themeConfig],
  );

  const applyCustomTheme = useCallback(
    (id: string) => {
      const found = savedCustomThemes.find((t) => t.id === id);
      if (!found) return;
      setColorModeState(found.colorMode);
      try {
        window.localStorage.setItem('studytrack_color_mode_v3', found.colorMode);
      } catch {
        // ignore
      }
      const next: ThemeConfig = { ...DEFAULT_THEME_CONFIG, ...found.config, family: found.config.family ?? familyForPreset(found.config.presetId), presetId: found.id };
      setSciFiMode(presetHasFx(next));
      setThemeConfig(next);
      persistThemeConfig(next);
    },
    [persistThemeConfig, savedCustomThemes],
  );

  const deleteCustomTheme = useCallback((id: string) => {
    setSavedCustomThemes((prev) => {
      const next = prev.filter((t) => t.id !== id);
      try {
        window.localStorage.setItem(SAVED_CUSTOM_THEMES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const importCustomTheme = useCallback(
    (jsonText: string): { ok: boolean; message: string } => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<SavedCustomTheme> & Partial<ThemeConfig>;
        const input = parsed.config ?? parsed;
        const cfg: ThemeConfig = { ...DEFAULT_THEME_CONFIG, ...input, family: input.family ?? familyForPreset(input.presetId ?? 'custom'), presetId: 'custom' };
        const mode: 'light' | 'dark' =
          parsed.colorMode === 'light' || parsed.colorMode === 'dark'
            ? parsed.colorMode
            : getRelativeLuminance(cfg.surfaceColor) > 0.45
              ? 'light'
              : 'dark';
        setColorModeState(mode);
        setSciFiMode(presetHasFx(cfg));
        try { window.localStorage.setItem('studytrack_color_mode_v3', mode); } catch { /* ignore */ }
        setThemeConfig(cfg);
        persistThemeConfig(cfg);
        const importedTheme: SavedCustomTheme = {
          id: `imported_${Date.now()}`,
          name: parsed.name || 'Imported WCAG Theme',
          colorMode: mode,
          config: cfg,
          createdAt: Date.now(),
        };
        setSavedCustomThemes((prev) => {
          const next = [importedTheme, ...prev].slice(0, 16);
          try {
            window.localStorage.setItem(SAVED_CUSTOM_THEMES_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        return { ok: true, message: `Imported and applied "${importedTheme.name}".` };
      } catch {
        return { ok: false, message: 'Invalid theme JSON. Please paste a valid exported theme.' };
      }
    },
    [persistThemeConfig],
  );

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setIsSpeaking(false);
    setTtsLoading(false);
  }, []);

  const speakWithBrowser = useCallback(
    (text: string, interrupt = true) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const clean = text.replace(/[`*_#<>]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!clean) return;
      if (interrupt) {
        window.speechSynthesis.cancel();
      }
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.rate = speechRate;
      utterance.lang = 'en-US';
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [speechRate],
  );

  const speak = useCallback(
    async (text: string, options?: SpeakOptions) => {
      const clean = text.replace(/[`*_#]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!clean) return;
      setLiveAnnouncement(clean.slice(0, 260));

      if (options?.interrupt !== false) {
        stopSpeaking();
      }

      if (options?.hd) {
        setTtsLoading(true);
        try {
          const resp = await fetch('/api/tts/speak', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: clean.slice(0, 3200),
              voiceName: options.voiceName || 'Kore',
            }),
          });
          if (resp.ok) {
            const data = (await resp.json()) as { audioBase64?: string; mimeType?: string };
            if (data.audioBase64) {
              const bin = atob(data.audioBase64);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) {
                bytes[i] = bin.charCodeAt(i);
              }
              const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
              const url = URL.createObjectURL(blob);
              audioUrlRef.current = url;
              const audio = new Audio(url);
              audio.playbackRate = speechRate;
              audioRef.current = audio;
              audio.onended = () => {
                setIsSpeaking(false);
              };
              audio.onerror = () => {
                setIsSpeaking(false);
              };
              setTtsLoading(false);
              setIsSpeaking(true);
              await audio.play();
              return;
            }
          }
        } catch {
          // Gracefully fall back to browser Web Speech API
        } finally {
          setTtsLoading(false);
        }
      }

      speakWithBrowser(clean, options?.interrupt !== false);
    },
    [speechRate, speakWithBrowser, stopSpeaking],
  );

  const announce = useCallback(
    (message: string, shouldSpeak?: boolean) => {
      const clean = message.trim();
      if (!clean) return;
      setLiveAnnouncement(clean);
      if (shouldSpeak ?? talkBackEnabled) {
        speakWithBrowser(clean, true);
      }
    },
    [speakWithBrowser, talkBackEnabled],
  );

  const setTalkBackEnabled = useCallback(
    (enabled: boolean) => {
      setTalkBackEnabledState(enabled);
      if (enabled) {
        const msg =
          'TalkBack focus reader enabled. Use Tab or Arrow keys to navigate and hear controls spoken aloud.';
        setLiveAnnouncement(msg);
        speakWithBrowser(msg, true);
      } else {
        stopSpeaking();
        setLiveAnnouncement('TalkBack focus reader paused.');
      }
    },
    [speakWithBrowser, stopSpeaking],
  );

  // Keep light/dark switching inside an explicit signature family. Custom themes
  // retain their saved configuration instead of being replaced by a legacy preset.
  const setColorMode = useCallback((next: 'light' | 'dark') => {
    const paired = pairedTheme(themeConfig.presetId, next);
    if (paired && paired.id !== themeConfig.presetId) {
      applyThemePreset(paired.id);
    } else {
      setColorModeState(next);
      try { window.localStorage.setItem('studytrack_color_mode_v3', next); } catch { /* ignore */ }
    }
    announce(next === 'dark' ? 'Dark mode enabled.' : 'Light mode enabled.');
  }, [announce, applyThemePreset, themeConfig.presetId]);

  const toggleColorMode = useCallback(() => {
    setColorMode(colorMode === 'dark' ? 'light' : 'dark');
  }, [colorMode, setColorMode]);

  const hydrateAccessibilityPreferences = useCallback(
    (prefs: AccessibilityPreferenceSyncPayload) => {
      let alreadyMigrated = false;
      try {
        alreadyMigrated =
          window.localStorage.getItem('studytrack_ivory_editorial_migrated_v1') === '1';
      } catch {
        alreadyMigrated = false;
      }

      const isLegacyPreEditorial =
        !alreadyMigrated &&
        (!prefs.themePresetId ||
          prefs.themePresetId === 'sci_fi_cobalt');

      if (!alreadyMigrated) {
        try {
          window.localStorage.setItem('studytrack_ivory_editorial_migrated_v1', '1');
        } catch {
          // ignore
        }
      }

      const targetColorMode: 'light' | 'dark' | undefined = isLegacyPreEditorial
        ? 'light'
        : prefs.colorMode === 'light' || prefs.colorMode === 'dark'
          ? prefs.colorMode
          : undefined;

      if (targetColorMode) {
        setColorModeState(targetColorMode);
        try {
          window.localStorage.setItem('studytrack_color_mode_v3', targetColorMode);
        } catch {
          // ignore
        }
      }
      if (typeof prefs.textScale === 'number' && Number.isFinite(prefs.textScale)) {
        setTextScale(prefs.textScale);
      }
      if (typeof prefs.speechRate === 'number' && Number.isFinite(prefs.speechRate)) {
        setSpeechRate(Math.max(0.75, Math.min(2.0, prefs.speechRate)));
      }
      if (typeof prefs.dyslexiaFriendly === 'boolean') {
        setDyslexiaFriendly(prefs.dyslexiaFriendly);
      }
      if (typeof prefs.highContrast === 'boolean') {
        setHighContrast(prefs.highContrast);
      }
      if (typeof prefs.simplifiedFocusMode === 'boolean') {
        setSimplifiedFocusMode(prefs.simplifiedFocusMode);
      }
      if (typeof prefs.reducedMotion === 'boolean') {
        setReducedMotion(prefs.reducedMotion);
      }

      const validFonts: ThemeFontStyle[] = [
        'modern',
        'atkinson_easy',
        'lexend_clear',
        'editorial_serif',
        'electric_blue',
        'notebook_hand',
        'cyber_mono',
      ];
      const nextFont =
        prefs.fontTheme && validFonts.includes(prefs.fontTheme as ThemeFontStyle)
          ? (prefs.fontTheme as ThemeFontStyle)
          : undefined;

      const resolvedPresetId = isLegacyPreEditorial
        ? 'ivory_gold_editorial'
        : prefs.themePresetId;

      const matchedPreset = resolvedPresetId
        ? THEME_PRESETS.find((p) => p.id === resolvedPresetId)
        : undefined;

      if (matchedPreset || nextFont) {
        setThemeConfig((prev) => {
          const base =
            matchedPreset && prev.presetId !== matchedPreset.id
              ? { presetId: matchedPreset.id, ...matchedPreset.config }
              : prev;
          const next: ThemeConfig = {
            ...base,
            ...(nextFont ? { fontTheme: nextFont } : {}),
          };
          persistThemeConfig(next);
          return next;
        });
        if (matchedPreset) {
          setSciFiMode(presetHasFx({ presetId: matchedPreset.id, ...matchedPreset.config }));
          if (familyForPreset(matchedPreset.id) !== 'custom') {
            setColorModeState(matchedPreset.colorMode);
            try { window.localStorage.setItem('studytrack_color_mode_v3', matchedPreset.colorMode); } catch { /* ignore */ }
          }
        }
      }
    },
    [persistThemeConfig, setTextScale],
  );

  // Track last focused editable field for universal voice input
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target;
      if (
        t instanceof HTMLInputElement &&
        !['button', 'submit', 'checkbox', 'radio', 'file', 'color', 'range'].includes(t.type)
      ) {
        lastFocusedInputRef.current = t;
      } else if (t instanceof HTMLTextAreaElement) {
        lastFocusedInputRef.current = t;
      }
    };
    document.addEventListener('focusin', onFocusIn, true);
    return () => document.removeEventListener('focusin', onFocusIn, true);
  }, []);

  // Process spoken voice commands and dictation
  const handleVoicePhrase = useCallback(
    (rawPhrase: string) => {
      const phrase = rawPhrase.trim();
      const lower = phrase.toLowerCase();
      if (!lower) return;

      const feedback = (msg: string, speakReply = true) => {
        setLastVoiceCommandFeedback(msg);
        announce(msg, speakReply);
      };

      // 1. Dictate / Type into active input field
      const dictateMatch = phrase.match(/^(?:dictate|type|write|enter)\s+(.+)$/i);
      if (dictateMatch) {
        const textToType = dictateMatch[1].trim();
        const target =
          (document.activeElement instanceof HTMLInputElement ||
          document.activeElement instanceof HTMLTextAreaElement
            ? document.activeElement
            : lastFocusedInputRef.current) ||
          (document.querySelector('#main-content input[type="text"], #main-content input[type="search"], #main-content textarea') as
            | HTMLInputElement
            | HTMLTextAreaElement
            | null);
        if (target) {
          target.focus();
          const currentVal = target.value || '';
          const nextVal = currentVal ? `${currentVal} ${textToType}` : textToType;
          setElementValueWithReactEvents(target, nextVal);
          feedback(`Typed: "${textToType}"`, false);
        } else {
          feedback('Tap or Tab to a text box first, then say "Dictate" followed by your words.', true);
        }
        return;
      }

      if (/^(clear input|clear text|clear field)$/.test(lower)) {
        const target =
          document.activeElement instanceof HTMLInputElement ||
          document.activeElement instanceof HTMLTextAreaElement
            ? document.activeElement
            : lastFocusedInputRef.current;
        if (target) {
          setElementValueWithReactEvents(target, '');
          feedback('Cleared text field.', false);
        }
        return;
      }

      // 2. Click visible button by name ("click <label>" or "press <label>")
      const clickMatch = lower.match(/^(?:click|press|tap|open button)\s+(.+)$/);
      if (clickMatch) {
        const needle = clickMatch[1].trim();
        const candidates = Array.from(
          document.querySelectorAll<HTMLElement>('button, a[href], [role="tab"]'),
        ).filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        });
        const match = candidates.find((el) => {
          const text = (el.getAttribute('aria-label') || el.innerText || '').toLowerCase();
          return text.includes(needle);
        });
        if (match) {
          match.click();
          feedback(`Activated ${needle}`, false);
          return;
        }
      }

      // 3. Primary Tab Navigation
      const nav = voiceActionsRef.current.onNavigateTab;
      if (/(go to|open|show)?\s*(overview|home|dashboard)/.test(lower)) {
        nav?.('overview');
        feedback('Opened Home overview.');
        return;
      }
      if (/(go to|open|show)?\s*(classwork|assignments|tasks|homework)/.test(lower)) {
        nav?.('classwork');
        feedback('Opened Schedule and Classwork.');
        return;
      }
      if (/(go to|open|show)?\s*(resources|developer library|coding links)/.test(lower)) {
        nav?.('library', 'resources');
        feedback('Opened Developer Resource Library.');
        return;
      }
      if (/(go to|open|show)?\s*(smart notes|notebook)/.test(lower)) {
        nav?.('library', 'notebook');
        feedback('Opened Smart Notes.');
        return;
      }
      if (/(go to|open|show)?\s*(library|materials|pdf|files)/.test(lower)) {
        nav?.('library', 'materials');
        feedback('Opened Study Library.');
        return;
      }
      if (/(go to|open|show)?\s*(study roadmap|roadmap|study plan)/.test(lower)) {
        nav?.('tutor', 'roadmap');
        feedback('Opened Study Roadmaps.');
        return;
      }
      if (/(go to|open|show)?\s*(audio lesson|podcast|listen)/.test(lower)) {
        nav?.('tutor', 'audio');
        feedback('Opened Audio Story Coach.');
        return;
      }
      if (/(go to|open|show)?\s*(shorts|tiktok|feed|reels)/.test(lower)) {
        nav?.('tutor', 'shorts');
        feedback('Opened Study Shorts Feed.');
        return;
      }
      if (/(go to|open|show)?\s*(tutor|study sets|flashcards|quiz|study studio)/.test(lower)) {
        nav?.('tutor', 'studysets');
        feedback('Opened Study Studio.');
        return;
      }
      if (/(go to|open|show)?\s*(visual lab|3d|hologram|anatomy|code preview)/.test(lower)) {
        nav?.('studio');
        feedback('Opened 3D and Code Lab.');
        return;
      }
      if (/(go to|open|show)?\s*(meetings|live class|zoom|google meet)/.test(lower)) {
        nav?.('meetings');
        feedback('Opened Live Meetings in Schedule.');
        return;
      }
      if (/(go to|open|show)?\s*(schedule|calendar|gmail|workspace)/.test(lower)) {
        nav?.('workspace', lower.includes('gmail') ? 'gmail' : 'schedule');
        feedback('Opened Schedule and Calendar.');
        return;
      }

      // 4. Theme, Accessibility & Tour Controls
      if (/(open|show)?\s*(theme|colors|wallpaper|firefox color|appearance)/.test(lower)) {
        setThemeEditorOpen(true);
        feedback('Opened Theme and Color Studio.');
        return;
      }
      if (/(close theme|close modal|close studio|close menu|close dialog)/.test(lower)) {
        setThemeEditorOpen(false);
        setShortcutsOpen(false);
        feedback('Closed panel.');
        return;
      }
      if (/dark mode|switch to dark|night mode/.test(lower)) {
        setColorMode('dark');
        try {
          window.localStorage.setItem('studytrack_color_mode_v3', 'dark');
        } catch {
          // ignore
        }
        feedback('Dark mode enabled.');
        return;
      }
      if (/light mode|switch to light|day mode/.test(lower)) {
        setColorMode('light');
        try {
          window.localStorage.setItem('studytrack_color_mode_v3', 'light');
        } catch {
          // ignore
        }
        feedback('Light mode enabled.');
        return;
      }
      if (/high contrast|toggle contrast/.test(lower)) {
        setHighContrast((prev) => {
          const next = !prev;
          feedback(next ? 'High contrast enabled.' : 'High contrast disabled.');
          return next;
        });
        return;
      }
      if (/larger text|bigger text|increase text|zoom in|bigger font/.test(lower)) {
        setTextScaleState((prev) => {
          const next = Number(Math.min(1.5, prev + 0.1).toFixed(2));
          try {
            window.localStorage.setItem(TEXT_SCALE_STORAGE_KEY, String(next));
          } catch {
            // ignore
          }
          feedback(`Text size set to ${Math.round(next * 100)} percent.`);
          return next;
        });
        return;
      }
      if (/smaller text|decrease text|zoom out|smaller font/.test(lower)) {
        setTextScaleState((prev) => {
          const next = Number(Math.max(0.85, prev - 0.1).toFixed(2));
          try {
            window.localStorage.setItem(TEXT_SCALE_STORAGE_KEY, String(next));
          } catch {
            // ignore
          }
          feedback(`Text size set to ${Math.round(next * 100)} percent.`);
          return next;
        });
        return;
      }
      if (/reset text|normal text|default size/.test(lower)) {
        setTextScale(1);
        feedback('Text size reset to 100 percent.');
        return;
      }
      if (/easy read|dyslexia/.test(lower)) {
        setDyslexiaFriendly((prev) => {
          const next = !prev;
          feedback(next ? 'Easy-read dyslexia spacing on.' : 'Standard spacing restored.');
          return next;
        });
        return;
      }
      if (/simple mode|focus mode|big buttons/.test(lower)) {
        setSimplifiedFocusMode((prev) => {
          const next = !prev;
          feedback(next ? 'Simplified focus mode on.' : 'Simplified focus mode off.');
          return next;
        });
        return;
      }
      if (/read page|read aloud|what is on screen/.test(lower)) {
        voiceActionsRef.current.onReadPage?.();
        setLastVoiceCommandFeedback('Reading current screen aloud.');
        return;
      }
      if (/stop speaking|stop audio|be quiet|silence/.test(lower)) {
        stopSpeaking();
        setLastVoiceCommandFeedback('Stopped audio.');
        return;
      }
      if (/guided tour|start tour|help me|walkthrough/.test(lower)) {
        voiceActionsRef.current.onStartTour?.();
        feedback('Starting interactive guided tour.');
        return;
      }
      if (/shortcuts|keyboard guide/.test(lower)) {
        setShortcutsOpen(true);
        feedback('Opened keyboard shortcuts guide.');
        return;
      }
      if (/add task|new task|new assignment/.test(lower)) {
        voiceActionsRef.current.onOpenAddModal?.();
        feedback('Opened Add Task dialog.');
        return;
      }
      if (/scroll down|page down/.test(lower)) {
        window.scrollBy({ top: Math.round(window.innerHeight * 0.65), behavior: 'smooth' });
        feedback('Scrolled down.', false);
        return;
      }
      if (/scroll up|page up/.test(lower)) {
        window.scrollBy({ top: -Math.round(window.innerHeight * 0.65), behavior: 'smooth' });
        feedback('Scrolled up.', false);
        return;
      }
      if (/top of page|scroll to top|go to top/.test(lower)) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        feedback('Scrolled to top.', false);
        return;
      }
      if (/stop listening|turn off voice|voice off/.test(lower)) {
        setVoiceNavEnabledState(false);
        voiceNavEnabledRef.current = false;
        recognitionRef.current?.stop();
        feedback('Voice navigation turned off.');
        return;
      }

      // If an editable input is focused right now, treat natural speech as dictation!
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        const el = document.activeElement;
        if (!['button', 'submit', 'checkbox', 'radio', 'file', 'color', 'range'].includes(el.type)) {
          const nextVal = el.value ? `${el.value} ${phrase}` : phrase;
          setElementValueWithReactEvents(el, nextVal);
          feedback(`Dictated: "${phrase}"`, false);
          return;
        }
      }

      setLastVoiceCommandFeedback(
        `Heard "${phrase}". Try: "Open Library", "Dark mode", "Larger text", "Read page", or "Dictate ..."`,
      );
    },
    [announce, setColorMode, setTextScale, stopSpeaking],
  );

  // Manage continuous Web Speech Recognition when voiceNavEnabled is on
  useEffect(() => {
    voiceNavEnabledRef.current = voiceNavEnabled;
    if (!voiceNavEnabled) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNavEnabledState(false);
      setLastVoiceCommandFeedback(
        'Voice navigation requires Chrome, Edge, or Safari Web Speech support.',
      );
      return;
    }

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    recognitionRef.current = rec;

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.results.length - 1; i >= 0; i--) {
        const result = event.results[i];
        const transcript = result[0]?.transcript || '';
        if (result.isFinal) {
          setVoiceTranscript(transcript.trim());
          handleVoicePhrase(transcript);
          break;
        } else {
          interim = transcript;
          setVoiceTranscript(interim.trim());
          break;
        }
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setVoiceNavEnabledState(false);
        voiceNavEnabledRef.current = false;
        setLastVoiceCommandFeedback('Microphone permission denied for voice navigation.');
      }
    };

    rec.onend = () => {
      if (voiceNavEnabledRef.current) {
        try {
          rec.start();
        } catch {
          // ignore restart race
        }
      }
    };

    try {
      rec.start();
      setLastVoiceCommandFeedback(
        'Listening for commands ("Open Tutor", "Dark mode", "Larger text", "Dictate ...")',
      );
    } catch {
      setVoiceNavEnabledState(false);
    }

    return () => {
      try {
        rec.onend = null;
        rec.stop();
      } catch {
        // ignore
      }
    };
  }, [voiceNavEnabled, handleVoicePhrase]);

  const setVoiceNavEnabled = useCallback(
    (enabled: boolean) => {
      if (enabled && !voiceNavSupported) {
        announce('Voice commands are not supported in this browser.', true);
        return;
      }
      setVoiceNavEnabledState(enabled);
      announce(
        enabled
          ? 'Hands-free voice navigation started. Say Go to Library, Dark mode, Larger text, or Dictate.'
          : 'Voice navigation stopped.',
        talkBackEnabled,
      );
    },
    [announce, talkBackEnabled, voiceNavSupported],
  );

  // One-shot dictation into currently focused input/textarea
  const triggerVoiceInputForFocused = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      announce('Voice typing is not supported in this browser.', true);
      return;
    }
    const target =
      (document.activeElement instanceof HTMLInputElement ||
      document.activeElement instanceof HTMLTextAreaElement
        ? document.activeElement
        : lastFocusedInputRef.current) ||
      (document.querySelector('#main-content input[type="text"], #main-content input[type="search"], #main-content textarea') as
        | HTMLInputElement
        | HTMLTextAreaElement
        | null);

    if (!target) {
      announce('Select or tap any text box first to use voice input.', true);
      return;
    }
    target.focus();

    const rec = new Ctor();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-US';
    setVoiceDictationActive(true);

    rec.onresult = (event) => {
      const result = event.results[0]?.[0]?.transcript?.trim();
      if (result) {
        const nextVal = target.value ? `${target.value} ${result}` : result;
        setElementValueWithReactEvents(target, nextVal);
        setLastVoiceCommandFeedback(`Voice typed: "${result}"`);
      }
    };
    rec.onerror = () => setVoiceDictationActive(false);
    rec.onend = () => setVoiceDictationActive(false);

    try {
      rec.start();
    } catch {
      setVoiceDictationActive(false);
    }
  }, [announce]);

  // Apply root classes, text scaling, fonts, and Firefox Color WCAG CSS variables
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('wcag-high-contrast', highContrast);
    root.classList.toggle('wcag-large-text', largeText);
    root.classList.toggle('wcag-dyslexia-mode', dyslexiaFriendly);
    root.classList.toggle('wcag-focus-mode', simplifiedFocusMode);
    root.classList.toggle('wcag-reduced-motion', reducedMotion);
    root.classList.toggle('dark', colorMode === 'dark');
    root.classList.toggle('scifi-theme', sciFiMode && !simplifiedFocusMode);

    // Smooth adjustable root font size (85% - 200% WCAG 2.2 AA)
    root.style.fontSize = `${Math.round(textScale * 100)}%`;

    try {
      window.localStorage.setItem('studytrack_dyslexia_mode', dyslexiaFriendly ? '1' : '0');
      window.localStorage.setItem('studytrack_focus_mode', simplifiedFocusMode ? '1' : '0');
      window.localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, reducedMotion ? '1' : '0');
    } catch {
      // ignore storage failure
    }

    root.dataset.themeFamily = themeConfig.family ?? familyForPreset(themeConfig.presetId);
    root.style.colorScheme = colorMode;
    root.dataset.surfaceStyle = themeConfig.surfaceStyle;
    root.dataset.goldAccents = themeConfig.metallicGoldAccents ? 'on' : 'off';
    root.dataset.fontTheme = themeConfig.fontTheme || 'modern';
    root.dataset.iconPack = themeConfig.iconPack || 'lucide_neon';
    root.dataset.customPalette = themeConfig.customPaletteEnabled ? 'on' : 'off';

    const surfaceHex = themeConfig.surfaceColor || (colorMode === 'dark' ? '#0f172a' : '#ffffff');
    const safeTextHex = themeConfig.enforceWcagContrast
      ? autoFixTextContrast(surfaceHex, themeConfig.textColor || '#f8fafc', 7.0)
      : themeConfig.textColor || (colorMode === 'dark' ? '#f8fafc' : '#0f172a');
    const safeAccentHex = themeConfig.enforceWcagContrast
      ? ensureAccentContrast(surfaceHex, themeConfig.accentColor || themeConfig.neonPrimary, 4.5)
      : themeConfig.accentColor || themeConfig.neonPrimary;

    root.style.setProperty('--theme-neon-1', themeConfig.neonPrimary);
    root.style.setProperty('--theme-neon-2', themeConfig.neonSecondary);
    root.style.setProperty('--theme-neon-1-rgb', hexToRgbTriplet(themeConfig.neonPrimary, '34, 211, 238'));
    root.style.setProperty('--theme-neon-2-rgb', hexToRgbTriplet(themeConfig.neonSecondary, '168, 85, 247'));
    root.style.setProperty('--theme-glass-blur', `${themeConfig.glassBlurPx}px`);
    root.style.setProperty('--theme-glass-opacity', String(themeConfig.glassOpacity));
    root.style.setProperty('--theme-solid-bg', themeConfig.solidColor);

    root.style.setProperty('--theme-surface-bg', surfaceHex);
    root.style.setProperty('--theme-surface-rgb', hexToRgbTriplet(surfaceHex, '15, 23, 42'));
    root.style.setProperty('--theme-text-color', safeTextHex);
    root.style.setProperty('--theme-accent-color', safeAccentHex);
    root.style.setProperty('--theme-accent-rgb', hexToRgbTriplet(safeAccentHex, '34, 211, 238'));
  }, [
    colorMode,
    dyslexiaFriendly,
    highContrast,
    largeText,
    reducedMotion,
    sciFiMode,
    simplifiedFocusMode,
    textScale,
    themeConfig,
  ]);

  // TalkBack focus reader
  useEffect(() => {
    if (!talkBackEnabled) return;

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.dataset.skipTalkback === 'true') return;

      const label = extractAccessibleElementLabel(target);
      const role = target.getAttribute('role');
      const isTab = role === 'tab';
      const isSelected =
        target.getAttribute('aria-selected') === 'true' ||
        target.getAttribute('aria-current') === 'page';
      const prefix = isTab ? (isSelected ? 'Selected tab: ' : 'Tab: ') : '';
      const spoken = `${prefix}${label}`;
      setLiveAnnouncement(spoken);
      speakWithBrowser(spoken, true);
    };

    document.addEventListener('focusin', handleFocusIn);
    return () => document.removeEventListener('focusin', handleFocusIn);
  }, [talkBackEnabled, speakWithBrowser]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;

      if (event.key === '?' && event.shiftKey && !inEditable) {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (event.altKey && event.key.toLowerCase() === 't') {
        event.preventDefault();
        setTalkBackEnabled(!talkBackEnabled);
      } else if (event.altKey && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        toggleColorMode();
      } else if (event.altKey && event.key.toLowerCase() === 'c') {
        event.preventDefault();
        setHighContrast((prev) => {
          const next = !prev;
          announce(next ? 'High contrast mode on.' : 'High contrast mode off.');
          return next;
        });
      } else if (event.altKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        setVoiceNavEnabled(!voiceNavEnabled);
      } else if (event.altKey && event.key.toLowerCase() === 'm') {
        event.preventDefault();
        triggerVoiceInputForFocused();
      } else if (event.altKey && (event.key === '=' || event.key === '+')) {
        event.preventDefault();
        setTextScale(textScale + 0.05);
      } else if (event.altKey && event.key === '-') {
        event.preventDefault();
        setTextScale(textScale - 0.05);
      } else if (event.key === 'Escape') {
        if (themeEditorOpen) {
          setThemeEditorOpen(false);
        } else if (shortcutsOpen) {
          setShortcutsOpen(false);
        } else if (isSpeaking) {
          stopSpeaking();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    announce,
    isSpeaking,
    setTalkBackEnabled,
    setTextScale,
    setVoiceNavEnabled,
    shortcutsOpen,
    stopSpeaking,
    talkBackEnabled,
    textScale,
    themeEditorOpen,
    toggleColorMode,
    triggerVoiceInputForFocused,
    voiceNavEnabled,
  ]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, [stopSpeaking]);

  const applyAccessibilityProfile = useCallback(
    (profile: 'easy_read' | 'hands_free' | 'high_visibility') => {
      if (profile === 'easy_read') {
        setDyslexiaFriendly(true);
        setReducedMotion(true);
        updateThemeConfig({ fontTheme: 'lexend_clear' });
        announce('Easy-Read dyslexia profile enabled.');
      } else if (profile === 'hands_free') {
        setTalkBackEnabled(true);
        if (voiceNavSupported) {
          setVoiceNavEnabled(true);
        }
        announce('Hands-Free voice navigation and TalkBack enabled.');
      } else if (profile === 'high_visibility') {
        setHighContrast(true);
        setTextScale(1.25);
        announce('High Visibility contrast and 125 percent text size enabled.');
      }
    },
    [
      announce,
      setTalkBackEnabled,
      setTextScale,
      setVoiceNavEnabled,
      updateThemeConfig,
      voiceNavSupported,
    ],
  );

  return (
    <AccessibilityContext.Provider
      value={{
        talkBackEnabled,
        setTalkBackEnabled,
        highContrast,
        setHighContrast,
        largeText,
        setLargeText,
        textScale,
        setTextScale,
        dyslexiaFriendly,
        setDyslexiaFriendly,
        simplifiedFocusMode,
        setSimplifiedFocusMode,
        reducedMotion,
        setReducedMotion,
        colorMode,
        setColorMode,
        toggleColorMode,
        sciFiMode,
        setSciFiMode,
        customCursorEnabled,
        setCustomCursorEnabled,
        themeConfig,
        updateThemeConfig,
        applyThemePreset,
        resetThemeConfig,
        savedCustomThemes,
        saveCustomTheme,
        applyCustomTheme,
        deleteCustomTheme,
        importCustomTheme,
        themeEditorOpen,
        setThemeEditorOpen,
        speechRate,
        setSpeechRate,
        isSpeaking,
        ttsLoading,
        liveAnnouncement,
        announce,
        speak,
        stopSpeaking,
        shortcutsOpen,
        setShortcutsOpen,
        voiceNavSupported,
        voiceNavEnabled,
        setVoiceNavEnabled,
        voiceDictationActive,
        triggerVoiceInputForFocused,
        voiceTranscript,
        lastVoiceCommandFeedback,
        registerVoiceActions,
        hydrateAccessibilityPreferences,
        applyAccessibilityProfile,
      }}
    >
      {children}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used inside AccessibilityProvider');
  }
  return ctx;
}
