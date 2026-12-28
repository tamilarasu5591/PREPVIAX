import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Check, Sparkles, Code2, CalendarDays, List, LayoutGrid, ArrowRight, Play, Plus, Clock } from 'lucide-react';
import { CATALOG_COURSES, CATALOG_EXAMS, CATALOG_INTERVIEW_QUESTIONS, CATALOG_SYLLABI, CODING_CHALLENGES } from '../data/catalog';
import { apiRequest } from '../data/apiClient';
import { usePrepViax } from '../store/PrepViaxContext';
import {
  addDaysToDateKey,
  computeDailyPaceRecommendation,
  computeDaysUntilDateKey,
  toISTDateKey,
} from '../domain/core';
import { compareExamSyllabi } from '../domain/engines';
import { hasJsTestSuite, runJavaScriptChallenge, type JsRunResult } from '../domain/jsRunner';
import { EmptyState, ErrorState } from '../components/StateViews';
import {
  AreaTrendChart,
  CircularProgressRing,
  DonutBreakdownChart,
  InteractiveISTCalendar,
  MiniSparkline,
} from '../components/DataVizPrimitives';

export function StudyPlannerPage() {
  const { user, state, addStudyTask, toggleStudyTask, deleteStudyTask } = usePrepViax();
  const todayIST = toISTDateKey(new Date());
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(todayIST);
  const [dailyHours, setDailyHours] = useState(3);
  const [viewMode, setViewMode] = useState<'list' | 'board' | 'calendar'>('list');
  const [selectedCalDate, setSelectedCalDate] = useState(todayIST);
  const [planDays, setPlanDays] = useState<Array<{ day: string; focus: string; minutes: number; tasks: string[] }>>([]);
  const [importedDays, setImportedDays] = useState<Record<number, boolean>>({});
  const [aiError, setAiError] = useState('');
  const [busy, setBusy] = useState(false);

  const totalLessons = CATALOG_COURSES.flatMap((c) => c.modules.flatMap((m) => m.lessons)).length;
  const doneTasks = state.studyTasks.filter((t) => t.done).length;
  const openTasks = state.studyTasks.filter((t) => !t.done);
  const completedTasks = state.studyTasks.filter((t) => t.done);
  const taskPct = state.studyTasks.length === 0 ? 0 : Math.round((doneTasks / state.studyTasks.length) * 100);
  const todayMinutes = state.studySessions
    .filter((s) => toISTDateKey(s.occurredAt) === todayIST)
    .reduce((sum, s) => sum + s.studyMinutes, 0);
  const dailyGoalMin = dailyHours * 60;

  const daysToExam = computeDaysUntilDateKey(state.profile.targetExamDate);
  const selectedExams = useMemo(
    () => CATALOG_EXAMS.filter((e) => state.profile.selectedExamIds.includes(e.id)),
    [state.profile.selectedExamIds]
  );
  const overlapSummary = useMemo(
    () =>
      compareExamSyllabi(
        selectedExams,
        CATALOG_SYLLABI,
        state.completedOverlapIds
      ),
    [selectedExams, state.completedOverlapIds]
  );
  const remainingHours = Math.max(
    0,
    Math.round(overlapSummary.combinedUniqueHours * (1 - overlapSummary.combinedCompletionPct / 100))
  );
  const recommendedMinPerDay = computeDailyPaceRecommendation(daysToExam, remainingHours);

  const dueMasteryNodes = useMemo(
    () =>
      state.masteryNodes
        .filter((n) => toISTDateKey(n.nextReviewAt) <= addDaysToDateKey(todayIST, 2))
        .sort((a, b) => a.nextReviewAt.localeCompare(b.nextReviewAt)),
    [state.masteryNodes, todayIST]
  );

  const activeDates = useMemo(
    () => new Set(state.studySessions.map((s) => toISTDateKey(s.occurredAt))),
    [state.studySessions]
  );
  const taskDates = useMemo(() => {
    const dates = new Set(openTasks.map((t) => t.dueDate));
    for (const node of state.masteryNodes) {
      const k = toISTDateKey(node.nextReviewAt);
      if (k) dates.add(k);
    }
    return dates;
  }, [openTasks, state.masteryNodes]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await addStudyTask(title.trim(), dueDate);
    setTitle('');
  };

  const generateAiPlan = async () => {
    setAiError('');
    if (!user) {
      setAiError('Sign in to generate an AI-personalized 7-day IST study schedule.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ days: Array<{ day: string; focus: string; minutes: number; tasks: string[] }> }>(
        '/api/ai/study-plan',
        {
          method: 'POST',
          body: {
            targetExams: selectedExams.map((e) => e.name),
            dailyHours,
            weakTopics: state.masteryNodes.filter((m) => m.score < 65).map((m) => m.topicName),
          },
        }
      );
      setPlanDays(res.days || []);
      setImportedDays({});
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate plan.');
    } finally {
      setBusy(false);
    }
  };

  const addPlanDayToPlanner = async (
    dayIdx: number,
    d: { day: string; focus: string; minutes: number; tasks: string[] }
  ) => {
    const targetDate = addDaysToDateKey(todayIST, dayIdx);
    const items = d.tasks.length > 0 ? d.tasks.slice(0, 4) : [d.focus];
    for (const item of items) {
      await addStudyTask(`${d.day}: ${item}`.slice(0, 200), targetDate);
    }
    setImportedDays((prev) => ({ ...prev, [dayIdx]: true }));
  };

  const calTasks = state.studyTasks.filter((t) => t.dueDate === selectedCalDate);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            IST Study Planner
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track milestones, daily study targets, and spaced-repetition tasks in Asia/Kolkata (IST).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-slate-600 dark:text-slate-400">
            Hrs/day:
            <input
              type="number"
              min={1}
              max={12}
              value={dailyHours}
              onChange={(e) => setDailyHours(Math.max(1, Math.min(12, Number(e.target.value) || 2)))}
              className="ml-1.5 w-14 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <button
            type="button"
            onClick={() => void generateAiPlan()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap dark:bg-blue-600"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {busy ? 'Generating...' : 'AI 7-Day Plan'}
          </button>
        </div>
      </div>

      {/* Bridge-it Plan Progress Strip + 4 Milestone Rings */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Plan Progress</h2>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {doneTasks}/{state.studyTasks.length} tasks done · {todayMinutes}/{dailyGoalMin} min today
          </span>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className="h-full rounded-full bg-blue-600 transition-[width] duration-300" style={{ width: `${taskPct}%` }} />
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="flex justify-center">
            <CircularProgressRing
              value={doneTasks}
              max={Math.max(1, state.studyTasks.length)}
              label="Tasks Complete"
              colorClass="stroke-blue-600 dark:stroke-blue-400"
            />
          </div>
          <div className="flex justify-center">
            <CircularProgressRing
              value={todayMinutes}
              max={Math.max(1, dailyGoalMin)}
              label="Daily Target"
              colorClass="stroke-emerald-600 dark:stroke-emerald-400"
            />
          </div>
          <div className="flex justify-center">
            <CircularProgressRing
              value={state.completedLessonIds.length}
              max={Math.max(1, totalLessons)}
              label="Lessons Done"
              colorClass="stroke-indigo-600 dark:stroke-indigo-400"
            />
          </div>
          <div className="flex justify-center">
            <CircularProgressRing
              value={state.assessmentHistory.length}
              max={5}
              label="Mock Tests"
              colorClass="stroke-amber-500 dark:stroke-amber-400"
            />
          </div>
        </div>
      </section>

      {daysToExam !== null && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 shrink-0 text-blue-700 dark:text-blue-400" />
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {daysToExam > 0
                  ? `${daysToExam} IST day${daysToExam === 1 ? '' : 's'} until target exam (${state.profile.targetExamDate})`
                  : daysToExam === 0
                  ? `Target exam date is today (${state.profile.targetExamDate})`
                  : `Target exam date passed (${state.profile.targetExamDate})`}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {recommendedMinPerDay !== null
                  ? `Estimated ${remainingHours}h unique syllabus left · Suggested pace: ~${recommendedMinPerDay} min/day.`
                  : 'Update your target exam date in Profile Setup for fresh daily pacing.'}
              </p>
            </div>
          </div>
          <Link
            to="/profile"
            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap dark:text-blue-400"
          >
            Update date →
          </Link>
        </section>
      )}

      {dueMasteryNodes.length > 0 && (
        <section className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Due FSRS Spaced-Repetition Reviews
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scheduled from your graded mock tests and plotted automatically on the IST calendar.
              </p>
            </div>
            <Link
              to="/mock-tests"
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap dark:text-blue-400"
            >
              Open Mock Simulator →
            </Link>
          </div>
          <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {dueMasteryNodes.slice(0, 6).map((node) => {
              const dueKey = toISTDateKey(node.nextReviewAt);
              const overdue = dueKey <= todayIST;
              return (
                <div key={node.topicId} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                  <div>
                    <span className="font-medium text-slate-900 dark:text-white">{node.topicName}</span>
                    <span className="ml-2 text-slate-500 dark:text-slate-400">
                      Mastery {node.score}/100 · {overdue ? 'Due now' : `Due ${dueKey}`} ({node.intervalDays}d)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void addStudyTask(`FSRS Review: ${node.topicName}`, dueKey, node.overlapGroupId)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-3 w-3" /> Add to Plan
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {aiError && <ErrorState message={aiError} />}

      {/* Add Task Bar + View Switcher */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <form
          onSubmit={(e) => void handleAdd(e)}
          className="flex flex-1 flex-wrap gap-2 rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-[#0F172A]"
        >
          <input
            required
            placeholder="Add study task (e.g., Revise Percentage formulas)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-[#F6F7FB] px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            type="date"
            aria-label="Due date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-[#F6F7FB] px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap dark:bg-blue-600"
          >
            Add Task
          </button>
        </form>

        <div className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
          {[
            { id: 'list' as const, label: 'List', icon: List },
            { id: 'board' as const, label: 'Board', icon: LayoutGrid },
            { id: 'calendar' as const, label: 'Calendar', icon: CalendarDays },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  viewMode === tab.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {viewMode === 'list' && (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#0F172A]">
          {state.studyTasks.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No tasks scheduled yet.</div>
          ) : (
            state.studyTasks.map((task) => (
              <div key={task.id} className="flex items-center justify-between gap-3 px-4 py-3.5 text-sm">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label={`Toggle ${task.title}`}
                    onClick={() => void toggleStudyTask(task.id)}
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                      task.done
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {task.done && <Check className="h-3.5 w-3.5" />}
                  </button>
                  <div>
                    <div
                      className={
                        task.done
                          ? 'text-slate-400 line-through'
                          : 'font-medium text-slate-900 dark:text-white'
                      }
                    >
                      {task.title}
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-slate-500">
                      Due: {task.dueDate}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${task.title}`}
                  onClick={() => void deleteStudyTask(task.id)}
                  className="text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {viewMode === 'board' && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              To Do ({openTasks.length})
            </h3>
            <div className="mt-3 space-y-2.5">
              {openTasks.length === 0 ? (
                <p className="text-xs text-slate-500">All tasks completed.</p>
              ) : (
                openTasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-[#F6F7FB] p-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">{t.title}</div>
                      <div className="mt-1 font-mono text-[11px] text-slate-500">Due {t.dueDate}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleStudyTask(t.id)}
                      className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                    >
                      Done
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Completed ({completedTasks.length})
            </h3>
            <div className="mt-3 space-y-2.5">
              {completedTasks.length === 0 ? (
                <p className="text-xs text-slate-500">Complete a task to move it here.</p>
              ) : (
                completedTasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-900/50"
                  >
                    <div className="text-slate-500 line-through">{t.title}</div>
                    <button
                      type="button"
                      onClick={() => void toggleStudyTask(t.id)}
                      className="text-[11px] font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Reopen
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {viewMode === 'calendar' && (
        <div className="grid gap-6 md:grid-cols-12">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 md:col-span-5 dark:border-slate-800 dark:bg-[#0F172A]">
            <InteractiveISTCalendar
              activeDates={activeDates}
              taskDates={taskDates}
              selectedDate={selectedCalDate}
              onSelectDate={setSelectedCalDate}
            />
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 md:col-span-7 dark:border-slate-800 dark:bg-[#0F172A]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Tasks due on <span className="font-mono">{selectedCalDate}</span>
            </h3>
            {calTasks.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                No tasks scheduled for this date. Use the input bar above to schedule a task.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {calTasks.map((t) => (
                  <li key={t.id} className="flex items-center justify-between py-2.5 text-sm">
                    <span className={t.done ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-white'}>
                      {t.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => void toggleStudyTask(t.id)}
                      className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                      {t.done ? 'Reopen' : 'Mark done'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {planDays.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {planDays.map((d, idx) => (
            <div key={`${d.day}-${idx}`} className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-4 text-xs dark:border-slate-800 dark:bg-[#0F172A]">
              <div>
                <div className="flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-white">
                  <span>{d.day} · {d.minutes}m</span>
                  <span className="font-mono text-[11px] font-normal text-slate-400">
                    {addDaysToDateKey(todayIST, idx)}
                  </span>
                </div>
                <div className="mt-1 text-blue-700 dark:text-blue-400">{d.focus}</div>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-600 dark:text-slate-300">
                  {d.tasks.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => void addPlanDayToPlanner(idx, d)}
                disabled={Boolean(importedDays[idx])}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-50 disabled:border-emerald-300 disabled:text-emerald-700 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 dark:disabled:border-emerald-800 dark:disabled:text-emerald-400"
              >
                {importedDays[idx] ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Added to Study Plan
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" /> Add day to Study Plan
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MistakeNotebookPage() {
  const { state, addMistakeNote, toggleMistakeMastered, deleteMistakeNote } = usePrepViax();
  const [topic, setTopic] = useState('');
  const [note, setNote] = useState('');

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || !note.trim()) return;
    await addMistakeNote({ questionId: `manual-${Date.now()}`, topic: topic.trim(), note: note.trim(), mastered: false });
    setTopic('');
    setNote('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Mistake Notebook
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Capture every tricky concept or wrong mock question. Mastered notes directly contribute 10% to Govt Readiness.
        </p>
      </div>

      <form onSubmit={(e) => void handleAdd(e)} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F172A]">
        <input required placeholder="Topic (e.g., Compound Interest Installments)" value={topic} onChange={(e) => setTopic(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
        <textarea required rows={2} placeholder="What went wrong and the exact rule to remember next time..." value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
        <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white dark:bg-blue-600">Save Reflection</button>
      </form>

      {state.mistakeNotes.length === 0 ? (
        <EmptyState title="No mistakes logged yet" description="Save wrong questions during mock test review or log reflections manually above." />
      ) : (
        <div className="space-y-3">
          {state.mistakeNotes.map((mn) => (
            <div key={mn.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F172A]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-500">{mn.topic} · {mn.mastered ? 'Mastered' : 'Needs Review'}</div>
                  <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">{mn.note}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleMistakeMastered(mn.id)}
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700"
                  >
                    {mn.mastered ? 'Reopen' : 'Mark Mastered'}
                  </button>
                  <button type="button" aria-label="Delete note" onClick={() => void deleteMistakeNote(mn.id)} className="text-slate-400 hover:text-red-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MockInterviewPage() {
  const { user, state, recordInterviewMilestone } = usePrepViax();
  const [question, setQuestion] = useState(CATALOG_INTERVIEW_QUESTIONS[0].prompt);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState<{ scoreEstimate: number; strengths: string[]; improvements: string[]; sampleStrongerAngle: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const missingSkills = state.latestAtsReport?.missingSkills.slice(0, 5) || [];

  const generateGapQuestion = async () => {
    setError('');
    setFeedback(null);
    if (!user) {
      setError('Sign in to generate AI interview questions probing your ATS skill gaps.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ question: string; probingSkill: string }>('/api/ai/interview/question', {
        method: 'POST',
        body: { targetRole: state.profile.targetRole || 'Software Trainee', missingSkills },
      });
      setQuestion(res.question);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate question.');
    } finally {
      setBusy(false);
    }
  };

  const evaluateAnswer = async () => {
    setError('');
    if (!user) {
      setError('Sign in to receive AI rubric evaluation.');
      return;
    }
    if (answer.trim().length < 15) {
      setError('Write a fuller answer (at least 15 characters) for evaluation.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ scoreEstimate: number; strengths: string[]; improvements: string[]; sampleStrongerAngle: string }>(
        '/api/ai/interview/feedback',
        { method: 'POST', body: { question, answer, targetRole: state.profile.targetRole } }
      );
      setFeedback(res);
      await recordInterviewMilestone(`Mock interview answer evaluated (${res.scoreEstimate}/100 rubric estimate)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            ATS-to-Interview Mock Practice
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Probes missing JD skills from your ATS report honestly without fabricating resume claims.
          </p>
        </div>
        <button type="button" onClick={() => void generateGapQuestion()} disabled={busy} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600">
          Generate Gap-Probing Question
        </button>
      </div>

      {missingSkills.length > 0 && (
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Queued ATS gaps to probe: <strong>{missingSkills.join(' · ')}</strong>
        </p>
      )}

      {error && <ErrorState message={error} />}

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0F172A]">
        <div>
          <span className="text-xs font-medium text-slate-500">Current Prompt</span>
          <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">{question}</h2>
        </div>

        <textarea
          aria-label="Your interview answer"
          rows={5}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Type your structured answer (Situation → Action → Result or Technical Explanation)..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <select
            aria-label="Select sample interview question"
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value);
              setFeedback(null);
            }}
            className="max-w-md rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            {CATALOG_INTERVIEW_QUESTIONS.map((q) => (
              <option key={q.id} value={q.prompt}>{q.category}: {q.prompt.slice(0, 60)}...</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void evaluateAnswer()}
            disabled={busy}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900"
          >
            {busy ? 'Evaluating...' : 'Get Rubric Feedback'}
          </button>
        </div>

        {feedback && (
          <div className="space-y-2 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
            <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              Estimated Rubric Score: {feedback.scoreEstimate}/100
            </div>
            <div><strong>Strengths:</strong> {feedback.strengths.join(' · ')}</div>
            <div><strong>Improve next:</strong> {feedback.improvements.join(' · ')}</div>
            <div className="text-slate-600 dark:text-slate-300"><strong>Stronger angle:</strong> {feedback.sampleStrongerAngle}</div>
          </div>
        )}
      </div>
    </div>
  );
}

interface CodingExecutionResult extends JsRunResult {
  statusLabel?: string;
  execTimeMs?: number;
  engineLabel?: string;
}

export function CodingPracticePage() {
  const { user, state, markCodingSolved, recordCodingRun } = usePrepViax();
  const [selectedId, setSelectedId] = useState(CODING_CHALLENGES[0].id);
  const [lang, setLang] = useState<'javascript' | 'python' | 'java' | 'cpp'>('javascript');
  const challenge = CODING_CHALLENGES.find((c) => c.id === selectedId) || CODING_CHALLENGES[0];
  const [code, setCode] = useState(challenge.starterCode[lang]);
  const [showHint, setShowHint] = useState(false);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<CodingExecutionResult | null>(null);
  const solved = state.codingSolvedIds.includes(challenge.id);

  const switchChallenge = (id: string) => {
    const next = CODING_CHALLENGES.find((c) => c.id === id) || CODING_CHALLENGES[0];
    setSelectedId(id);
    setCode(next.starterCode[lang]);
    setShowHint(false);
    setRunResult(null);
  };

  const switchLang = (nextLang: 'javascript' | 'python' | 'java' | 'cpp') => {
    setLang(nextLang);
    setCode(challenge.starterCode[nextLang]);
    setRunResult(null);
  };

  const handleRunCode = async () => {
    setRunning(true);
    setRunResult(null);
    const started = performance.now();

    try {
      if (lang === 'javascript' && hasJsTestSuite(challenge.id)) {
        const res = await runJavaScriptChallenge(challenge.id, code, 2000);
        const execTimeMs = Math.max(1, Math.round(performance.now() - started));
        const passedCount = res.results.filter((r) => r.passed).length;
        const totalCount = res.results.length || challenge.sampleCases.length;
        const statusLabel = res.timedOut
          ? 'Timed Out'
          : res.error
          ? 'Runtime Error'
          : `${passedCount}/${totalCount} passed`;

        const fullRes: CodingExecutionResult = {
          ...res,
          statusLabel,
          execTimeMs,
          engineLabel: 'Isolated Web Worker',
        };
        setRunResult(fullRes);
        await recordCodingRun({
          challengeId: challenge.id,
          challengeTitle: challenge.title,
          language: lang,
          passedCount,
          totalCount,
          allPassed: res.allPassed,
          statusLabel,
          execTimeMs,
          code,
        });
        return;
      }

      if (!user) {
        setRunResult({
          supported: true,
          allPassed: false,
          statusLabel: 'Sign In Required',
          error: `Sign in to execute ${lang === 'cpp' ? 'C++' : lang.toUpperCase()} code in the isolated compiler sandbox.`,
          results: [],
        });
        return;
      }

      const remote = await apiRequest<CodingExecutionResult>('/api/coding/run', {
        method: 'POST',
        body: { challengeId: challenge.id, language: lang, code },
      });
      const passedCount = remote.results.filter((r) => r.passed).length;
      const totalCount = remote.results.length || challenge.sampleCases.length;
      const statusLabel = remote.statusLabel || (remote.error ? 'Error' : `${passedCount}/${totalCount} passed`);

      const fullRes: CodingExecutionResult = {
        ...remote,
        statusLabel,
        engineLabel: remote.engineLabel || 'Isolated Wandbox Sandbox',
      };
      setRunResult(fullRes);
      await recordCodingRun({
        challengeId: challenge.id,
        challengeTitle: challenge.title,
        language: lang,
        passedCount,
        totalCount,
        allPassed: remote.allPassed,
        statusLabel,
        execTimeMs: remote.execTimeMs,
        code,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Execution failed.';
      setRunResult({
        supported: true,
        allPassed: false,
        statusLabel: 'Execution Failed',
        error: msg,
        results: [],
      });
      await recordCodingRun({
        challengeId: challenge.id,
        challengeTitle: challenge.title,
        language: lang,
        passedCount: 0,
        totalCount: challenge.sampleCases.length,
        allPassed: false,
        statusLabel: 'Execution Failed',
        code,
      });
    } finally {
      setRunning(false);
    }
  };

  const restoreActivityRun = (entry: (typeof state.codingActivity)[number]) => {
    setSelectedId(entry.challengeId);
    setLang(entry.language);
    setCode(entry.code);
    setRunResult(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Coding Practice Sandbox
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Execute JavaScript, Python, Java, and C++ against real sample cases in isolated sandboxes. Every run is automatically saved to your Activity log and Career Passport.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {CODING_CHALLENGES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => switchChallenge(c.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              c.id === challenge.id
                ? 'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {state.codingSolvedIds.includes(c.id) ? '✓ ' : ''}{c.title}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-[#0F172A]">
          <p className="text-xs text-slate-500">{challenge.topic} · {challenge.difficulty}</p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{challenge.title}</h2>
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{challenge.prompt}</p>
          <div className="space-y-2 text-xs">
            <strong className="block text-slate-900 dark:text-white">Sample Cases</strong>
            {challenge.sampleCases.map((sc, i) => (
              <div key={i} className="rounded-lg bg-slate-50 p-2.5 font-mono dark:bg-slate-900">
                <div>In: {sc.input}</div>
                <div>Out: {sc.expected}</div>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setShowHint((h) => !h)} className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400">
            {showHint ? 'Hide Complexity Hint' : 'Show Complexity Hint'}
          </button>
          {showHint && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <div className="font-semibold">{challenge.complexityHint}</div>
              <div className="mt-1">{challenge.solutionOutline}</div>
            </div>
          )}
        </div>

        <div className="flex flex-col space-y-3 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(['javascript', 'python', 'java', 'cpp'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => switchLang(l)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium uppercase ${
                    lang === l ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {l === 'cpp' ? 'C++' : l}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRunCode()}
                disabled={running}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
              >
                <Play className="h-3.5 w-3.5" />
                {running ? 'Executing...' : `Run ${lang === 'cpp' ? 'C++' : lang.toUpperCase()} Tests`}
              </button>
              <button
                type="button"
                onClick={() => void markCodingSolved(challenge.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
              >
                <Code2 className="h-3.5 w-3.5" />
                {solved ? 'Recorded in Passport ✓' : 'Mark Practiced'}
              </button>
            </div>
          </div>

          <textarea
            aria-label="Code editor"
            rows={13}
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full flex-1 rounded-lg border border-slate-300 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 dark:border-slate-700"
          />

          {runResult && (
            <div
              className={`space-y-2 rounded-lg border p-3 text-xs ${
                runResult.allPassed
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                  : 'border-red-200 bg-red-50/70 text-red-950 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                <span>
                  {runResult.allPassed
                    ? `All ${runResult.results.length} sample tests passed`
                    : runResult.statusLabel || 'Execution Error'}
                  {runResult.engineLabel ? ` (${runResult.engineLabel})` : ''}
                </span>
                {typeof runResult.execTimeMs === 'number' && (
                  <span className="font-mono text-[11px] font-normal opacity-80">
                    {runResult.execTimeMs} ms
                  </span>
                )}
              </div>
              {runResult.error && (
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-white/70 p-2 font-mono text-[11px] dark:bg-slate-900/70">
                  {runResult.error}
                </pre>
              )}
              {runResult.statusLabel === 'Sign In Required' && (
                <Link
                  to="/auth"
                  className="inline-flex items-center rounded-md bg-red-700 px-3 py-1 text-[11px] font-medium text-white hover:bg-red-800 dark:bg-red-600"
                >
                  Sign in to run {lang === 'cpp' ? 'C++' : lang.toUpperCase()}
                </Link>
              )}
              {runResult.results.length > 0 && (
                <div className="space-y-1.5 font-mono text-[11px]">
                  {runResult.results.map((r, i) => (
                    <div key={i} className="rounded bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/60">
                      <span className={r.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>
                        {r.passed ? 'PASS' : 'FAIL'}
                      </span>{' '}
                      · {r.inputLabel} → expected {r.expected}, got {r.actual}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Stored Coding Execution Activity Log */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Coding Run Activity ({(state.codingActivity || []).length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every executed program is saved locally and mirrored into your Career Passport &amp; study minutes.
            </p>
          </div>
          <Link to="/passport" className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400">
            View Passport Ledger →
          </Link>
        </div>

        {(state.codingActivity || []).length === 0 ? (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            No code executions logged yet. Click <strong>Run</strong> above to execute and save your first submission.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Challenge</th>
                  <th className="py-2 pr-3 font-medium">Language</th>
                  <th className="py-2 pr-3 font-medium">Result</th>
                  <th className="py-2 pr-3 font-medium">Runtime</th>
                  <th className="py-2 pr-3 font-medium">Ran (IST)</th>
                  <th className="py-2 text-right font-medium">Code</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(state.codingActivity || []).slice(0, 12).map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                      {item.challengeTitle}
                    </td>
                    <td className="py-2.5 pr-3 font-mono uppercase text-slate-600 dark:text-slate-300">
                      {item.language === 'cpp' ? 'C++' : item.language}
                    </td>
                    <td className={`py-2.5 pr-3 font-medium ${item.allPassed ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                      {item.statusLabel}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500">
                      {typeof item.execTimeMs === 'number' ? `${item.execTimeMs} ms` : '--'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500">
                      {toISTDateKey(item.ranAt)} {new Date(item.ranAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => restoreActivityRun(item)}
                        className="font-medium text-blue-700 hover:underline dark:text-blue-400"
                      >
                        Restore
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function AnalyticsPage() {
  const { state, streakDays } = usePrepViax();
  const [tab, setTab] = useState<'overview' | 'mastery' | 'insights'>('overview');
  const totalMin = state.studySessions.reduce((s, x) => s + x.studyMinutes, 0);

  const avgAccuracy =
    state.assessmentHistory.length === 0
      ? null
      : Math.round(
          state.assessmentHistory.reduce((s, a) => s + a.accuracyPct, 0) /
            state.assessmentHistory.length
        );

  const studyTrend = useMemo(() => {
    const out: Array<{ label: string; value: number; detail: string }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = toISTDateKey(d);
      const mins = state.studySessions
        .filter((s) => toISTDateKey(s.occurredAt) === key)
        .reduce((acc, s) => acc + s.studyMinutes, 0);
      out.push({ label: key.slice(5), value: mins, detail: `${key} (IST)` });
    }
    return out;
  }, [state.studySessions]);

  const accuracySpark = useMemo(
    () => state.assessmentHistory.slice().reverse().map((h) => h.accuracyPct),
    [state.assessmentHistory]
  );

  const weakestTopic = useMemo(() => {
    if (state.masteryNodes.length === 0) return null;
    return state.masteryNodes.slice().sort((a, b) => a.score - b.score)[0];
  }, [state.masteryNodes]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Progress Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Verified activity trends and topic mastery aggregated in Asia/Kolkata (IST).
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'mastery', label: 'Mastery Graph' },
              { id: 'insights', label: 'Insights' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row with Sparklines (Clarivue + SkillRoute AI) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="text-xs text-slate-500 dark:text-slate-400">IST Study Streak</div>
          <div className="mt-2 flex items-end justify-between">
            <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {streakDays}d
            </div>
            <MiniSparkline
              data={studyTrend.map((d) => d.value)}
              strokeClass="stroke-amber-500"
              width={80}
              height={28}
            />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Study Logged</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {totalMin} min
          </div>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Avg Mock Accuracy</div>
          <div className="mt-2 flex items-end justify-between">
            <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {avgAccuracy !== null ? `${avgAccuracy}%` : '--'}
            </div>
            <MiniSparkline
              data={accuracySpark}
              strokeClass="stroke-emerald-500"
              width={80}
              height={28}
            />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Coding Challenges</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {state.codingSolvedIds.length}/{CODING_CHALLENGES.length}
          </div>
        </div>
      </div>

      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200/80 bg-white p-6 lg:col-span-8 dark:border-slate-800 dark:bg-[#0F172A]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              7-Day Study Minutes Curve (IST)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Hover over any point to inspect logged study volume.
            </p>
            <div className="mt-4">
              <AreaTrendChart
                data={totalMin > 0 ? studyTrend : []}
                unit=" min"
                height={210}
                emptyLabel="No study minutes logged yet. Log a 25m session on the Dashboard or complete a mock test to plot your curve."
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-6 lg:col-span-4 dark:border-slate-800 dark:bg-[#0F172A]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Learning Focus
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Real activity count by module.
            </p>
            <div className="mt-5">
              <DonutBreakdownChart
                centerValue={String(
                  state.assessmentHistory.length +
                    state.completedLessonIds.length +
                    state.codingSolvedIds.length +
                    state.mistakeNotes.length
                )}
                centerLabel="Actions"
                size={132}
                segments={[
                  {
                    label: 'Mocks',
                    value: state.assessmentHistory.length,
                    stroke: '#2563EB',
                    dotClass: 'bg-blue-600',
                  },
                  {
                    label: 'Lessons',
                    value: state.completedLessonIds.length,
                    stroke: '#10B981',
                    dotClass: 'bg-emerald-500',
                  },
                  {
                    label: 'Coding',
                    value: state.codingSolvedIds.length,
                    stroke: '#6366F1',
                    dotClass: 'bg-indigo-500',
                  },
                  {
                    label: 'Notes',
                    value: state.mistakeNotes.length,
                    stroke: '#F59E0B',
                    dotClass: 'bg-amber-500',
                  },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {tab === 'mastery' && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#0F172A]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Topic Mastery Breakdown
          </h2>
          {state.masteryNodes.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              Complete a server-graded mock test to inspect topic mastery scores and spaced-repetition intervals.
            </p>
          ) : (
            <div className="mt-4 space-y-3.5">
              {state.masteryNodes.map((n) => (
                <div key={n.topicId}>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {n.topicName} ({n.correctCount}/{n.attempts} correct · next review {toISTDateKey(n.nextReviewAt)})
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {n.score}/100
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${
                        n.score >= 75
                          ? 'bg-emerald-500'
                          : n.score >= 50
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.max(4, n.score)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'insights' && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Weakest Topic Alert
            </h2>
            {weakestTopic ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <strong>{weakestTopic.topicName}</strong> currently holds your lowest mastery score ({weakestTopic.score}/100). Revisit it before {toISTDateKey(weakestTopic.nextReviewAt)} to reinforce retention.
              </p>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No graded topics yet. Complete a timed mock test to surface your weakest topic automatically.
              </p>
            )}
            <Link
              to="/mock-tests"
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
            >
              Practice in Mock Simulator <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              ATS Skill Gap Status
            </h2>
            {state.latestAtsReport ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Your latest ATS scan estimated <strong>{state.latestAtsReport.overallScore}/100</strong> with{' '}
                <strong>{state.latestAtsReport.missingSkills.length}</strong> missing JD skill(s).
              </p>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Run an ATS compatibility scan to link missing job keywords directly into your interview practice loop.
              </p>
            )}
            <Link
              to="/skill-gap"
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
            >
              Open Skill Gap Analyzer <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
