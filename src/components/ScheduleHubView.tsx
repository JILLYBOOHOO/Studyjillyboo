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
      <div className="study-workspace-head space-y-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            Schedule
          </h1>
        </div>

        <div
          role="group"
          aria-label="Schedule sections"
          className="study-workspace-nav"
        >
          <button
            type="button"
            aria-pressed={section === 'tasks'}
            onClick={() => onChangeSection('tasks')}
            className="study-mode-button"
          >
            <CheckSquare aria-hidden="true" className="w-5 h-5" />
            Classwork ({openTasksCount})
          </button>

          <button
            type="button"
            aria-pressed={section === 'calendar'}
            onClick={() => onChangeSection('calendar')}
            className="study-mode-button"
          >
            <CalendarClock aria-hidden="true" className="w-5 h-5" />
            Calendar &amp; Sync
          </button>

          <button
            type="button"
            aria-pressed={section === 'meetings'}
            onClick={() => onChangeSection('meetings')}
            className="study-mode-button"
          >
            <Video aria-hidden="true" className="w-5 h-5" />
            Live Classes ({meetings.length})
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
