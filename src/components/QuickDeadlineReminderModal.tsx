import { useState } from 'react';
import { BellRing, CalendarCheck2, CheckCircle2, Loader2, X } from 'lucide-react';
import type { ClassworkItem, Course } from '../types';

interface QuickDeadlineReminderModalProps {
  isOpen: boolean;
  courses: Course[];
  googleToken: string | null;
  onClose: () => void;
  onAddTask: (task: Omit<ClassworkItem, 'id' | 'createdAt'>) => Promise<string | void>;
  onConnectGoogle: () => Promise<string | null>;
}

export function QuickDeadlineReminderModal({
  isOpen,
  courses,
  googleToken,
  onClose,
  onAddTask,
  onConnectGoogle,
}: QuickDeadlineReminderModalProps) {
  const tomorrowIso = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

  const [title, setTitle] = useState('');
  const [courseCode, setCourseCode] = useState(courses[0]?.code || 'AIL1001');
  const [dueDate, setDueDate] = useState(tomorrowIso);
  const [dueTime, setDueTime] = useState('17:00');
  const [remindDayBefore, setRemindDayBefore] = useState(true);
  const [remindHourBefore, setRemindHourBefore] = useState(true);
  const [syncToCalendar, setSyncToCalendar] = useState(true);
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a deadline or assignment title.');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const course = courses.find((c) => c.code === courseCode);
      const startIso = `${dueDate}T${dueTime}:00`;
      const endDateObj = new Date(new Date(startIso).getTime() + 60 * 60000);
      const endIso = `${dueDate}T${String(endDateObj.getHours()).padStart(2, '0')}:${String(
        endDateObj.getMinutes(),
      ).padStart(2, '0')}:00`;

      // 1. Always save & back up the deadline to Firestore Classwork tracker
      await onAddTask({
        courseCode,
        courseTitle: course?.title || courseCode,
        title: title.trim(),
        type: 'Assignment',
        status: 'Urgent Catch-Up',
        dueDate: `${dueDate} ${dueTime}`,
        estimatedMinutes: 60,
        source: 'Manual',
        notes: [
          notes.trim(),
          remindDayBefore ? 'Reminder: 1 day before due date (24h)' : '',
          remindHourBefore ? 'Reminder: 1 hour before due date' : '',
        ]
          .filter(Boolean)
          .join(' | '),
      });

      // 2. Optionally sync directly to Google Calendar with 24h Day-Before & 1h reminders
      let calendarNote = 'Saved and backed up to your Firestore deadlines.';
      if (syncToCalendar) {
        const token = googleToken || (await onConnectGoogle());
        if (token) {
          const reminderMinutes: number[] = [];
          if (remindDayBefore) reminderMinutes.push(1440);
          if (remindHourBefore) reminderMinutes.push(60);

          const resp = await fetch('/api/calendar/events', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              summary: `[${courseCode}] Due: ${title.trim()}`,
              description: `${notes.trim() || 'Upcoming course deadline from StudyTrack AI'}\nReminders: ${
                remindDayBefore ? '1 day before (24h)' : 'Standard'
              }`,
              startDateTime: startIso,
              endDateTime: endIso,
              reminderDayBefore: remindDayBefore,
              reminderMinutes: reminderMinutes.length > 0 ? reminderMinutes : undefined,
            }),
          });
          if (!resp.ok) {
            const errData = (await resp.json().catch(() => ({}))) as { error?: string };
            throw new Error(
              errData.error ||
                'Saved to StudyTrack, but Google Calendar sync needs Workspace authorization.',
            );
          }
          calendarNote =
            'Backed up to StudyTrack & added to Google Calendar with day-before reminder!';
        } else {
          calendarNote =
            'Backed up to StudyTrack! Connect Google Workspace anytime to push to Google Calendar.';
        }
      }

      setSuccessMsg(calendarNote);
      setTitle('');
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save deadline reminder.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deadline-reminder-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-cyan-500/40 shadow-2xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-600 dark:text-cyan-300 flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </span>
            <div>
              <h2
                id="deadline-reminder-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Add Deadline &amp; Calendar Reminder
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Saves to your account &amp; reminds you the day before it&apos;s due
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close deadline reminder dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Upcoming Deadline / Exam / Assignment
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Discrete Math Problem Set 4"
              className="w-full h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/50"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Course
              </label>
              <select
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                className="w-full h-9 px-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              >
                {courses.length === 0 ? (
                  <option value="AIL1001">AIL1001</option>
                ) : (
                  courses.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.code}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Due Date
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-9 px-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Due Time
              </label>
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full h-9 px-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Reminder Toggles */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3 space-y-2">
            <label className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={remindDayBefore}
                onChange={(e) => setRemindDayBefore(e.target.checked)}
                className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
              />
              <span className="font-semibold">Remind me 1 day before due date (24h alert)</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={remindHourBefore}
                onChange={(e) => setRemindHourBefore(e.target.checked)}
                className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
              />
              <span>Also remind me 1 hour before deadline</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1 border-t border-slate-200 dark:border-slate-800">
              <input
                type="checkbox"
                checked={syncToCalendar}
                onChange={(e) => setSyncToCalendar(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="inline-flex items-center gap-1">
                <CalendarCheck2 className="w-3.5 h-3.5 text-cyan-500" />
                Add directly to my Google Calendar
              </span>
            </label>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note or submission link..."
            className="w-full h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
          />

          {error && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}
          {successMsg && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {successMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white transition-colors"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <BellRing className="w-3.5 h-3.5" />
                  Save Deadline &amp; Reminder
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
