import type { ReactNode } from 'react';
import {
  Atom,
  BookOpen,
  Box,
  Brain,
  CalendarClock,
  CheckSquare,
  Code2,
  Compass,
  Cpu,
  Flame,
  FolderOpen,
  GraduationCap,
  Home,
  LayoutDashboard,
  Palette,
  Rocket,
  Sparkles,
  Star,
  Video,
  Zap,
} from 'lucide-react';
import { useAccessibility } from '../components/AccessibilityContext';

export type EditableIconSlot =
  | 'overview'
  | 'classwork'
  | 'library'
  | 'tutor'
  | 'studio'
  | 'meetings'
  | 'workspace'
  | 'theme';

export const EDITABLE_ICON_SLOTS: Array<{ id: EditableIconSlot; label: string }> = [
  { id: 'overview', label: 'Home / Overview' },
  { id: 'classwork', label: 'Classwork Tasks' },
  { id: 'library', label: 'Study Library' },
  { id: 'tutor', label: 'Tutor & Study Sets' },
  { id: 'studio', label: '3D Visual Lab' },
  { id: 'meetings', label: 'Live Meetings' },
  { id: 'workspace', label: 'Workspace & Cal' },
  { id: 'theme', label: 'Theme Studio' },
];

export const LUCIDE_ICON_CHOICES: Array<{ key: string; label: string; render: (cls: string) => ReactNode }> = [
  { key: 'lucide:home', label: 'Home', render: (c) => <Home className={c} /> },
  { key: 'lucide:dashboard', label: 'Dashboard', render: (c) => <LayoutDashboard className={c} /> },
  { key: 'lucide:check', label: 'Tasks', render: (c) => <CheckSquare className={c} /> },
  { key: 'lucide:book', label: 'Book', render: (c) => <BookOpen className={c} /> },
  { key: 'lucide:folder', label: 'Folder', render: (c) => <FolderOpen className={c} /> },
  { key: 'lucide:brain', label: 'Brain', render: (c) => <Brain className={c} /> },
  { key: 'lucide:grad', label: 'Academy', render: (c) => <GraduationCap className={c} /> },
  { key: 'lucide:box', label: '3D Cube', render: (c) => <Box className={c} /> },
  { key: 'lucide:atom', label: 'Atom', render: (c) => <Atom className={c} /> },
  { key: 'lucide:video', label: 'Meeting', render: (c) => <Video className={c} /> },
  { key: 'lucide:calendar', label: 'Schedule', render: (c) => <CalendarClock className={c} /> },
  { key: 'lucide:palette', label: 'Palette', render: (c) => <Palette className={c} /> },
  { key: 'lucide:code', label: 'Code', render: (c) => <Code2 className={c} /> },
  { key: 'lucide:cpu', label: 'AI Core', render: (c) => <Cpu className={c} /> },
  { key: 'lucide:rocket', label: 'Rocket', render: (c) => <Rocket className={c} /> },
  { key: 'lucide:zap', label: 'Electric', render: (c) => <Zap className={c} /> },
  { key: 'lucide:sparkles', label: 'Spark', render: (c) => <Sparkles className={c} /> },
  { key: 'lucide:flame', label: 'Focus', render: (c) => <Flame className={c} /> },
  { key: 'lucide:star', label: 'Star', render: (c) => <Star className={c} /> },
  { key: 'lucide:compass', label: 'Compass', render: (c) => <Compass className={c} /> },
];

export const EMOJI_ICON_CHOICES: string[] = [
  '🏠',
  '📚',
  '📦',
  '🧠',
  '🎥',
  '📅',
  '🧊',
  '🎨',
  '⚡',
  '🚀',
  '📝',
  '💻',
  '🔬',
  '🎯',
  '✨',
  '🔥',
];

const DEFAULT_LUCIDE_BY_SLOT: Record<EditableIconSlot, string> = {
  overview: 'lucide:home',
  classwork: 'lucide:check',
  library: 'lucide:book',
  tutor: 'lucide:brain',
  studio: 'lucide:box',
  meetings: 'lucide:video',
  workspace: 'lucide:calendar',
  theme: 'lucide:palette',
};

const PLAYFUL_EMOJI_BY_SLOT: Record<EditableIconSlot, string> = {
  overview: '🏠',
  classwork: '📝',
  library: '📦',
  tutor: '🧠',
  studio: '🧊',
  meetings: '🎥',
  workspace: '📅',
  theme: '🎨',
};

export function AppIcon({
  slot,
  className = 'w-4 h-4',
}: {
  slot: EditableIconSlot;
  className?: string;
}) {
  const { themeConfig } = useAccessibility();
  const customValue = themeConfig.customIcons?.[slot];

  if (customValue) {
    if (customValue.startsWith('lucide:')) {
      const found = LUCIDE_ICON_CHOICES.find((c) => c.key === customValue);
      if (found) return <>{found.render(className)}</>;
    }
    return (
      <span aria-hidden="true" className="inline-flex items-center justify-center leading-none text-sm">
        {customValue}
      </span>
    );
  }

  if (themeConfig.iconPack === 'emoji_playful') {
    return (
      <span aria-hidden="true" className="inline-flex items-center justify-center leading-none text-sm">
        {PLAYFUL_EMOJI_BY_SLOT[slot]}
      </span>
    );
  }

  const defaultKey = DEFAULT_LUCIDE_BY_SLOT[slot];
  const found = LUCIDE_ICON_CHOICES.find((c) => c.key === defaultKey);
  return <>{found ? found.render(className) : <Sparkles className={className} />}</>;
}
