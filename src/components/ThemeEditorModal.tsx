import { useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  MousePointer2,
  Palette,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  Type as TypeIcon,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  THEME_PRESETS,
  type CursorParticleStyle,
  type IconPackStyle,
  type ThemeBackgroundMode,
  type ThemeFontStyle,
  type ThemeSurfaceStyle,
  useAccessibility,
} from './AccessibilityContext';
import {
  AppIcon,
  EDITABLE_ICON_SLOTS,
  EMOJI_ICON_CHOICES,
  LUCIDE_ICON_CHOICES,
  type EditableIconSlot,
} from '../lib/customIcons';
import {
  autoFixTextContrast,
  ensureAccentContrast,
  getContrastRatio,
  getWcagGrade,
} from '../lib/themeContrast';

const CURATED_GRADIENTS: Array<{
  label: string;
  c1: string;
  c2: string;
  c3: string;
  angle: number;
}> = [
  { label: 'Obsidian Cyber', c1: '#040712', c2: '#0b1430', c3: '#18102b', angle: 135 },
  { label: 'Aurora Sunset', c1: '#1c1033', c2: '#0f2847', c3: '#4a183b', angle: 125 },
  { label: 'Neon Emerald Void', c1: '#031214', c2: '#082c36', c3: '#091124', angle: 150 },
  { label: 'Gold Noir', c1: '#070709', c2: '#1a1408', c3: '#090b12', angle: 140 },
  { label: 'Hyper Violet', c1: '#0c051a', c2: '#1f0b3d', c3: '#071b2e', angle: 130 },
  { label: 'Airy Light Glass', c1: '#f8fafc', c2: '#e0f2fe', c3: '#fef3c7', angle: 135 },
];

const CURATED_WALLPAPERS: Array<{ label: string; url: string }> = [
  {
    label: 'Black & Gold Marble',
    url: '/assets/aistudio/Screenshot_20261122_192803_Pinterest_8fb94faf.png',
  },
  {
    label: 'Manifesto Prism Orb',
    url: '/assets/aistudio/Screenshot_20261122_193056_Pinterest_91c97630.png',
  },
  {
    label: 'Aurora Edge Glass',
    url: '/assets/aistudio/Screenshot_20261122_193011_Pinterest_5d10dd6f.png',
  },
  {
    label: 'Futuristic Holo Collage',
    url: '/assets/aistudio/Screenshot_20261122_193121_Pinterest_4a7f89d5.png',
  },
  {
    label: 'Warm Sand Editorial',
    url: '/assets/aistudio/Screenshot_20261122_192924_Pinterest_e5c106f4.png',
  },
];

