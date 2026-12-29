import type { UserStudyPreferences } from '../types';

export const USER_PREFS_STORAGE_KEY = 'studytrack_user_prefs_v2';

export const DEFAULT_USER_PREFERENCES: UserStudyPreferences = {
  shortsVibe: 'hype_mc',
  shortsAutoSpeak: false,
  shortsAutoAdvance: false,
  shortsFilterKind: 'all',
  shortsCourseCode: 'ALL',
  shortsLikedIds: [],
  shortsSavedIds: [],
  quizMasteryUntil100: true,
  colorMode: 'light',
  themePresetId: 'ivory_gold_editorial',
  fontTheme: 'modern',
  textScale: 1,
  speechRate: 1,
  dyslexiaFriendly: false,
  highContrast: false,
  simplifiedFocusMode: false,
  reducedMotion: false,
  powerToolsEnabled: false,
  firstWinCompleted: false,
  preferredLearningVibe: 'visual',
};

export function sanitizeUserPreferences(
  input?: Partial<UserStudyPreferences> | null,
): UserStudyPreferences {
  const src = input || {};
  const validVibe =
    src.shortsVibe === 'juicy_gossip' ||
    src.shortsVibe === 'sports_cast' ||
    src.shortsVibe === 'rapid_exam' ||
    src.shortsVibe === 'visual_story'
      ? src.shortsVibe
      : 'hype_mc';

  const validLearningVibe =
    src.preferredLearningVibe === 'auditory' ||
    src.preferredLearningVibe === 'hands_on' ||
    src.preferredLearningVibe === 'reading'
      ? src.preferredLearningVibe
      : 'visual';

  return {
    shortsVibe: validVibe,
    shortsAutoSpeak: Boolean(src.shortsAutoSpeak),
    shortsAutoAdvance: Boolean(src.shortsAutoAdvance),
    shortsFilterKind: String(src.shortsFilterKind || 'all').slice(0, 40) || 'all',
    shortsCourseCode: String(src.shortsCourseCode || 'ALL').slice(0, 24) || 'ALL',
    shortsLikedIds: Array.isArray(src.shortsLikedIds)
      ? Array.from(new Set(src.shortsLikedIds.map(String))).slice(0, 120)
      : [],
    shortsSavedIds: Array.isArray(src.shortsSavedIds)
      ? Array.from(new Set(src.shortsSavedIds.map(String))).slice(0, 120)
      : [],
    quizMasteryUntil100: src.quizMasteryUntil100 !== false,
    colorMode: src.colorMode === 'dark' ? 'dark' : 'light',
    themePresetId: String(src.themePresetId || 'ivory_gold_editorial').slice(0, 80) || 'ivory_gold_editorial',
    fontTheme: String(src.fontTheme || 'modern').slice(0, 40) || 'modern',
    textScale: Math.max(0.85, Math.min(2.0, Number(src.textScale) || 1)),
    speechRate: Math.max(0.75, Math.min(2.0, Number(src.speechRate) || 1)),
    dyslexiaFriendly: Boolean(src.dyslexiaFriendly),
    highContrast: Boolean(src.highContrast),
    simplifiedFocusMode: Boolean(src.simplifiedFocusMode),
    reducedMotion: Boolean(src.reducedMotion),
    powerToolsEnabled: Boolean(src.powerToolsEnabled),
    firstWinCompleted: Boolean(src.firstWinCompleted),
    preferredLearningVibe: validLearningVibe,
  };
}

export function loadCachedUserPreferences(): UserStudyPreferences {
  if (typeof window === 'undefined') return DEFAULT_USER_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(USER_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PREFERENCES;
    return sanitizeUserPreferences(JSON.parse(raw) as Partial<UserStudyPreferences>);
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export function saveCachedUserPreferences(prefs: UserStudyPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(USER_PREFS_STORAGE_KEY, JSON.stringify(sanitizeUserPreferences(prefs)));
  } catch {
    // Ignore localStorage quota issues
  }
}

export function serializePrefsComparable(prefs: UserStudyPreferences): string {
  const s = sanitizeUserPreferences(prefs);
  return JSON.stringify({
    ...s,
    shortsLikedIds: [...s.shortsLikedIds].sort(),
    shortsSavedIds: [...s.shortsSavedIds].sort(),
  });
}
