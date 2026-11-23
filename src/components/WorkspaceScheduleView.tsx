import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  GripVertical,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { CalendarEventItem, ClassworkItem, Course } from '../types';
import { ConfirmActionModal } from './ConfirmActionModal';
import { GoogleSignInButton } from './GoogleSignInButton';

interface WorkspaceScheduleViewProps {
  googleToken: string | null;
  courses: Course[];
  tasks: ClassworkItem[];
  onConnectGoogle: () => Promise<string | null>;
  onTokenExpired: () => void;
  onUpdateTaskSchedule: (
    taskId: string,
    updates: { dueDate?: string; notes?: string; estimatedMinutes?: number },
  ) => Promise<void>;
}

interface LocalPlannedBlock {
  id: string;
  taskId: string;
  courseCode: string;
  title: string;
  dateStr: string;
  startHour: number;
  startMinute: number;
  durationMinutes: number;
  notes: string;
}

interface PendingDropState {
  kind: 'task' | 'event';
  task?: ClassworkItem;
  event?: CalendarEventItem;
  dateStr: string;
  startTime: string;
  durationMinutes: number;
  notes: string;
  syncToGoogleCalendar: boolean;
  updateFirestoreDueDate: boolean;
}

interface PendingDeleteState {
  event: CalendarEventItem;
}

const START_HOUR = 7;
const END_HOUR = 22;
const HOUR_HEIGHT_PX = 56;
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, idx) => START_HOUR + idx);

