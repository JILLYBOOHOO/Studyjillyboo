import { useState } from 'react';
import {
  BookOpen,
  Box,
  CheckCircle2,
  FileUp,
  Flame,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AdaptiveDnaModality,
  Course,
  IngestedLearningBundle,
  SmartNoteCard,
  StudySetRecord,
  StudyShortItem,
} from '../types';
import { SmartLearningEngineBar } from './SmartLearningEngineBar';

interface DropAnythingModalProps {
  isOpen: boolean;
  onClose: () => void;
  courses: Course[];
  activeBundle: IngestedLearningBundle | null;
  onBundleChange: (bundle: IngestedLearningBundle | null) => void;
  onOpenShorts: () => void;
  onOpenQuiz: () => void;
  onOpen3DWithPrompt: (prompt: string) => void;
  onOpenAudioCoach: (topic: string, courseCode: string) => void;
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onCreateStudySet: (set: Omit<StudySetRecord, 'id' | 'createdAt'>) => Promise<string>;
  onSaveStudyShorts: (items: Array<Omit<StudyShortItem, 'id' | 'createdAt'>>) => Promise<string[]>;
  onRecordDnaSignal?: (
    modality: AdaptiveDnaModality,
    topic: string,
    correct: boolean,
  ) => void;
  onOpenAddTaskModal: () => void;
}

export function DropAnythingModal({
  isOpen,
  onClose,
  courses,
  activeBundle,
  onBundleChange,
  onOpenShorts,
  onOpenQuiz,
  onOpen3DWithPrompt,
  onOpenAudioCoach,
  onSaveSmartNote,
  onCreateStudySet,
  onSaveStudyShorts,
  onRecordDnaSignal,
  onOpenAddTaskModal,
}: DropAnythingModalProps) {
  const [quickCourse, setQuickCourse] = useState<string>(courses[0]?.code || 'ALL');

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drop-anything-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-950 border border-cyan-500/35 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-600 dark:text-cyan-300 flex items-center justify-center">
              <FileUp className="w-4 h-4" />
            </span>
            <div>
              <h2 id="drop-anything-title" className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Drop Anything Into StudyTrack
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload PDF, video, audio, code, or screenshots — auto-convert in 1 click
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAddTaskModal();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-cyan-500 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Task / Course
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Drop Anything modal"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Course Context Selector + Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-300">Course tag:</span>
              <select
                aria-label="Select target course for uploaded material"
                value={quickCourse}
                onChange={(e) => setQuickCourse(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-white"
              >
                <option value="ALL">Auto-Detect Course</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.code}>
                    {c.code} · {c.title}
                  </option>
                ))}
              </select>
            </div>

            {activeBundle && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  1-Click Launch:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShorts();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-200 font-semibold text-[11px]"
                >
                  <Flame className="w-3 h-3" />
                  Study Shorts
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenQuiz();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/40 text-indigo-700 dark:text-indigo-200 font-semibold text-[11px]"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  Quiz Me
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpen3DWithPrompt(activeBundle.threeDPrompt || activeBundle.title);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-700 dark:text-cyan-200 font-semibold text-[11px]"
                >
                  <Box className="w-3 h-3" />
                  3D View
                </button>
              </div>
            )}
          </div>

          <SmartLearningEngineBar
            courses={courses}
            selectedCourseCode={quickCourse}
            activeBundle={activeBundle}
            onBundleChange={onBundleChange}
            onOpen3DWithPrompt={(prompt) => {
              onClose();
              onOpen3DWithPrompt(prompt);
            }}
            onOpenAudioCoach={(topic, code) => {
              onClose();
              onOpenAudioCoach(topic, code);
            }}
            onSaveSmartNote={onSaveSmartNote}
            onCreateStudySet={onCreateStudySet}
            onSaveStudyShorts={onSaveStudyShorts}
            onRecordDnaSignal={onRecordDnaSignal}
          />

          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-cyan-500" />
              Uploaded materials can also be browsed anytime inside your Library tab.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
