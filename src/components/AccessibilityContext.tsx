import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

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
export type ThemeFontStyle = 'modern' | 'electric_blue' | 'notebook_hand' | 'cyber_mono';
export type IconPackStyle = 'lucide_neon' | 'emoji_playful' | 'minimal_mono';

export interface ThemeConfig {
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
}

export interface ThemePresetDefinition {
  id: string;
  name: string;
  tagline: string;
  colorMode: 'light' | 'dark';
  config: Omit<ThemeConfig, 'presetId'>;
}

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'obsidian_gold',
    name: 'Obsidian Gold Neon',
    tagline: 'Deep obsidian, cyan glow & metallic gold accents',
    colorMode: 'dark',
    config: {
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
      metallicGoldAccents: true,
      cyberGridOverlay: true,
      cursorParticleStyle: 'neon_sparks',
      cursorParticleDensity: 6,
      fontTheme: 'modern',
      iconPack: 'lucide_neon',
      customIcons: {},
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
      glassOpacity: 0.88,
      neonPrimary: '#0077ff',
      neonSecondary: '#ef4444',
      metallicGoldAccents: false,
      cyberGridOverlay: false,
      cursorParticleStyle: 'off',
      cursorParticleDensity: 4,
      fontTheme: 'notebook_hand',
      iconPack: 'emoji_playful',
      customIcons: {},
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
      glassOpacity: 0.68,
      neonPrimary: '#fb923c',
      neonSecondary: '#22d3ee',
      metallicGoldAccents: true,
      cyberGridOverlay: false,
      cursorParticleStyle: 'gold_shimmer',
      cursorParticleDensity: 7,
      fontTheme: 'modern',
      iconPack: 'lucide_neon',
      customIcons: {},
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
    },
  },
  {
    id: 'gold_marble_luxe',
    name: 'Black Gold Marble',
    tagline: 'Architectural dark marble backdrop with gold foil trim',
    colorMode: 'dark',
    config: {
      backgroundMode: 'image',
      solidColor: '#070709',
      gradientColor1: '#070709',
      gradientColor2: '#14110b',
      gradientColor3: '#09090b',
      gradientAngle: 135,
      animatedGradient: false,
      backgroundImageUrl: '/assets/aistudio/Screenshot_20261122_192803_Pinterest_8fb94faf.png',
      backgroundVideoUrl: '',
      backgroundDimOpacity: 0.68,
      backgroundBlurPx: 4,
      surfaceStyle: 'glass',
      glassBlurPx: 18,
      glassOpacity: 0.78,
      neonPrimary: '#fbbf24',
      neonSecondary: '#38bdf8',
      metallicGoldAccents: true,
      cyberGridOverlay: false,
      cursorParticleStyle: 'gold_shimmer',
      cursorParticleDensity: 6,
      fontTheme: 'modern',
      iconPack: 'lucide_neon',
      customIcons: {},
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
      glassOpacity: 0.86,
      neonPrimary: '#0284c7',
      neonSecondary: '#7c3aed',
      metallicGoldAccents: true,
      cyberGridOverlay: false,
      cursorParticleStyle: 'gold_shimmer',
      cursorParticleDensity: 5,
      fontTheme: 'modern',
      iconPack: 'lucide_neon',
      customIcons: {},
    },
  },
];

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  presetId: THEME_PRESETS[0].id,
  ...THEME_PRESETS[0].config,
};

const THEME_STORAGE_KEY = 'studytrack_theme_config_v2';

function loadSavedThemeConfig(): ThemeConfig {
  if (typeof window === 'undefined') return DEFAULT_THEME_CONFIG;
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ThemeConfig>;
    return {
      ...DEFAULT_THEME_CONFIG,
      ...parsed,
      customIcons:
        parsed.customIcons && typeof parsed.customIcons === 'object' ? parsed.customIcons : {},
    };
  } catch {
    return DEFAULT_THEME_CONFIG;
  }
}