const COURSE_COLORS = [
  'bg-cyan-500/18 border-cyan-400/50 text-cyan-950 dark:text-cyan-100',
  'bg-indigo-500/18 border-indigo-400/50 text-indigo-950 dark:text-indigo-100',
  'bg-amber-500/20 border-amber-400/55 text-amber-950 dark:text-amber-100',
  'bg-emerald-500/18 border-emerald-400/50 text-emerald-950 dark:text-emerald-100',
  'bg-fuchsia-500/18 border-fuchsia-400/50 text-fuchsia-950 dark:text-fuchsia-100',
  'bg-sky-500/18 border-sky-400/50 text-sky-950 dark:text-sky-100',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseIsoDateOnly(raw: string): string | null {
  const m = String(raw || '').match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : null;
}

function getMondayOfWeek(anchor: Date): Date {
  const copy = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  const day = copy.getDay(); // 0=Sun, 1=Mon
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function formatHourLabel(hour: number): string {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${suffix}`;
}

function courseColorClass(code: string): string {
  let hash = 0;
  for (let i = 0; i < code.length; i++) {
    hash = (hash * 31 + code.charCodeAt(i)) % COURSE_COLORS.length;
  }
  return COURSE_COLORS[Math.abs(hash) % COURSE_COLORS.length];
}

function buildIsoSlot(dateStr: string, startTime: string, durationMinutes: number) {
  const [hStr, mStr] = startTime.split(':');
  const startH = Math.max(0, Math.min(23, Number(hStr) || 9));
  const startM = Math.max(0, Math.min(59, Number(mStr) || 0));
  const totalEnd = Math.min(23 * 60 + 55, startH * 60 + startM + Math.max(15, durationMinutes));
  const endH = Math.floor(totalEnd / 60);
  const endM = totalEnd % 60;
  return {
    startDateTime: `${dateStr}T${pad2(startH)}:${pad2(startM)}:00-05:00`,
    endDateTime: `${dateStr}T${pad2(endH)}:${pad2(endM)}:00-05:00`,
    startLabel: `${pad2(startH)}:${pad2(startM)}`,
    endLabel: `${pad2(endH)}:${pad2(endM)}`,
    startHour: startH,
    startMinute: startM,
  };
}

function parseEventPosition(ev: CalendarEventItem): {
  dateStr: string;
  startMinutesFromStartHour: number;
  durationMinutes: number;
  timeRangeLabel: string;
} | null {
  if (!ev.start || ev.isAllDay) return null;
  const start = new Date(ev.start);
  if (Number.isNaN(start.getTime())) return null;
  const end = ev.end ? new Date(ev.end) : new Date(start.getTime() + 60 * 60 * 1000);
  const dateStr = toDateStr(start);
  const startTotalMins = start.getHours() * 60 + start.getMinutes();
  const endTotalMins = Number.isNaN(end.getTime())
    ? startTotalMins + 60
    : Math.max(startTotalMins + 25, end.getHours() * 60 + end.getMinutes());

  const startLabel = start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const endLabel = end.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  return {
    dateStr,
    startMinutesFromStartHour: startTotalMins - START_HOUR * 60,
    durationMinutes: Math.max(30, endTotalMins - startTotalMins),
    timeRangeLabel: `${startLabel} – ${endLabel}`,
  };
}

export function WorkspaceScheduleView({
  googleToken,
  courses,
  tasks,
  onConnectGoogle,
  onTokenExpired,
  onUpdateTaskSchedule,
}: WorkspaceScheduleViewProps) {
  const [weekStart, setWeekStart] = useState<Date>(() => getMondayOfWeek(new Date()));
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters for Firestore task tray
  const [taskSearch, setTaskSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'open' | 'urgent' | 'all'>('open');

  // Drag-and-drop & interactive selection state
  const [draggingPayload, setDraggingPayload] = useState<{
    kind: 'task' | 'event';
    id: string;
  } | null>(null);
  const [hoverSlotKey, setHoverSlotKey] = useState<string | null>(null);
  const [pendingDrop, setPendingDrop] = useState<PendingDropState | null>(null);
  const [savingDrop, setSavingDrop] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventItem | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteState | null>(null);
  const [deletingEvent, setDeletingEvent] = useState(false);

  // Local planned blocks when user drags tasks before connecting Google Calendar
  const [localBlocks, setLocalBlocks] = useState<LocalPlannedBlock[]>([]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i);
      return {
        date: d,
        dateStr: toDateStr(d),
        weekdayShort: d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: d.getDate(),
        monthShort: d.toLocaleDateString('en-US', { month: 'short' }),
        isToday: toDateStr(d) === toDateStr(new Date()),
      };
    });
  }, [weekStart]);

  const weekRangeLabel = useMemo(() => {
    const first = weekDays[0];
    const last = weekDays[6];
    if (first.monthShort === last.monthShort) {
      return `${first.monthShort} ${first.dayNum} – ${last.dayNum}, ${last.date.getFullYear()}`;
    }
    return `${first.monthShort} ${first.dayNum} – ${last.monthShort} ${last.dayNum}, ${last.date.getFullYear()}`;
  }, [weekDays]);

  const fetchWeekEvents = async (tokenOverride?: string | null, anchorMonday?: Date) => {
    const token = tokenOverride ?? googleToken;
    if (!token) return;
    const base = anchorMonday ?? weekStart;
    const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, 0, 0);
    const end = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 7, 23, 59, 59);

    setLoadingEvents(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(
        `/api/calendar/events?timeMin=${encodeURIComponent(start.toISOString())}&timeMax=${encodeURIComponent(end.toISOString())}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (resp.status === 401 || resp.status === 403) {
        onTokenExpired();
        throw new Error(
          'Google Calendar session expired. Click Authorize Google Calendar to sync your weekly view.',
        );
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not load weekly Google Calendar events.');
      setEvents(Array.isArray(data.events) ? data.events : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to fetch weekly calendar events.');
    } finally {
      setLoadingEvents(false);
    }
  };

  useEffect(() => {
    if (googleToken) {
      void fetchWeekEvents(googleToken, weekStart);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleToken, weekStart]);

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (statusFilter === 'open' && t.status === 'Completed') return false;
        if (statusFilter === 'urgent' && t.status !== 'Urgent Catch-Up') return false;
        if (courseFilter !== 'ALL' && t.courseCode !== courseFilter) return false;
        if (
          q &&
          !t.title.toLowerCase().includes(q) &&
          !t.courseCode.toLowerCase().includes(q) &&
          !t.dueDate.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const da = parseIsoDateOnly(a.dueDate) || '9999-12-31';
        const db = parseIsoDateOnly(b.dueDate) || '9999-12-31';
        return da.localeCompare(db);
      });
  }, [tasks, taskSearch, courseFilter, statusFilter]);

  // Map Firestore deadlines onto each day column in the visible week
  const deadlinesByDate = useMemo(() => {
    const map = new Map<string, ClassworkItem[]>();
    for (const day of weekDays) {
      map.set(day.dateStr, []);
    }
    for (const task of tasks) {
      const iso = parseIsoDateOnly(task.dueDate);
      if (iso && map.has(iso)) {
        map.get(iso)!.push(task);
      }
    }
    return map;
  }, [tasks, weekDays]);

  const weekDeadlineCount = useMemo(() => {
    let count = 0;
    deadlinesByDate.forEach((arr) => {
      count += arr.length;
    });
    return count;
  }, [deadlinesByDate]);

  // Separate all-day vs timed Google Calendar events
  const allDayEventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const day of weekDays) map.set(day.dateStr, []);
    for (const ev of events) {
      if (ev.isAllDay) {
        const iso = parseIsoDateOnly(ev.start);
        if (iso && map.has(iso)) {
          map.get(iso)!.push(ev);
        }
      }
    }
    return map;
  }, [events, weekDays]);

  const timedEventsByDate = useMemo(() => {
    const map = new Map<string, Array<{ event: CalendarEventItem; pos: NonNullable<ReturnType<typeof parseEventPosition>> }>>();
    for (const day of weekDays) map.set(day.dateStr, []);
    for (const ev of events) {
      const pos = parseEventPosition(ev);
      if (pos && map.has(pos.dateStr)) {
        map.get(pos.dateStr)!.push({ event: ev, pos });
      }
    }
    return map;
  }, [events, weekDays]);

  const scheduledTaskTitles = useMemo(() => {
    const joined = events.map((e) => e.summary.toLowerCase()).join(' | ');
    const localIds = new Set(localBlocks.map((b) => b.taskId));
    return { joined, localIds };
  }, [events, localBlocks]);

  const handleJumpToNextDeadline = () => {
    const dated = tasks
      .filter((t) => t.status !== 'Completed')
      .map((t) => parseIsoDateOnly(t.dueDate))
      .filter((d): d is string => Boolean(d))
      .sort();
    const target = dated[0];
    if (!target) {
      setStatusMsg('No dated open deadlines found in Firestore.');
      return;
    }
    const [y, m, d] = target.split('-').map(Number);
    setWeekStart(getMondayOfWeek(new Date(y, m - 1, d)));
    setStatusMsg(`Jumped to the week of your earliest open deadline (${target}).`);
  };

  const handleConnect = async () => {
    setConnecting(true);
    setErrorMsg(null);
    try {
      const token = await onConnectGoogle();
      if (token) {
        await fetchWeekEvents(token, weekStart);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Calendar authorization failed.');
    } finally {
      setConnecting(false);
    }
  };

  const openSlotDialogForTask = (task: ClassworkItem, dateStr: string, hour: number) => {
    const taskIso = parseIsoDateOnly(task.dueDate);
    setPendingDrop({
      kind: 'task',
      task,
      dateStr,
      startTime: `${pad2(hour)}:00`,
      durationMinutes: Math.max(30, Math.min(240, task.estimatedMinutes || 60)),
      notes: task.notes || '',
      syncToGoogleCalendar: Boolean(googleToken),
      updateFirestoreDueDate: Boolean(taskIso && taskIso !== dateStr),
    });
  };

  const openSlotDialogForEvent = (ev: CalendarEventItem, dateStr: string, hour: number) => {
    const pos = parseEventPosition(ev);
    setPendingDrop({
      kind: 'event',
      event: ev,
      dateStr,
      startTime: `${pad2(hour)}:00`,
      durationMinutes: pos ? pos.durationMinutes : 60,
      notes: ev.description || '',
      syncToGoogleCalendar: true,
      updateFirestoreDueDate: false,
    });
  };

  const handleDropOnCell = (e: React.DragEvent, dateStr: string, hour: number) => {
    e.preventDefault();
    setHoverSlotKey(null);
    const raw = e.dataTransfer.getData('application/json');
    let parsed: { kind?: 'task' | 'event'; id?: string } | null = null;
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
    }
    const payload = parsed?.kind && parsed?.id ? { kind: parsed.kind, id: parsed.id } : draggingPayload;
    setDraggingPayload(null);
    if (!payload) return;

    if (payload.kind === 'task') {
      const task = tasks.find((t) => t.id === payload.id);
      if (task) openSlotDialogForTask(task, dateStr, hour);
    } else if (payload.kind === 'event') {
      const ev = events.find((item) => item.id === payload.id);
      if (ev) openSlotDialogForEvent(ev, dateStr, hour);
    }
  };

  const handleConfirmPendingDrop = async () => {
    if (!pendingDrop) return;
    setSavingDrop(true);
    setErrorMsg(null);
    try {
      const slot = buildIsoSlot(
        pendingDrop.dateStr,
        pendingDrop.startTime,
        pendingDrop.durationMinutes,
      );

      if (pendingDrop.kind === 'task' && pendingDrop.task) {
        const task = pendingDrop.task;
        const summary = `[${task.courseCode}] ${task.title}`;

        if (pendingDrop.syncToGoogleCalendar) {
          if (!googleToken) {
            throw new Error(
              'Connect Google Calendar first to push this event, or uncheck Google Calendar sync to save as a local time block.',
            );
          }
          const resp = await fetch('/api/calendar/events', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${googleToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              summary,
              description: `${pendingDrop.notes || 'Study block scheduled from Firestore deadline'}\nCourse: ${task.courseCode} · Due: ${task.dueDate}`,
              startDateTime: slot.startDateTime,
              endDateTime: slot.endDateTime,
            }),
          });
          if (resp.status === 401 || resp.status === 403) {
            onTokenExpired();
            throw new Error('Google Calendar session expired. Please re-authorize Google Calendar.');
          }
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || 'Failed to create Google Calendar event.');
          await fetchWeekEvents(googleToken, weekStart);
        } else {
          // Local interactive planned block (can be synced to Google Calendar once connected)
          setLocalBlocks((prev) => [
            ...prev.filter((b) => b.taskId !== task.id || b.dateStr !== pendingDrop.dateStr),
            {
              id: `local_${Date.now()}`,
              taskId: task.id,
              courseCode: task.courseCode,
              title: task.title,
              dateStr: pendingDrop.dateStr,
              startHour: slot.startHour,
              startMinute: slot.startMinute,
              durationMinutes: pendingDrop.durationMinutes,
              notes: pendingDrop.notes,
            },
          ]);
        }

        if (pendingDrop.updateFirestoreDueDate) {
          await onUpdateTaskSchedule(task.id, {
            dueDate: pendingDrop.dateStr,
            estimatedMinutes: pendingDrop.durationMinutes,
          });
        }

        setStatusMsg(
          pendingDrop.syncToGoogleCalendar
            ? `Scheduled "${summary}" on Google Calendar (${pendingDrop.dateStr} · ${slot.startLabel}–${slot.endLabel}).`
            : `Placed "${summary}" on your weekly grid (${pendingDrop.dateStr} · ${slot.startLabel}–${slot.endLabel}).`,
        );
      } else if (pendingDrop.kind === 'event' && pendingDrop.event) {
        if (!googleToken) {
          throw new Error('Google Calendar authorization is required to reschedule events.');
        }
        const ev = pendingDrop.event;
        const resp = await fetch(`/api/calendar/events/${encodeURIComponent(ev.id)}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${googleToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            startDateTime: slot.startDateTime,
            endDateTime: slot.endDateTime,
            summary: ev.summary,
            description: pendingDrop.notes,
          }),
        });
        if (resp.status === 401 || resp.status === 403) {
          onTokenExpired();
          throw new Error('Google Calendar authorization expired. Please reconnect.');
        }
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'Could not reschedule event.');
        await fetchWeekEvents(googleToken, weekStart);
        setStatusMsg(
          `Rescheduled "${ev.summary}" to ${pendingDrop.dateStr} (${slot.startLabel}–${slot.endLabel}).`,
        );
      }

      setPendingDrop(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save scheduled slot.');
    } finally {
      setSavingDrop(false);
    }
  };

  const handleConfirmDeleteEvent = async () => {
    if (!pendingDelete || !googleToken) return;
    setDeletingEvent(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(
        `/api/calendar/events/${encodeURIComponent(pendingDelete.event.id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${googleToken}` },
        },
      );
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not delete calendar event.');
      setStatusMsg(`Removed "${pendingDelete.event.summary}" from Google Calendar.`);
      setSelectedEvent(null);
      setPendingDelete(null);
      await fetchWeekEvents(googleToken, weekStart);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeletingEvent(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Schedule Header & Week Controls */}
      <div className="glass-surface neon-gold-border rounded-2xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>Firestore Deadlines × Weekly Google Calendar</span>
            <span aria-hidden="true">·</span>
            <span>{weekDeadlineCount} deadline{weekDeadlineCount === 1 ? '' : 's'} this week</span>
            <span aria-hidden="true">·</span>
            <span>{events.length} calendar block{events.length === 1 ? '' : 's'}</span>
          </div>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
            Weekly Drag-and-Drop Study Schedule
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Drag any class deadline from the left queue (or top deadline strip) onto a time slot to
            schedule it directly onto your Google Calendar. Drag existing calendar blocks to move them.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() =>
                setWeekStart(
                  new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() - 7),
                )
              }
              aria-label="Previous week"
              className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(getMondayOfWeek(new Date()))}
              className="px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() =>
                setWeekStart(
                  new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 7),
                )
              }
              aria-label="Next week"
              className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleJumpToNextDeadline}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <CalendarClock className="w-3.5 h-3.5 text-amber-500" />
            Jump to Deadlines
          </button>

          {googleToken ? (
            <button
              type="button"
              disabled={loadingEvents}
              onClick={() => void fetchWeekEvents()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-600 text-white disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingEvents ? 'animate-spin' : ''}`} />
              Sync Week
            </button>
          ) : (
            <GoogleSignInButton
              label="Connect Google Calendar"
              loading={connecting}
              onClick={() => void handleConnect()}
            />
          )}
        </div>
      </div>

      {/* Status & Error Banners */}
      {errorMsg && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-500/40 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-800 dark:text-red-200"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {statusMsg && (
        <div className="bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-200 dark:border-emerald-500/40 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main 12-Column Split: Draggable Firestore Deadlines (Left) + Weekly Time Grid (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT RAIL: Firestore Class Deadlines Queue */}
        <aside className="xl:col-span-3 glass-surface rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Firestore Deadlines
              </h3>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {filteredTasks.length} tasks
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                placeholder="Filter by course or title..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Filter deadlines by course"
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Courses</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>

              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-800">
                {(['open', 'urgent', 'all'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setStatusFilter(mode)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md capitalize ${
                      statusFilter === mode
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="p-3 space-y-2.5 max-h-[680px] overflow-y-auto">
            {filteredTasks.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No matching Firestore deadlines. Try switching the filter to &ldquo;All&rdquo; or add
                a Catch-Up item.
              </div>
            ) : (
              filteredTasks.map((task) => {
                const isOnCalendar =
                  scheduledTaskTitles.joined.includes(task.title.toLowerCase()) ||
                  scheduledTaskTitles.localIds.has(task.id);
                const isDraggingThis =
                  draggingPayload?.kind === 'task' && draggingPayload.id === task.id;
                return (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggingPayload({ kind: 'task', id: task.id });
                      e.dataTransfer.effectAllowed = 'copyMove';
                      e.dataTransfer.setData(
                        'application/json',
                        JSON.stringify({ kind: 'task', id: task.id }),
                      );
                    }}
                    onDragEnd={() => {
                      setDraggingPayload(null);
                      setHoverSlotKey(null);
                    }}
                    className={`holo-shimmer group rounded-xl border p-3 cursor-grab active:cursor-grabbing transition-all ${
                      isDraggingThis
                        ? 'opacity-50 scale-[0.98] border-cyan-400'
                        : 'bg-white/85 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700/80 hover:border-cyan-400/70'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <GripVertical className="w-4 h-4 text-slate-400 group-hover:text-cyan-400 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-300">
                            {task.courseCode}
                          </span>
                          <span className="tabular-nums">
                            Due {task.dueDate}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                          {task.title}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3" />
                            {task.estimatedMinutes}m · {task.status}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              openSlotDialogForTask(
                                task,
                                parseIsoDateOnly(task.dueDate) || weekDays[0].dateStr,
                                15,
                              )
                            }
                            className="text-blue-700 dark:text-cyan-300 hover:underline font-semibold whitespace-nowrap"
                          >
                            {isOnCalendar ? 'Reschedule' : 'Assign Slot'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT CANVAS: 7-Day Weekly Google Calendar Grid */}
        <div className="xl:col-span-9 glass-surface rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          {/* Week Banner */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/70">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
              <Calendar className="w-4 h-4 text-cyan-500" />
              <span>{weekRangeLabel}</span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span>{googleToken ? 'Google Calendar Connected' : 'Local Preview Mode'}</span>
              {loadingEvents && (
                <span className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-300">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Syncing...
                </span>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[820px]">
              {/* Day Column Headers */}
              <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-slate-200 dark:border-slate-800">
                <div className="p-2 text-[10px] font-mono text-slate-400 flex items-end justify-end pr-2">
                  UTC-5
                </div>
                {weekDays.map((day) => (
                  <div
                    key={day.dateStr}
                    className={`p-2.5 text-center border-l border-slate-200 dark:border-slate-800 ${
                      day.isToday ? 'bg-cyan-500/12' : ''
                    }`}
                  >
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {day.weekdayShort}
                    </p>
                    <p
                      className={`text-base font-bold tabular-nums mt-0.5 ${
                        day.isToday
                          ? 'text-cyan-600 dark:text-cyan-300'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {day.dayNum}
                    </p>
                  </div>
                ))}
              </div>

              {/* All-Day Row: Mapped Firestore Deadlines + All-Day Calendar Events */}
              <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
                <div className="p-2 text-[10px] font-medium text-slate-500 dark:text-slate-400 text-right pr-2 leading-tight">
                  Due / All-Day
                </div>
                {weekDays.map((day) => {
                  const dueTasks = deadlinesByDate.get(day.dateStr) || [];
                  const allDayEvs = allDayEventsByDate.get(day.dateStr) || [];
                  return (
                    <div
                      key={`allday_${day.dateStr}`}
                      className="p-1.5 border-l border-slate-200 dark:border-slate-800 space-y-1 min-h-[44px]"
                    >
                      {dueTasks.map((task) => (
                        <button
                          key={task.id}
                          type="button"
                          draggable
                          onDragStart={(e) => {
                            setDraggingPayload({ kind: 'task', id: task.id });
                            e.dataTransfer.setData(
                              'application/json',
                              JSON.stringify({ kind: 'task', id: task.id }),
                            );
                          }}
                          onDragEnd={() => {
                            setDraggingPayload(null);
                            setHoverSlotKey(null);
                          }}
                          onClick={() => openSlotDialogForTask(task, day.dateStr, 15)}
                          title={`Drag to a time slot or click to schedule: [${task.courseCode}] ${task.title}`}
                          className={`w-full text-left px-1.5 py-1 rounded-md border text-[10px] font-semibold truncate transition-transform hover:scale-[1.01] ${
                            task.status === 'Urgent Catch-Up'
                              ? 'bg-red-500/15 border-red-400/50 text-red-800 dark:text-red-200'
                              : task.status === 'Completed'
                                ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-800 dark:text-emerald-200 line-through opacity-75'
                                : 'bg-amber-400/20 border-amber-400/55 text-amber-950 dark:text-amber-200'
                          }`}
                        >
                          Due · {task.courseCode}: {task.title}
                        </button>
                      ))}
                      {allDayEvs.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setSelectedEvent(ev)}
                          className="w-full text-left px-1.5 py-1 rounded-md border bg-indigo-500/15 border-indigo-400/45 text-[10px] font-medium text-indigo-900 dark:text-indigo-200 truncate"
                        >
                          {ev.summary}
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>

              {/* Hourly Time-Slot Grid (07:00 – 22:00) */}
              <div className="max-h-[620px] overflow-y-auto">
                <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] relative">
                  {/* Left Time Gutter */}
                  <div className="select-none">
                    {HOURS.map((hour) => (
                      <div
                        key={`gutter_${hour}`}
                        style={{ height: HOUR_HEIGHT_PX }}
                        className="pr-2 pt-1 text-right text-[10px] font-mono text-slate-400 tabular-nums border-b border-slate-100 dark:border-slate-800/70"
                      >
                        {formatHourLabel(hour)}
                      </div>
                    ))}
                  </div>

                  {/* 7 Day Columns */}
                  {weekDays.map((day) => {
                    const dayTimedEvents = timedEventsByDate.get(day.dateStr) || [];
                    const dayLocalBlocks = localBlocks.filter((b) => b.dateStr === day.dateStr);

                    return (
                      <div
                        key={`col_${day.dateStr}`}
                        className={`relative border-l border-slate-200 dark:border-slate-800 ${
                          day.isToday ? 'bg-cyan-500/[0.03]' : ''
                        }`}
                      >
                        {/* Drop Target Hour Cells */}
                        {HOURS.map((hour) => {
                          const slotKey = `${day.dateStr}_${hour}`;
                          const isHovered = hoverSlotKey === slotKey;
                          return (
                            <div
                              key={slotKey}
                              style={{ height: HOUR_HEIGHT_PX }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'copy';
                                if (hoverSlotKey !== slotKey) setHoverSlotKey(slotKey);
                              }}
                              onDragLeave={() => {
                                if (hoverSlotKey === slotKey) setHoverSlotKey(null);
                              }}
                              onDrop={(e) => handleDropOnCell(e, day.dateStr, hour)}
                              className={`border-b border-slate-100 dark:border-slate-800/70 transition-colors ${
                                isHovered
                                  ? 'bg-cyan-400/22 ring-2 ring-inset ring-cyan-400/80'
                                  : 'hover:bg-slate-100/40 dark:hover:bg-slate-800/30'
                              }`}
                            >
                              {isHovered && (
                                <div className="h-full flex items-center justify-center text-[10px] font-semibold text-cyan-700 dark:text-cyan-200 pointer-events-none">
                                  Drop · {formatHourLabel(hour)}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* Overlay: Live Google Calendar Timed Events (Draggable to Reschedule) */}
                        {dayTimedEvents.map(({ event, pos }) => {
                          const topPx = Math.max(
                            0,
                            (pos.startMinutesFromStartHour / 60) * HOUR_HEIGHT_PX,
                          );
                          const heightPx = Math.max(
                            26,
                            (pos.durationMinutes / 60) * HOUR_HEIGHT_PX - 3,
                          );
                          const codeMatch = event.summary.match(/\[([A-Z0-9-]+)\]/i)?.[1] || event.summary.slice(0, 6);

                          return (
                            <button
                              key={event.id}
                              type="button"
                              draggable
                              onDragStart={(e) => {
                                setDraggingPayload({ kind: 'event', id: event.id });
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData(
                                  'application/json',
                                  JSON.stringify({ kind: 'event', id: event.id }),
                                );
                              }}
                              onDragEnd={() => {
                                setDraggingPayload(null);
                                setHoverSlotKey(null);
                              }}
                              onClick={() => setSelectedEvent(event)}
                              style={{ top: topPx, height: heightPx }}
                              className={`absolute inset-x-1 z-10 rounded-lg border px-2 py-1 text-left overflow-hidden shadow-sm cursor-grab active:cursor-grabbing hover:brightness-110 transition-all ${courseColorClass(
                                codeMatch,
                              )}`}
                            >
                              <p className="text-[11px] font-semibold leading-tight truncate">
                                {event.summary}
                              </p>
                              <p className="text-[10px] opacity-80 tabular-nums truncate">
                                {pos.timeRangeLabel}
                              </p>
                            </button>
                          );
                        })}

                        {/* Overlay: Local Draft Time Blocks (when Google Calendar not yet connected) */}
                        {dayLocalBlocks.map((block) => {
                          const minsFromStart = (block.startHour - START_HOUR) * 60 + block.startMinute;
                          const topPx = Math.max(0, (minsFromStart / 60) * HOUR_HEIGHT_PX);
                          const heightPx = Math.max(
                            28,
                            (block.durationMinutes / 60) * HOUR_HEIGHT_PX - 3,
                          );
                          return (
                            <div
                              key={block.id}
                              style={{ top: topPx, height: heightPx }}
                              className="absolute inset-x-1 z-10 rounded-lg border border-dashed border-amber-400 bg-amber-500/20 px-2 py-1 text-left overflow-hidden text-amber-950 dark:text-amber-100"
                            >
                              <div className="flex items-start justify-between gap-1">
                                <p className="text-[11px] font-semibold truncate">
                                  [{block.courseCode}] {block.title}
                                </p>
                                <button
                                  type="button"
                                  aria-label="Remove local planned block"
                                  onClick={() =>
                                    setLocalBlocks((prev) => prev.filter((b) => b.id !== block.id))
                                  }
                                  className="text-amber-800 dark:text-amber-200 hover:text-red-500 shrink-0"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                              <p className="text-[10px] opacity-85 tabular-nums">
                                {pad2(block.startHour)}:{pad2(block.startMinute)} · {block.durationMinutes}m (Local)
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Selected Google Calendar Event Detail Modal */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedEvent(null);
          }}
        >
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-cyan-500/35 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-cyan-700 dark:text-cyan-300 font-medium">
                  Google Calendar Event
                </p>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {selectedEvent.summary}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                aria-label="Close event details"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <p className="tabular-nums font-medium">
                {selectedEvent.isAllDay
                  ? `All-day · ${selectedEvent.start}`
                  : `${new Date(selectedEvent.start).toLocaleString('en-US', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}`}
              </p>
              {selectedEvent.location && <p>Location: {selectedEvent.location}</p>}
              {selectedEvent.description && (
                <p className="whitespace-pre-wrap pt-1 text-slate-700 dark:text-slate-200">
                  {selectedEvent.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              {selectedEvent.htmlLink ? (
                <a
                  href={selectedEvent.htmlLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-cyan-300 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in Google Calendar
                </a>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => setPendingDelete({ event: selectedEvent })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-700 dark:text-red-300 border border-red-300 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-950/40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Event
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drag-and-Drop / Assign Slot Confirmation Modal (Explicit User Confirmation before Google Calendar mutation) */}
      {pendingDrop && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-confirm-title"
        >
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-cyan-500/40 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-cyan-700 dark:text-cyan-300 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  {pendingDrop.kind === 'task'
                    ? 'Confirm Study Slot Assignment'
                    : 'Confirm Google Calendar Reschedule'}
                </p>
                <h3
                  id="schedule-confirm-title"
                  className="text-base font-bold text-slate-900 dark:text-white mt-0.5"
                >
                  {pendingDrop.kind === 'task' && pendingDrop.task
                    ? `[${pendingDrop.task.courseCode}] ${pendingDrop.task.title}`
                    : pendingDrop.event?.summary}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingDrop(null)}
                aria-label="Cancel scheduling"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={pendingDrop.dateStr}
                  onChange={(e) =>
                    setPendingDrop({ ...pendingDrop, dateStr: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Start Time
                </label>
                <input
                  type="time"
                  value={pendingDrop.startTime}
                  onChange={(e) =>
                    setPendingDrop({ ...pendingDrop, startTime: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Duration
                </label>
                <select
                  value={pendingDrop.durationMinutes}
                  onChange={(e) =>
                    setPendingDrop({
                      ...pendingDrop,
                      durationMinutes: Number(e.target.value) || 60,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs tabular-nums"
                >
                  {[30, 45, 60, 90, 120, 150, 180].map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Study Session Notes
              </label>
              <textarea
                rows={2}
                value={pendingDrop.notes}
                onChange={(e) => setPendingDrop({ ...pendingDrop, notes: e.target.value })}
                placeholder="Topics, chapters, or submission link..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              />
            </div>

            {pendingDrop.kind === 'task' && (
              <div className="space-y-2 pt-1">
                <label className="flex items-start gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pendingDrop.syncToGoogleCalendar}
                    disabled={!googleToken}
                    onChange={(e) =>
                      setPendingDrop({ ...pendingDrop, syncToGoogleCalendar: e.target.checked })
                    }
                    className="mt-0.5 accent-cyan-500"
                  />
                  <span className="text-slate-700 dark:text-slate-200">
                    Create event on my primary Google Calendar
                    {!googleToken && (
                      <span className="block text-[11px] text-amber-600 dark:text-amber-300">
                        Connect Google Calendar first, or leave unchecked to save locally on this
                        weekly grid.
                      </span>
                    )}
                  </span>
                </label>

                <label className="flex items-start gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pendingDrop.updateFirestoreDueDate}
                    onChange={(e) =>
                      setPendingDrop({ ...pendingDrop, updateFirestoreDueDate: e.target.checked })
                    }
                    className="mt-0.5 accent-cyan-500"
                  />
                  <span className="text-slate-700 dark:text-slate-200">
                    Also update this task&apos;s due date in Firestore to{' '}
                    <strong className="font-mono">{pendingDrop.dateStr}</strong>
                  </span>
                </label>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={savingDrop}
                onClick={() => setPendingDrop(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingDrop}
                onClick={() => void handleConfirmPendingDrop()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-600 disabled:opacity-50"
              >
                {savingDrop && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {pendingDrop.kind === 'event'
                  ? 'Confirm Reschedule'
                  : pendingDrop.syncToGoogleCalendar
                    ? 'Confirm & Sync to Google Calendar'
                    : 'Save to Weekly Grid'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmActionModal
        isOpen={Boolean(pendingDelete)}
        title="Delete Google Calendar Event?"
        description={
          pendingDelete
            ? `Are you sure you want to permanently remove "${pendingDelete.event.summary}" from your Google Calendar?`
            : ''
        }
        confirmLabel="Delete Event"
        tone="danger"
        busy={deletingEvent}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDeleteEvent}
      />
    </div>
  );
}