export function ThemeEditorModal() {
  const {
    themeEditorOpen,
    setThemeEditorOpen,
    themeConfig,
    updateThemeConfig,
    applyThemePreset,
    resetThemeConfig,
    savedCustomThemes,
    saveCustomTheme,
    applyCustomTheme,
    deleteCustomTheme,
    importCustomTheme,
    colorMode,
    setColorMode,
    sciFiMode,
    setSciFiMode,
    customCursorEnabled,
    setCustomCursorEnabled,
    textScale,
    setTextScale,
    reducedMotion,
    setReducedMotion,
    announce,
  } = useAccessibility();

  const [imageUrlDraft, setImageUrlDraft] = useState(themeConfig.backgroundImageUrl);
  const [videoUrlDraft, setVideoUrlDraft] = useState(themeConfig.backgroundVideoUrl);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [selectedIconSlot, setSelectedIconSlot] = useState<EditableIconSlot>('overview');
  const [customSymbolInput, setCustomSymbolInput] = useState('');
  const [customThemeName, setCustomThemeName] = useState('');
  const [importJsonText, setImportJsonText] = useState('');
  const [showImportBox, setShowImportBox] = useState(false);
  const [showOptionalFx, setShowOptionalFx] = useState(false);
  const [studioStatus, setStudioStatus] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const activeVideoBlobRef = useRef<string | null>(null);

  if (!themeEditorOpen) return null;

  const surfaceHex = themeConfig.surfaceColor || (colorMode === 'dark' ? '#0f172a' : '#ffffff');
  const textHex = themeConfig.textColor || (colorMode === 'dark' ? '#f8fafc' : '#0f172a');
  const accentHex = themeConfig.accentColor || themeConfig.neonPrimary;

  const textRatio = getContrastRatio(surfaceHex, textHex);
  const accentRatio = getContrastRatio(surfaceHex, accentHex);
  const textGrade = getWcagGrade(textRatio);
  const accentGrade = getWcagGrade(accentRatio);

  const handleAutoFixWcag = () => {
    const fixedText = autoFixTextContrast(surfaceHex, textHex, 7.0);
    const fixedAccent = ensureAccentContrast(surfaceHex, accentHex, 4.5);
    updateThemeConfig({
      customPaletteEnabled: true,
      textColor: fixedText,
      accentColor: fixedAccent,
      neonPrimary: fixedAccent,
      enforceWcagContrast: true,
    });
    setStudioStatus('Adjusted text and accent colors to meet WCAG AAA / AA contrast.');
    announce('Theme colors adjusted to meet WCAG accessible contrast.');
  };

  const handleSaveCustomTheme = () => {
    const saved = saveCustomTheme(customThemeName);
    setCustomThemeName('');
    setStudioStatus(`Saved custom theme "${saved.name}".`);
    announce(`Saved custom theme ${saved.name}.`);
  };

  const handleCopyThemeJson = async () => {
    const payload = JSON.stringify(
      {
        name: customThemeName.trim() || 'My StudyTrack WCAG Theme',
        colorMode,
        config: themeConfig,
      },
      null,
      2,
    );
    try {
      await navigator.clipboard.writeText(payload);
      setStudioStatus('Copied your theme JSON to clipboard! Share or back it up anywhere.');
    } catch {
      setImportJsonText(payload);
      setShowImportBox(true);
      setStudioStatus('Theme JSON ready below — copy or edit it directly.');
    }
  };

  const handleImageFileUpload = (file: File | undefined) => {
    if (!file) return;
    setUploadNotice(null);
    if (!file.type.startsWith('image/')) {
      setUploadNotice('Please choose an image file (.png, .jpg, .webp, .gif).');
      return;
    }

    if (file.size <= 1_400_000) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setImageUrlDraft(reader.result);
          updateThemeConfig({
            backgroundMode: 'image',
            backgroundImageUrl: reader.result,
            backgroundDimOpacity: Math.max(themeConfig.backgroundDimOpacity, 0.45),
          });
          setUploadNotice(`Applied "${file.name}" as your page background.`);
        }
      };
      reader.readAsDataURL(file);
    } else {
      const objectUrl = URL.createObjectURL(file);
      setImageUrlDraft(objectUrl);
      updateThemeConfig({
        backgroundMode: 'image',
        backgroundImageUrl: objectUrl,
        backgroundDimOpacity: Math.max(themeConfig.backgroundDimOpacity, 0.45),
      });
      setUploadNotice(`Applied "${file.name}" for this session (large image kept in memory).`);
    }
  };

  const handleVideoFileUpload = (file: File | undefined) => {
    if (!file) return;
    setUploadNotice(null);
    if (!file.type.startsWith('video/')) {
      setUploadNotice('Please choose a video file (.mp4, .webm, .mov).');
      return;
    }
    if (activeVideoBlobRef.current) {
      URL.revokeObjectURL(activeVideoBlobRef.current);
    }
    const objectUrl = URL.createObjectURL(file);
    activeVideoBlobRef.current = objectUrl;
    setVideoUrlDraft(objectUrl);
    updateThemeConfig({
      backgroundMode: 'video',
      backgroundVideoUrl: objectUrl,
      backgroundDimOpacity: Math.max(themeConfig.backgroundDimOpacity, 0.45),
    });
    setUploadNotice(`Playing "${file.name}" as your looping ambient background video.`);
  };

  const backgroundTabs: Array<{ id: ThemeBackgroundMode; label: string }> = [
    { id: 'solid', label: 'Solid' },
    { id: 'gradient', label: 'Gradient' },
    { id: 'notebook_paper', label: 'Notebook' },
    { id: 'image', label: 'Wallpaper' },
    { id: 'video', label: 'Video' },
    { id: 'ambient_canvas', label: 'Prism FX' },
  ];

  const fontOptions: Array<{
    id: ThemeFontStyle;
    label: string;
    sample: string;
    fontFamily?: string;
    badge?: string;
  }> = [
    {
      id: 'modern',
      label: 'Modern Clean',
      sample: 'StudyTrack AI',
      fontFamily: '"DM Sans", sans-serif',
    },
    {
      id: 'atkinson_easy',
      label: 'Atkinson Easy-Read',
      sample: 'Clear 0O1Il Letters',
      fontFamily: '"Atkinson Hyperlegible", sans-serif',
      badge: 'Low-Vision',
    },
    {
      id: 'lexend_clear',
      label: 'Lexend Fluency',
      sample: 'Easy Reading Flow',
      fontFamily: '"Lexend", sans-serif',
      badge: 'Dyslexia',
    },
    {
      id: 'editorial_serif',
      label: 'Editorial Serif',
      sample: 'Academic Paper',
      fontFamily: '"Merriweather", Georgia, serif',
    },
    {
      id: 'electric_blue',
      label: 'Electric Blue Orbitron',
      sample: 'STUDYTRACK AI',
      fontFamily: '"Orbitron", sans-serif',
    },
    {
      id: 'notebook_hand',
      label: 'Notebook Stationery',
      sample: 'Study Notes',
      fontFamily: '"Caveat", cursive',
    },
    {
      id: 'cyber_mono',
      label: 'Cyber Terminal Mono',
      sample: 'SYS://STUDY',
      fontFamily: '"JetBrains Mono", monospace',
    },
  ];

  const iconPackOptions: Array<{ id: IconPackStyle; label: string; desc: string }> = [
    { id: 'lucide_neon', label: 'Cyber Neon', desc: 'Crisp glowing HUD vectors' },
    { id: 'emoji_playful', label: 'Playful Emoji', desc: 'Colorful stationery icons' },
    { id: 'minimal_mono', label: 'Minimal Mono', desc: 'Clean focused monochrome' },
  ];

  const setCustomIconForSlot = (slot: EditableIconSlot, value: string) => {
    updateThemeConfig({
      customIcons: {
        ...(themeConfig.customIcons || {}),
        [slot]: value,
      },
    });
  };

  const resetAllCustomIcons = () => {
    updateThemeConfig({ customIcons: {} });
  };

  const surfaceOptions: Array<{ id: ThemeSurfaceStyle; label: string; desc: string }> = [
    { id: 'glass', label: 'Glassmorphism', desc: 'Frosted translucent panels with backdrop blur' },
    { id: 'neumorphic', label: 'Neomorphism', desc: 'Sculpted soft extruded & recessed surfaces' },
    { id: 'hybrid', label: 'Sci-Fi Hybrid', desc: 'Frosted glass depth + tactile rim highlights' },
  ];

  const particleOptions: Array<{ id: CursorParticleStyle; label: string }> = [
    { id: 'neon_sparks', label: 'Neon Sparks' },
    { id: 'orbital_stardust', label: 'Orbital Stardust' },
    { id: 'gold_shimmer', label: 'Gold Shimmer' },
    { id: 'off', label: 'Trail Off' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-studio-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) setThemeEditorOpen(false);
      }}
    >
      <div className="w-full max-w-md h-full bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border-l border-slate-200 dark:border-cyan-500/30 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-indigo-600 text-white flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="theme-studio-title"
                className="text-base font-bold text-slate-900 dark:text-white truncate"
              >
                Theme &amp; WCAG Color Studio
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Firefox Color-style builder with live WCAG AA/AAA check
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={resetThemeConfig}
              aria-label="Reset theme to default"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={() => setThemeEditorOpen(false)}
              aria-label="Close Theme Studio"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Controls */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-6">
          {/* 0. Live Firefox Color-Style WCAG Theme Creator */}
          <section className="space-y-3 p-3.5 rounded-2xl border border-cyan-500/35 bg-slate-50/80 dark:bg-slate-900/75">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800 dark:text-cyan-200 flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 text-cyan-500" />
                Firefox Color · Live WCAG Theme Creator
              </h3>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(themeConfig.customPaletteEnabled)}
                  onChange={(e) =>
                    updateThemeConfig({ customPaletteEnabled: e.target.checked })
                  }
                  aria-label="Apply custom theme palette colors across app"
                  className="accent-cyan-500 w-4 h-4"
                />
                <span>Active</span>
              </label>
            </div>

            {/* Live Miniature Card Contrast Preview */}
            <div
              className="rounded-xl p-3 border transition-colors space-y-1.5"
              style={{
                backgroundColor: surfaceHex,
                color: textHex,
                borderColor: accentHex,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold" style={{ color: textHex }}>
                  Live Card Readability Preview
                </span>
                <span
                  className="text-[10px] font-bold px-2 py-0.5 rounded"
                  style={{
                    backgroundColor: accentHex,
                    color: getContrastRatio(accentHex, '#020617') >= 4.5 ? '#020617' : '#ffffff',
                  }}
                >
                  Action Button
                </span>
              </div>
              <p className="text-[11px] leading-snug opacity-95" style={{ color: textHex }}>
                Clear perceivable contrast ensures every learner can read comfortably.{' '}
                <span className="underline font-semibold" style={{ color: accentHex }}>
                  Sample Accent Link
                </span>
              </p>
            </div>

            {/* Live WCAG 2.1 AA / AAA Ratio Badges */}
            <div className="grid grid-cols-2 gap-2">
              <div
                className={`rounded-lg px-2.5 py-2 border text-[11px] ${
                  textGrade.passesAA
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200'
                    : 'border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="inline-flex items-center gap-1">
                    {textGrade.passesAA ? (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5" />
                    )}
                    Text: {textRatio}:1
                  </span>
                  <span>{textGrade.level}</span>
                </div>
                <p className="text-[10px] opacity-85 mt-0.5">{textGrade.label}</p>
              </div>

              <div
                className={`rounded-lg px-2.5 py-2 border text-[11px] ${
                  accentGrade.passesAA
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-200'
                    : 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-200'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>Accent: {accentRatio}:1</span>
                  <span>{accentGrade.level}</span>
                </div>
                <p className="text-[10px] opacity-85 mt-0.5">{accentGrade.label}</p>
              </div>
            </div>

            {/* Color Pickers */}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs">
                <span>Card Surface</span>
                <input
                  type="color"
                  aria-label="Choose custom card surface color"
                  value={surfaceHex}
                  onChange={(e) =>
                    updateThemeConfig({
                      customPaletteEnabled: true,
                      surfaceColor: e.target.value,
                    })
                  }
                  className="w-7 h-7 rounded cursor-pointer bg-transparent"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs">
                <span>Text Color</span>
                <input
                  type="color"
                  aria-label="Choose custom text color"
                  value={textHex}
                  onChange={(e) =>
                    updateThemeConfig({
                      customPaletteEnabled: true,
                      textColor: e.target.value,
                    })
                  }
                  className="w-7 h-7 rounded cursor-pointer bg-transparent"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs">
                <span>Accent &amp; Links</span>
                <input
                  type="color"
                  aria-label="Choose custom accent color"
                  value={accentHex}
                  onChange={(e) =>
                    updateThemeConfig({
                      customPaletteEnabled: true,
                      accentColor: e.target.value,
                      neonPrimary: e.target.value,
                    })
                  }
                  className="w-7 h-7 rounded cursor-pointer bg-transparent"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs">
                <span>Page Canvas</span>
                <input
                  type="color"
                  aria-label="Choose page background color"
                  value={themeConfig.solidColor}
                  onChange={(e) =>
                    updateThemeConfig({
                      backgroundMode: 'solid',
                      solidColor: e.target.value,
                    })
                  }
                  className="w-7 h-7 rounded cursor-pointer bg-transparent"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(themeConfig.enforceWcagContrast)}
                  onChange={(e) => updateThemeConfig({ enforceWcagContrast: e.target.checked })}
                  className="accent-emerald-500 w-4 h-4"
                />
                <span>Auto-enforce WCAG readability</span>
              </label>

              {(!textGrade.passesAAA || !accentGrade.passesAA) && (
                <button
                  type="button"
                  onClick={handleAutoFixWcag}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  Auto-Fix WCAG
                </button>
              )}
            </div>

            {/* Save & Export Custom Theme */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customThemeName}
                  onChange={(e) => setCustomThemeName(e.target.value)}
                  placeholder="Name your theme (e.g. Midnight Mint)..."
                  aria-label="Name for your custom saved theme"
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSaveCustomTheme}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => void handleCopyThemeJson()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Copy className="w-3 h-3" />
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() => setShowImportBox((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-3 h-3" />
                  Import Theme
                </button>
              </div>

              {showImportBox && (
                <div className="space-y-1.5">
                  <textarea
                    rows={3}
                    value={importJsonText}
                    onChange={(e) => setImportJsonText(e.target.value)}
                    placeholder="Paste exported theme JSON here..."
                    aria-label="Paste exported theme JSON"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 text-[11px] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const res = importCustomTheme(importJsonText);
                      setStudioStatus(res.message);
                      if (res.ok) setShowImportBox(false);
                    }}
                    className="px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
                  >
                    Apply Imported Theme
                  </button>
                </div>
              )}

              {studioStatus && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">{studioStatus}</p>
              )}

              {savedCustomThemes.length > 0 && (
                <div className="space-y-1 pt-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Your Saved Themes
                  </p>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {savedCustomThemes.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      >
                        <button
                          type="button"
                          onClick={() => applyCustomTheme(item.id)}
                          className="flex items-center gap-2 text-left min-w-0 flex-1"
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-slate-400/50 shrink-0"
                            style={{ backgroundColor: item.config.accentColor || item.config.neonPrimary }}
                          />
                          <span className="text-xs font-medium truncate">{item.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCustomTheme(item.id)}
                          aria-label={`Delete saved theme ${item.name}`}
                          className="p-1 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 0B. Adjustable Text Size & Reading Comfort */}
          <section className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <TypeIcon className="w-3.5 h-3.5 text-cyan-500" />
                Adjustable Text Size ({Math.round(textScale * 100)}%)
              </h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTextScale(textScale - 0.05)}
                  aria-label="Decrease text size"
                  className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => setTextScale(1)}
                  aria-label="Reset text size to 100 percent"
                  className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  100%
                </button>
                <button
                  type="button"
                  onClick={() => setTextScale(textScale + 0.05)}
                  aria-label="Increase text size"
                  className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  A+
                </button>
              </div>
            </div>
            <input
              type="range"
              min={85}
              max={200}
              step={5}
              value={Math.round(textScale * 100)}
              onChange={(e) => setTextScale(Number(e.target.value) / 100)}
              aria-label="Adjust app text size percentage"
              className="w-full accent-cyan-500"
            />
            <label className="flex items-center justify-between text-xs cursor-pointer pt-0.5">
              <span className="text-slate-700 dark:text-slate-300">
                Reduce Motion &amp; Flashing Animations
              </span>
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
                className="accent-cyan-500 w-4 h-4"
              />
            </label>
          </section>

          {/* 1. Signature Themes + Dark / Light Mode */}
          <section className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Signature Themes
              </h3>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setColorMode('dark')}
                  className={`px-2.5 py-0.5 text-[11px] font-medium rounded-md ${
                    colorMode === 'dark'
                      ? 'bg-slate-900 dark:bg-cyan-500/25 text-white dark:text-cyan-200'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Dark
                </button>
                <button
                  type="button"
                  onClick={() => setColorMode('light')}
                  className={`px-2.5 py-0.5 text-[11px] font-medium rounded-md ${
                    colorMode === 'light'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Light
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {THEME_PRESETS.filter((p) =>
                ['ivory_gold_editorial', 'maison_noir', 'minimal_light', 'minimal_dark', 'obsidian_gold', 'nexus_light'].includes(p.id),
              ).map((preset) => {
                const selected = themeConfig.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyThemePreset(preset.id)}
                    className={`text-left p-2.5 rounded-xl border transition-all ${
                      selected
                        ? 'border-cyan-500 bg-cyan-500/10 ring-1 ring-cyan-500/40'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${preset.config.neonPrimary}, ${preset.config.neonSecondary})`,
                        }}
                      />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {preset.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                      {preset.tagline}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Optional Visual Labs & Fun FX Accordion */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <button
              type="button"
              onClick={() => setShowOptionalFx((v) => !v)}
              aria-expanded={showOptionalFx}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 hover:border-cyan-500/50 text-left transition-colors"
            >
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Optional Visual Labs &amp; Fun FX
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Extra presets, image/video wallpapers, glassmorphism sliders, fonts, icons &amp; cursor particles
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 transition-transform shrink-0 ${
                  showOptionalFx ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showOptionalFx && (
              <div className="space-y-5">
                {/* Extra Theme Presets */}
                <section className="space-y-2">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Additional Studio Presets
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {THEME_PRESETS.filter(
                      (p) => !['ivory_gold_editorial', 'maison_noir', 'minimal_light', 'minimal_dark', 'obsidian_gold', 'nexus_light'].includes(p.id),
                    ).map((preset) => {
                      const selected = themeConfig.presetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyThemePreset(preset.id)}
                          className={`text-left p-2.5 rounded-xl border transition-all ${
                            selected
                              ? 'border-cyan-500 bg-cyan-500/10 ring-1 ring-cyan-500/40'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 mb-1">
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0"
                              style={{
                                background: `linear-gradient(135deg, ${preset.config.neonPrimary}, ${preset.config.neonSecondary})`,
                              }}
                            />
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {preset.name}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                            {preset.tagline}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 2. Page Under-Layer / Wallpaper & Backdrop */}
          <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-cyan-500" />
              Wallpaper &amp; Backdrop (Color · Gradient · Image · Video)
            </h3>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              {backgroundTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => updateThemeConfig({ backgroundMode: tab.id })}
                  className={`px-2 py-1.5 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap truncate ${
                    themeConfig.backgroundMode === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-cyan-200 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {uploadNotice && (
              <p className="text-xs text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 rounded-lg px-3 py-2">
                {uploadNotice}
              </p>
            )}

            {/* Solid Color Controls */}
            {themeConfig.backgroundMode === 'solid' && (
              <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="theme-solid-color" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Under-Page Solid Color
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-slate-500">{themeConfig.solidColor}</span>
                    <input
                      id="theme-solid-color"
                      type="color"
                      value={themeConfig.solidColor}
                      onChange={(e) => updateThemeConfig({ solidColor: e.target.value })}
                      className="w-9 h-8 rounded border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['#050814', '#0b1120', '#09090b', '#130b24', '#061a1c', '#f8fafc', '#f5f1ea'].map(
                    (hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => updateThemeConfig({ solidColor: hex })}
                        aria-label={`Set solid background to ${hex}`}
                        style={{ backgroundColor: hex }}
                        className="w-7 h-7 rounded-lg border border-slate-400/50 hover:scale-105 transition-transform"
                      />
                    ),
                  )}
                </div>
              </div>
            )}

            {/* Gradient Builder Controls */}
            {themeConfig.backgroundMode === 'gradient' && (
              <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                    <span>Stop 1</span>
                    <input
                      type="color"
                      value={themeConfig.gradientColor1}
                      onChange={(e) => updateThemeConfig({ gradientColor1: e.target.value })}
                      className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                    <span>Stop 2</span>
                    <input
                      type="color"
                      value={themeConfig.gradientColor2}
                      onChange={(e) => updateThemeConfig({ gradientColor2: e.target.value })}
                      className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                    <span>Stop 3</span>
                    <input
                      type="color"
                      value={themeConfig.gradientColor3}
                      onChange={(e) => updateThemeConfig({ gradientColor3: e.target.value })}
                      className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent"
                    />
                  </label>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400">Gradient Angle</span>
                    <span className="font-mono tabular-nums">{themeConfig.gradientAngle}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    aria-label="Gradient angle"
                    value={themeConfig.gradientAngle}
                    onChange={(e) => updateThemeConfig({ gradientAngle: Number(e.target.value) })}
                    className="w-full accent-cyan-500"
                  />
                </div>

                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="text-slate-700 dark:text-slate-300">Animated Aurora Gradient Drift</span>
                  <input
                    type="checkbox"
                    checked={themeConfig.animatedGradient}
                    onChange={(e) => updateThemeConfig({ animatedGradient: e.target.checked })}
                    className="accent-cyan-500 w-4 h-4"
                  />
                </label>

                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {CURATED_GRADIENTS.map((g) => (
                    <button
                      key={g.label}
                      type="button"
                      onClick={() =>
                        updateThemeConfig({
                          gradientColor1: g.c1,
                          gradientColor2: g.c2,
                          gradientColor3: g.c3,
                          gradientAngle: g.angle,
                        })
                      }
                      style={{
                        backgroundImage: `linear-gradient(${g.angle}deg, ${g.c1}, ${g.c2}, ${g.c3})`,
                      }}
                      className="h-9 rounded-lg border border-white/20 text-[10px] font-semibold text-white drop-shadow px-1.5 truncate"
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Wallpaper Image Controls */}
            {themeConfig.backgroundMode === 'image' && (
              <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={imageUrlDraft}
                    onChange={(e) => setImageUrlDraft(e.target.value)}
                    placeholder="Paste wallpaper URL (https://... or /assets/...)"
                    aria-label="Wallpaper image URL"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateThemeConfig({
                        backgroundMode: 'image',
                        backgroundImageUrl: imageUrlDraft.trim(),
                      })
                    }
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>

                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleImageFileUpload(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border border-dashed border-cyan-500/50 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Wallpaper from Device
                </button>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <ImageIcon className="w-3 h-3" />
                    Quick Pick Wallpapers
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {CURATED_WALLPAPERS.map((wp) => {
                      const active = themeConfig.backgroundImageUrl === wp.url;
                      return (
                        <button
                          key={wp.url}
                          type="button"
                          onClick={() => {
                            setImageUrlDraft(wp.url);
                            updateThemeConfig({
                              backgroundMode: 'image',
                              backgroundImageUrl: wp.url,
                              backgroundDimOpacity: Math.max(themeConfig.backgroundDimOpacity, 0.55),
                            });
                          }}
                          className={`group relative h-14 rounded-lg overflow-hidden border transition-all ${
                            active
                              ? 'border-amber-400 ring-2 ring-amber-400/50'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          <img
                            src={wp.url}
                            alt={wp.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-1.5 py-0.5 text-[10px] font-medium text-white truncate">
                            {wp.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Background Video Controls */}
            {themeConfig.backgroundMode === 'video' && (
              <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={videoUrlDraft}
                    onChange={(e) => setVideoUrlDraft(e.target.value)}
                    placeholder="Paste direct .mp4 or .webm video URL..."
                    aria-label="Background video URL"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateThemeConfig({
                        backgroundMode: 'video',
                        backgroundVideoUrl: videoUrlDraft.trim(),
                      })
                    }
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>

                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(e) => handleVideoFileUpload(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border border-dashed border-cyan-500/50 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10"
                >
                  <Film className="w-3.5 h-3.5" />
                  Upload Looping Background Video (.mp4 / .webm)
                </button>
              </div>
            )}

            {/* Live Prism FX Info */}
            {themeConfig.backgroundMode === 'ambient_canvas' && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Real-time animated aurora prism orbs &amp; drifting starfield synced to your primary
                and secondary colors. Automatically pauses in 2G Lite or Reduced Motion mode.
              </div>
            )}

            {/* Lined Notebook Paper Info */}
            {themeConfig.backgroundMode === 'notebook_paper' && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                <p className="leading-relaxed">
                  Classic ruled notebook paper with horizontal sky-blue lines, crimson vertical
                  margin, and left 3-ring binder holes — lightweight &amp; super fast offline.
                </p>
                {colorMode === 'dark' && (
                  <button
                    type="button"
                    onClick={() => setColorMode('light')}
                    className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-semibold"
                  >
                    Switch to Bright Paper Mode
                  </button>
                )}
              </div>
            )}

            {/* Backdrop Scrim & Blur Sliders */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400">Backdrop Dim</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(themeConfig.backgroundDimOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={85}
                  aria-label="Backdrop readability dim opacity"
                  value={Math.round(themeConfig.backgroundDimOpacity * 100)}
                  onChange={(e) =>
                    updateThemeConfig({ backgroundDimOpacity: Number(e.target.value) / 100 })
                  }
                  className="w-full accent-cyan-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400">Media Blur</span>
                  <span className="font-mono tabular-nums">{themeConfig.backgroundBlurPx}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  aria-label="Wallpaper blur amount"
                  value={themeConfig.backgroundBlurPx}
                  onChange={(e) => updateThemeConfig({ backgroundBlurPx: Number(e.target.value) })}
                  className="w-full accent-cyan-500"
                />
              </div>
            </div>
          </section>

          {/* 3. Surface Architecture */}
          <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Esthetics: Glassmorphism, Neomorphism &amp; Neon
            </h3>

            <div className="grid grid-cols-3 gap-2">
              {surfaceOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSciFiMode(true);
                    updateThemeConfig({ surfaceStyle: opt.id });
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    themeConfig.surfaceStyle === opt.id
                      ? 'border-cyan-500 bg-cyan-500/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{opt.label}</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {opt.desc}
                  </p>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400">Glass Blur</span>
                  <span className="font-mono tabular-nums">{themeConfig.glassBlurPx}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={28}
                  aria-label="Card glass blur"
                  value={themeConfig.glassBlurPx}
                  onChange={(e) => updateThemeConfig({ glassBlurPx: Number(e.target.value) })}
                  className="w-full accent-cyan-500"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400">Card Opacity</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(themeConfig.glassOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={45}
                  max={96}
                  aria-label="Card opacity"
                  value={Math.round(themeConfig.glassOpacity * 100)}
                  onChange={(e) =>
                    updateThemeConfig({ glassOpacity: Number(e.target.value) / 100 })
                  }
                  className="w-full accent-cyan-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                <span className="text-xs font-medium">Primary Glow</span>
                <input
                  type="color"
                  aria-label="Primary glow color"
                  value={themeConfig.neonPrimary}
                  onChange={(e) => updateThemeConfig({ neonPrimary: e.target.value })}
                  className="w-7 h-7 rounded cursor-pointer bg-transparent"
                />
              </label>
              <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                <span className="text-xs font-medium">Secondary Glow</span>
                <input
                  type="color"
                  aria-label="Secondary glow color"
                  value={themeConfig.neonSecondary}
                  onChange={(e) => updateThemeConfig({ neonSecondary: e.target.value })}
                  className="w-7 h-7 rounded cursor-pointer bg-transparent"
                />
              </label>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="text-slate-700 dark:text-slate-300">Metallic Gold Foil Trim</span>
                <input
                  type="checkbox"
                  checked={themeConfig.metallicGoldAccents}
                  onChange={(e) => updateThemeConfig({ metallicGoldAccents: e.target.checked })}
                  className="accent-amber-400 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="text-slate-700 dark:text-slate-300">Architectural Sci-Fi HUD Grid</span>
                <input
                  type="checkbox"
                  checked={themeConfig.cyberGridOverlay}
                  onChange={(e) => updateThemeConfig({ cyberGridOverlay: e.target.checked })}
                  className="accent-cyan-500 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="text-slate-700 dark:text-slate-300">Sci-Fi Animations &amp; Glow FX</span>
                <input
                  type="checkbox"
                  checked={sciFiMode}
                  onChange={(e) => setSciFiMode(e.target.checked)}
                  className="accent-cyan-500 w-4 h-4"
                />
              </label>
            </div>
          </section>

          {/* 3B. Typography & Accessible Fonts */}
          <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <TypeIcon className="w-3.5 h-3.5 text-cyan-400" />
              Font Theme (Readable · Dyslexia · Editorial · Sci-Fi)
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {fontOptions.map((opt) => {
                const active = (themeConfig.fontTheme || 'modern') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      updateThemeConfig({
                        fontTheme: opt.id,
                        ...(opt.id === 'electric_blue' ? { neonPrimary: '#00e5ff' } : {}),
                      })
                    }
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/15 ring-1 ring-cyan-400/40'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 bg-slate-50/70 dark:bg-slate-900/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <p
                        className="text-xs font-bold truncate"
                        style={
                          opt.id === 'electric_blue'
                            ? {
                                fontFamily: opt.fontFamily,
                                color: '#00e5ff',
                              }
                            : { fontFamily: opt.fontFamily }
                        }
                      >
                        {opt.sample}
                      </p>
                      {opt.badge && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold shrink-0">
                          {opt.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {opt.label}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3C. Editable Theme Icons & Icon Pack Customizer */}
          <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Smile className="w-3.5 h-3.5 text-amber-400" />
                Editable Theme Focus Icons
              </h3>
              {Object.keys(themeConfig.customIcons || {}).length > 0 && (
                <button
                  type="button"
                  onClick={resetAllCustomIcons}
                  className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  Reset Icons
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {iconPackOptions.map((pack) => {
                const active = (themeConfig.iconPack || 'lucide_neon') === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => updateThemeConfig({ iconPack: pack.id })}
                    className={`p-2 rounded-xl border text-left transition-all ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/15'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                    }`}
                  >
                    <p className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                      {pack.label}
                    </p>
                    <p className="text-[9px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                      {pack.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                1. Pick any app section icon to customize:
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {EDITABLE_ICON_SLOTS.map((slot) => {
                  const selected = selectedIconSlot === slot.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => setSelectedIconSlot(slot.id)}
                      className={`flex flex-col items-center justify-center gap-1 p-2 rounded-lg border text-center transition-all ${
                        selected
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-700 dark:text-cyan-200'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      <AppIcon slot={slot.id} className="w-4 h-4" />
                      <span className="text-[9px] font-semibold truncate w-full">
                        {slot.label.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 pt-1">
                2. Choose new icon for{' '}
                <strong className="text-cyan-700 dark:text-cyan-300">
                  {EDITABLE_ICON_SLOTS.find((s) => s.id === selectedIconSlot)?.label}
                </strong>
                :
              </p>
              <div className="grid grid-cols-5 gap-1.5">
                {LUCIDE_ICON_CHOICES.map((choice) => {
                  const active = themeConfig.customIcons?.[selectedIconSlot] === choice.key;
                  return (
                    <button
                      key={choice.key}
                      type="button"
                      aria-label={`Set ${selectedIconSlot} icon to ${choice.label}`}
                      onClick={() => setCustomIconForSlot(selectedIconSlot, choice.key)}
                      className={`h-8 rounded-lg border flex items-center justify-center transition-colors ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/25 text-cyan-300'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-cyan-400/60'
                      }`}
                    >
                      {choice.render('w-4 h-4')}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1 pt-1">
                {EMOJI_ICON_CHOICES.map((emoji) => {
                  const active = themeConfig.customIcons?.[selectedIconSlot] === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      aria-label={`Set ${selectedIconSlot} icon to ${emoji}`}
                      onClick={() => setCustomIconForSlot(selectedIconSlot, emoji)}
                      className={`w-7 h-7 rounded-lg border flex items-center justify-center text-sm transition-transform hover:scale-110 ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/25'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950'
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-1.5 pt-1">
                <input
                  type="text"
                  maxLength={4}
                  value={customSymbolInput}
                  onChange={(e) => setCustomSymbolInput(e.target.value)}
                  placeholder="Or type any emoji / symbol..."
                  aria-label="Custom emoji or symbol for icon"
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = customSymbolInput.trim();
                    if (!clean) return;
                    setCustomIconForSlot(selectedIconSlot, clean);
                    setCustomSymbolInput('');
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white whitespace-nowrap"
                >
                  Apply
                </button>
              </div>
            </div>
          </section>

          {/* 4. Custom Particle Cursor Controls */}
          <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <MousePointer2 className="w-3.5 h-3.5 text-cyan-500" />
              Particle Movement Cursor (Desktop)
            </h3>

            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300">Enable Custom Sci-Fi Reticle Cursor</span>
              <input
                type="checkbox"
                checked={customCursorEnabled}
                onChange={(e) => setCustomCursorEnabled(e.target.checked)}
                className="accent-cyan-500 w-4 h-4"
              />
            </label>

            <div className="grid grid-cols-2 gap-1.5">
              {particleOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateThemeConfig({ cursorParticleStyle: opt.id })}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    themeConfig.cursorParticleStyle === opt.id
                      ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-200'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {themeConfig.cursorParticleStyle !== 'off' && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400">Particle Trail Density</span>
                  <span className="font-mono tabular-nums">{themeConfig.cursorParticleDensity}/10</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  aria-label="Cursor particle trail density"
                  value={themeConfig.cursorParticleDensity}
                  onChange={(e) =>
                    updateThemeConfig({ cursorParticleDensity: Number(e.target.value) })
                  }
                  className="w-full accent-cyan-500"
                />
              </div>
            )}
          </section>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Saved automatically to your browser
          </span>
          <button
            type="button"
            onClick={() => setThemeEditorOpen(false)}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-600 text-white whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
