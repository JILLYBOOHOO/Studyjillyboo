import { CalendarClock, CheckSquare, Video } from 'lucide-react';
import type {
  CatchUpSprint,
  ClassworkItem,
  ClassworkStatus,
  Course,
  EmailMessageSummary,
  LectureAnalysis,
  MeetingActionItem,
  MeetingRecord,
  ModuleGuide,
  ProgressReport,
  SmartNoteCard,
  StudySetRecord,
} from '../types';
import { ClassworkView } from './ClassworkView';
import { MeetingAssistantView } from './MeetingAssistantView';
import { type WorkspaceSubTab, WorkspaceView } from './WorkspaceView';

export type ScheduleSection = 'tasks' | 'calendar' | 'meetings';

interface ScheduleHubViewProps {
  section: ScheduleSection;
  onChangeSection: (section: ScheduleSection) => void;
  workspaceSubTab: WorkspaceSubTab;
  onChangeWorkspaceSubTab: (tab: WorkspaceSubTab) => void;
  userEmail: string | null;
  googleToken: string | null;
  courses: Course[];
  tasks: ClassworkItem[];
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  notes: SmartNoteCard[];
  meetings: MeetingRecord[];
  studySets: StudySetRecord[];
  sprint: CatchUpSprint | null;
  progressReport: ProgressReport | null;
  emails: EmailMessageSummary[];
  selectedEmailId: string | null;
  onEmailsChange: (emails: EmailMessageSummary[]) => void;
  onSelectEmail: (emailId: string | null) => void;
  onConnectGoogle: () => Promise<string | null>;
  onTokenExpired: () => void;
  onAddTask: (task: Omit<ClassworkItem, 'id' | 'createdAt'>) => Promise<string | void>;
  onUpdateTaskStatus: (taskId: string, status: ClassworkStatus) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onOpenAddModal: () => void;
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string>;
  onUpdateTaskSchedule: (
    taskId: string,
    updates: { dueDate?: string; notes?: string; estimatedMinutes?: number },
  ) => Promise<void>;
  onSaveModuleFromDoc: (guide: Omit<ModuleGuide, 'id' | 'createdAt'>) => Promise<string>;
  onOpenLibraryModule: (moduleId: string) => void;
  onSaveMeeting: (meeting: Omit<MeetingRecord, 'id' | 'createdAt'>) => Promise<string>;
  onUpdateMeetingActions: (meetingId: string, actionItems: MeetingActionItem[]) => Promise<void>;
  onDeleteMeeting: (meetingId: string) => Promise<void>;
}

export function ScheduleHubView({
  section,
  onChangeSection,
  workspaceSubTab,
  onChangeWorkspaceSubTab,
  userEmail,
  googleToken,
  courses,
  tasks,
  lectures,
  modules,
  notes,
  meetings,
  studySets,
  sprint,
  progressReport,
  emails,
  selectedEmailId,
  onEmailsChange,
  onSelectEmail,
  onConnectGoogle,
  onTokenExpired,
  onAddTask,
  onUpdateTaskStatus,
  onDeleteTask,
  onOpenAddModal,
  onSaveSmartNote,
  onUpdateTaskSchedule,
  onSaveModuleFromDoc,
  onOpenLibraryModule,
  onSaveMeeting,
  onUpdateMeetingActions,
  onDeleteMeeting,
}: ScheduleHubViewProps) {
  const openTasksCount = tasks.filter((t) => t.status !== 'Completed').length;

  return (
    <div className="space-y-5">
      {/* Unified Schedule & Tasks Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/90 px-4 py-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            Schedule, Tasks &amp; Live Classes
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage deadlines, sync Gmail &amp; Calendar, or capture live lecture transcripts
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Schedule sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === 'tasks'}
            onClick={() => onChangeSection('tasks')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              section === 'tasks'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5 text-emerald-500" />
            Classwork ({openTasksCount})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={section === 'calendar'}
            onClick={() => onChangeSection('calendar')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              section === 'calendar'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5 text-cyan-500" />
            Calendar &amp; Google Sync
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={section === 'meetings'}
            onClick={() => onChangeSection('meetings')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              section === 'meetings'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Video className="w-3.5 h-3.5 text-rose-500" />
            Live Meetings ({meetings.length})
          </button>
        </div>
      </div>

      {section === 'tasks' && (
        <ClassworkView
          tasks={tasks}
          courses={courses}
          onUpdateStatus={onUpdateTaskStatus}
          onDeleteTask={onDeleteTask}
          onOpenAddModal={onOpenAddModal}
        />
      )}

      {section === 'calendar' && (
        <WorkspaceView
          subTab={workspaceSubTab === 'integrations' ? 'schedule' : workspaceSubTab}
          onChangeSubTab={onChangeWorkspaceSubTab}
          userEmail={userEmail}
          googleToken={googleToken}
          courses={courses}
          tasks={tasks}
          lectures={lectures}
          modules={modules}
          notes={notes}
          meetings={meetings}
          studySets={studySets}
          sprint={sprint}
          progressReport={progressReport}
          emails={emails}
          selectedEmailId={selectedEmailId}
          onEmailsChange={onEmailsChange}
          onSelectEmail={onSelectEmail}
          onConnectGoogle={onConnectGoogle}
          onTokenExpired={onTokenExpired}
          onAddTask={async (task) => {
            await onAddTask(task);
          }}
          onSaveSmartNote={onSaveSmartNote}
          onUpdateTaskSchedule={onUpdateTaskSchedule}
          onSaveModuleFromDoc={onSaveModuleFromDoc}
          onOpenLibraryModule={onOpenLibraryModule}
          hideIntegrationsTab
        />
      )}

      {section === 'meetings' && (
        <MeetingAssistantView
          courses={courses}
          notes={notes}
          meetings={meetings}
          googleToken={googleToken}
          onConnectGoogle={onConnectGoogle}
          onSaveMeeting={onSaveMeeting}
          onUpdateMeetingActions={onUpdateMeetingActions}
          onDeleteMeeting={onDeleteMeeting}
          onSaveSmartNote={onSaveSmartNote}
          onAddTask={async (task) => {
            await onAddTask(task);
          }}
        />
      )}
    </div>
  );
}