interface AccessibilityContextValue {
  talkBackEnabled: boolean;
  setTalkBackEnabled: (enabled: boolean) => void;
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  largeText: boolean;
  setLargeText: (enabled: boolean) => void;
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

function hexToRgbTriplet(hex: string, fallback: string): string {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `${r}, ${g}, ${b}`;
  }
  return fallback;
}

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [talkBackEnabled, setTalkBackEnabledState] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [colorMode, setColorMode] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem('studytrack_color_mode_v2');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [sciFiMode, setSciFiMode] = useState(true);
  const [customCursorEnabled, setCustomCursorEnabled] = useState(true);
  const [themeConfig, setThemeConfig] = useState<ThemeConfig>(loadSavedThemeConfig);
  const [themeEditorOpen, setThemeEditorOpen] = useState(false);
  const [speechRate, setSpeechRate] = useState(1);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const updateThemeConfig = useCallback((partial: Partial<ThemeConfig>) => {
    setThemeConfig((prev) => {
      const next: ThemeConfig = {
        ...prev,
        ...partial,
        presetId: partial.presetId ?? 'custom',
      };
      try {
        // Avoid blowing localStorage quota with huge blob/data URLs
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
      return next;
    });
  }, []);

  const applyThemePreset = useCallback((presetId: string) => {
    const found = THEME_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setColorMode(found.colorMode);
    setSciFiMode(true);
    try {
      window.localStorage.setItem('studytrack_color_mode_v2', found.colorMode);
    } catch {
      // ignore
    }
    const next: ThemeConfig = { presetId: found.id, ...found.config };
    setThemeConfig(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const resetThemeConfig = useCallback(() => {
    applyThemePreset(THEME_PRESETS[0].id);
  }, [applyThemePreset]);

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

  const toggleColorMode = useCallback(() => {
    setColorMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem('studytrack_color_mode_v2', next);
      } catch {
        // ignore
      }
      announce(next === 'dark' ? 'Dark sci-fi mode enabled.' : 'Light mode enabled.');
      return next;
    });
  }, [announce]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('wcag-high-contrast', highContrast);
    root.classList.toggle('wcag-large-text', largeText);
    root.classList.toggle('dark', colorMode === 'dark');
    root.classList.toggle('scifi-theme', sciFiMode);
    root.dataset.surfaceStyle = themeConfig.surfaceStyle;
    root.dataset.goldAccents = themeConfig.metallicGoldAccents ? 'on' : 'off';
    root.dataset.fontTheme = themeConfig.fontTheme || 'modern';
    root.dataset.iconPack = themeConfig.iconPack || 'lucide_neon';

    root.style.setProperty('--theme-neon-1', themeConfig.neonPrimary);
    root.style.setProperty('--theme-neon-2', themeConfig.neonSecondary);
    root.style.setProperty('--theme-neon-1-rgb', hexToRgbTriplet(themeConfig.neonPrimary, '34, 211, 238'));
    root.style.setProperty('--theme-neon-2-rgb', hexToRgbTriplet(themeConfig.neonSecondary, '168, 85, 247'));
    root.style.setProperty('--theme-glass-blur', `${themeConfig.glassBlurPx}px`);
    root.style.setProperty('--theme-glass-opacity', String(themeConfig.glassOpacity));
    root.style.setProperty('--theme-solid-bg', themeConfig.solidColor);
  }, [colorMode, highContrast, largeText, sciFiMode, themeConfig]);

  useEffect(() => {
    if (!talkBackEnabled) return;

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.dataset.skipTalkback === 'true') return;

      const label = extractAccessibleElementLabel(target);
      const role = target.getAttribute('role');
      const isTab = role === 'tab';
      const isSelected = target.getAttribute('aria-selected') === 'true' || target.getAttribute('aria-current') === 'page';
      const prefix = isTab ? (isSelected ? 'Selected tab: ' : 'Tab: ') : '';
      const spoken = `${prefix}${label}`;
      setLiveAnnouncement(spoken);
      speakWithBrowser(spoken, true);
    };

    document.addEventListener('focusin', handleFocusIn);
    return () => document.removeEventListener('focusin', handleFocusIn);
  }, [talkBackEnabled, speakWithBrowser]);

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
    shortcutsOpen,
    stopSpeaking,
    talkBackEnabled,
    themeEditorOpen,
    toggleColorMode,
  ]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, [stopSpeaking]);

  return (
    <AccessibilityContext.Provider
      value={{
        talkBackEnabled,
        setTalkBackEnabled,
        highContrast,
        setHighContrast,
        largeText,
        setLargeText,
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
