import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Flame,
  Mic,
  Plus,
  ShieldCheck,
  Target,
  Upload,
} from 'lucide-react';
import { usePrepViax } from '../store/PrepViaxContext';
import {
  computeDaysUntilDateKey,
  computeJobSkillMatch,
  computeReadiness,
  computeRecencyWeightedAccuracy,
  toISTDateKey,
} from '../domain/core';
import { compareExamSyllabi, getNextBestAction } from '../domain/engines';
import { CATALOG_COURSES, CATALOG_EXAMS, CATALOG_JOBS, CATALOG_SYLLABI } from '../data/catalog';
import { SafeImage, SampleDataNotice } from '../components/StateViews';
import coursePythonImg from '../assets/images/course_python_card_1798441448395.jpg';
import {
  CircularProgressRing,
  InteractiveISTCalendar,
  MiniSparkline,
} from '../components/DataVizPrimitives';

const COURSE_BAND_CLASSES = [
  'from-blue-600/10 to-indigo-600/10 text-blue-800 dark:from-blue-500/20 dark:to-indigo-500/20 dark:text-blue-200',
  'from-emerald-600/10 to-teal-600/10 text-emerald-800 dark:from-emerald-500/20 dark:to-teal-500/20 dark:text-emerald-200',
  'from-amber-600/10 to-orange-600/10 text-amber-800 dark:from-amber-500/20 dark:to-orange-500/20 dark:text-amber-200',
];

export function DashboardPage() {
  const { state, streakDays, logStudyMinutes, toggleStudyTask } = usePrepViax();
  const todayIST = toISTDateKey(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(todayIST);

  const selectedExams = CATALOG_EXAMS.filter((e) => state.profile.selectedExamIds.includes(e.id));
  const comparison = compareExamSyllabi(
    selectedExams,
    CATALOG_SYLLABI,
    state.completedOverlapIds
  );

  const avgMastery =
    state.masteryNodes.length === 0
      ? 0
      : Math.round(state.masteryNodes.reduce((s, m) => s + m.score, 0) / state.masteryNodes.length);

  const avgAccuracy = computeRecencyWeightedAccuracy(state.assessmentHistory);

  const masteredMistakes =
    state.mistakeNotes.length === 0
      ? 0
      : Math.round(
          (state.mistakeNotes.filter((n) => n.mastered).length / state.mistakeNotes.length) * 100
        );

  const totalLessons = CATALOG_COURSES.flatMap((c) => c.modules.flatMap((m) => m.lessons)).length;
  const lessonPct = totalLessons === 0 ? 0 : Math.round((state.completedLessonIds.length / totalLessons) * 100);

  const activityCount =
    state.assessmentHistory.length +
    state.completedLessonIds.length +
    state.codingSolvedIds.length +
    (state.latestAtsReport ? 1 : 0);

  const govtReadiness = computeReadiness('govt', {
    activityCount,
    syllabusCompletionPct: comparison.combinedCompletionPct,
    mockAccuracyWeightedPct: avgAccuracy,
    topicMasteryPct: avgMastery,
    studyConsistencyPct: Math.min(100, streakDays * 15),
    mistakeNotebookMasteryPct: masteredMistakes,
  });

  const privateReadiness = computeReadiness('private', {
    activityCount,
    aptitudePct: avgAccuracy,
    technicalPct: avgMastery,
    codingPct: Math.min(100, state.codingSolvedIds.length * 34),
    atsScorePct: state.latestAtsReport?.overallScore ?? 0,
    mockInterviewPct: Math.min(100, state.interviewCompletedCount * 25),
    courseProjectPct: lessonPct,
  });

  const nextBest = getNextBestAction({
    masteryNodes: state.masteryNodes,
    assessmentCount: state.assessmentHistory.length,
    missingAtsSkills: state.latestAtsReport?.missingSkills || [],
  });

  const todayMinutes = state.studySessions
    .filter((s) => toISTDateKey(s.occurredAt) === todayIST)
    .reduce((sum, s) => sum + s.studyMinutes, 0);

  const selectedDateMinutes = state.studySessions
    .filter((s) => toISTDateKey(s.occurredAt) === selectedDate)
    .reduce((sum, s) => sum + s.studyMinutes, 0);

  const activeDates = useMemo(
    () => new Set(state.studySessions.map((s) => toISTDateKey(s.occurredAt))),
    [state.studySessions]
  );
  const taskDates = useMemo(
    () => new Set(state.studyTasks.filter((t) => !t.done).map((t) => t.dueDate)),
    [state.studyTasks]
  );

  // Build real 7-day IST study minutes sparkline
  const weeklySparkline = useMemo(() => {
    const out: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = toISTDateKey(d);
      const mins = state.studySessions
        .filter((s) => toISTDateKey(s.occurredAt) === key)
        .reduce((acc, s) => acc + s.studyMinutes, 0);
      out.push(mins);
    }
    return out;
  }, [state.studySessions]);

  const totalWeeklyMinutes = weeklySparkline.reduce((a, b) => a + b, 0);

  const topJobs = useMemo(
    () =>
      CATALOG_JOBS.slice(0, 3).map((job) => ({
        job,
        match: computeJobSkillMatch(state.profile.skills, job),
      })),
    [state.profile.skills]
  );

  const completedTasksCount = state.studyTasks.filter((t) => t.done).length;
  const pendingTasks = state.studyTasks.filter((t) => !t.done).slice(0, 4);
  const taskPct = state.studyTasks.length === 0 ? 0 : Math.round((completedTasksCount / state.studyTasks.length) * 100);

  const daysToExam = computeDaysUntilDateKey(state.profile.targetExamDate);

  return (
    <div className="space-y-6">
      {/* Greeting & Single Primary Quick Action */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {todayIST} · Asia/Kolkata (IST)
            {daysToExam !== null && (
              <span className="ml-2 font-medium text-blue-700 dark:text-blue-400">
                ·{' '}
                {daysToExam > 0
                  ? `${daysToExam}d to target exam`
                  : daysToExam === 0
                  ? 'Target exam is today'
                  : 'Target exam date passed'}
              </span>
            )}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Welcome back, {state.profile.fullName || 'Learner'}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void logStudyMinutes(25, 'general-focus')}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100 dark:hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Log 25m Study Session
        </button>
      </div>

      {/* Main 2-Column Bento Layout (Alvance + SkillBridge Inspired) */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left / Center 8-Column Workspace */}
        <div className="space-y-6 lg:col-span-8">
          {/* Focal Anchor: Next Best Action */}
          <section className="rounded-xl border border-blue-200/80 bg-white p-6 dark:border-blue-900/50 dark:bg-[#0F172A]">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                  Next Best Action · {nextBest.priority} Priority
                </p>
                <h2 className="mt-1.5 font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {nextBest.title}
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {nextBest.reason}
                </p>
              </div>
              <Link
                to={nextBest.route}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {nextBest.ctaLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>

          {/* 3-Card Honest KPI Row with Mini Sparklines */}
          <div className="grid gap-4 sm:grid-cols-3">
            <article className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Study Minutes (7d)</span>
                  <Flame className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {totalWeeklyMinutes}m
                  </div>
                  <MiniSparkline
                    data={weeklySparkline}
                    strokeClass="stroke-amber-500 dark:stroke-amber-400"
                    width={84}
                    height={28}
                  />
                </div>
                <p className="mt-1 whitespace-nowrap text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {streakDays}d streak · {todayMinutes}m today
                </p>
              </div>
              <Link
                to="/analytics"
                className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                View analytics <ArrowRight className="h-3 w-3" />
              </Link>
            </article>

            <article className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Govt Readiness</span>
                  <Target className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                </div>
                {govtReadiness.score !== null ? (
                  <div className="mt-3 flex items-center gap-3">
                    <CircularProgressRing
                      value={govtReadiness.score}
                      size={54}
                      strokeWidth={6}
                      colorClass="stroke-blue-600 dark:stroke-blue-400"
                    />
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <div className="font-semibold text-slate-900 dark:text-white">Unlocked</div>
                      <div>{comparison.estimatedHoursSaved}h overlap saved</div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3">
                    <div className="font-mono text-2xl font-bold tabular-nums text-slate-400 dark:text-slate-500">
                      --
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {activityCount}/3 activities to unlock
                    </p>
                  </div>
                )}
              </div>
              <Link
                to="/mock-tests"
                className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                {govtReadiness.score !== null ? 'Retake mock test' : 'Take diagnostic'}
                <ArrowRight className="h-3 w-3" />
              </Link>
            </article>

            <article className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Placement Score</span>
                  <Target className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                {privateReadiness.score !== null ? (
                  <div className="mt-3 flex items-center gap-3">
                    <CircularProgressRing
                      value={privateReadiness.score}
                      size={54}
                      strokeWidth={6}
                      colorClass="stroke-emerald-600 dark:stroke-emerald-400"
                    />
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <div className="font-semibold text-slate-900 dark:text-white">ATS &amp; Code</div>
                      <div>
                        {state.latestAtsReport
                          ? `ATS ${state.latestAtsReport.overallScore}/100`
                          : `${state.codingSolvedIds.length} problems`}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3">
                    <div className="font-mono text-2xl font-bold tabular-nums text-slate-400 dark:text-slate-500">
                      --
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {state.latestAtsReport
                        ? `ATS ${state.latestAtsReport.overallScore}/100`
                        : 'No resume scan yet'}
                    </p>
                  </div>
                )}
              </div>
              <Link
                to="/ats-checker"
                className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                {state.latestAtsReport ? 'Review ATS gaps' : 'Scan resume'}
                <ArrowRight className="h-3 w-3" />
              </Link>
            </article>
          </div>

          {/* Skill & Knowledge Graph Tracker (Horizontal Colored Progress Bars) */}
          <section className="rounded-xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#0F172A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Skill &amp; Mastery Tracker
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {state.masteryNodes.length > 0
                    ? 'FSRS spaced-repetition intervals derived from your graded assessments.'
                    : 'Track syllabus overlap progress now, or complete a timed mock to unlock adaptive mastery bars.'}
                </p>
              </div>
              <Link
                to="/analytics"
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap dark:text-blue-400"
              >
                Full analytics →
              </Link>
            </div>

            {state.masteryNodes.length > 0 ? (
              <div className="mt-5 space-y-3.5">
                {state.masteryNodes.slice(0, 5).map((node, i) => {
                  const barColors = [
                    'bg-blue-600',
                    'bg-emerald-500',
                    'bg-amber-500',
                    'bg-indigo-600',
                    'bg-rose-500',
                  ];
                  return (
                    <div key={node.topicId}>
                      <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {node.topicName}
                          <span className="ml-2 font-normal text-slate-400">
                            Review {toISTDateKey(node.nextReviewAt)} · {node.intervalDays}d
                          </span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                          {node.score}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${barColors[i % barColors.length]}`}
                          style={{ width: `${Math.max(4, node.score)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-5 space-y-3.5">
                {[
                  {
                    label: `Multi-Exam Overlap (${comparison.selectedExams.length} exams)`,
                    pct: comparison.combinedCompletionPct,
                    detail: `${comparison.commonTopics.length} shared topics · ${comparison.estimatedHoursSaved}h saved`,
                    color: 'bg-blue-600',
                  },
                  {
                    label: 'Course Lessons Completed',
                    pct: lessonPct,
                    detail: `${state.completedLessonIds.length}/${totalLessons} lessons`,
                    color: 'bg-emerald-500',
                  },
                  {
                    label: 'Coding Practice Progress',
                    pct: Math.min(100, Math.round((state.codingSolvedIds.length / 3) * 100)),
                    detail: `${state.codingSolvedIds.length}/3 challenges practiced`,
                    color: 'bg-indigo-600',
                  },
                  {
                    label: 'Daily Study Plan Tasks',
                    pct: taskPct,
                    detail: `${completedTasksCount}/${state.studyTasks.length} completed`,
                    color: 'bg-amber-500',
                  },
                ].map((bar) => (
                  <div key={bar.label}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{bar.label}</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {bar.detail} · <strong className="text-slate-900 dark:text-white">{bar.pct}%</strong>
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${bar.color}`}
                        style={{ width: `${Math.max(bar.pct > 0 ? 4 : 0, bar.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Alvance-Style Feature Trio: Dark Job Feed + Mock Interview + CV Upload */}
          <div className="grid gap-4 md:grid-cols-12">
            {/* Dark Contrast Job Feed */}
            <section className="flex flex-col justify-between rounded-xl bg-slate-900 p-5 text-white md:col-span-7 dark:border dark:border-slate-700/80 dark:bg-slate-900">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">Official Career Portals</h2>
                  <Link
                    to="/jobs"
                    className="inline-flex items-center gap-1 text-xs text-slate-300 transition-colors hover:text-white"
                  >
                    Explore all <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Ranked live against your {state.profile.skills.length} profile skill(s).
                </p>

                <ul className="mt-4 divide-y divide-slate-800">
                  {topJobs.map(({ job, match }) => (
                    <li key={job.id}>
                      <Link
                        to="/jobs"
                        className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:text-blue-300"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-white">{job.title}</div>
                          <div className="truncate text-xs text-slate-400">
                            {job.company} · {job.workMode}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-emerald-400">
                          {match.score}%
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Stacked Interview + Upload CV */}
            <div className="flex flex-col gap-4 md:col-span-5">
              <Link
                to="/mock-interview"
                className="group flex flex-1 flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-5 transition-colors hover:border-blue-300 dark:border-slate-800 dark:bg-[#0F172A] dark:hover:border-blue-700"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
                    <Mic className="h-5 w-5" />
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
                <div className="mt-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Mock Interview</h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Practice rubric-scored questions probing your ATS skill gaps.
                  </p>
                </div>
              </Link>

              <Link
                to="/ats-checker"
                className="group flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-[#0F172A] dark:hover:border-blue-600 dark:hover:bg-blue-950/20"
              >
                <Upload className="h-5 w-5 text-blue-700 dark:text-blue-400" />
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                  Upload your CV
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  PDF, DOCX, or TXT · Instant ATS check
                </div>
              </Link>
            </div>
          </div>

          {/* Course Recommendations Row */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Course Recommendations
              </h2>
              <Link
                to="/courses"
                className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                View all courses →
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {CATALOG_COURSES.slice(0, 3).map((course, idx) => {
                const lessonCount = course.modules.flatMap((m) => m.lessons).length;
                return (
                  <Link
                    key={course.id}
                    to={`/youtube-learning?lesson=${course.modules[0]?.lessons[0]?.id ?? ''}`}
                    className="group overflow-hidden rounded-xl border border-slate-200/80 bg-white transition-colors hover:border-blue-300 dark:border-slate-800 dark:bg-[#0F172A] dark:hover:border-blue-700"
                  >
                    {idx === 0 ? (
                      <SafeImage
                        src={coursePythonImg}
                        alt={course.title}
                        fallbackTitle={course.category}
                        className="h-28 w-full object-cover"
                      />
                    ) : (
                      <div
                        className={`flex h-28 items-end bg-gradient-to-br p-4 ${COURSE_BAND_CLASSES[idx % COURSE_BAND_CLASSES.length]}`}
                      >
                        <span className="text-xs font-semibold">{course.category}</span>
                      </div>
                    )}
                    <div className="p-4">
                      <h3 className="line-clamp-2 text-sm font-semibold text-slate-900 group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-400">
                        {course.title}
                      </h3>
                      <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {course.level} · {lessonCount} lesson{lessonCount === 1 ? '' : 's'}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right 4-Column Calendar & Daily Focus Rail */}
        <div className="space-y-6 lg:col-span-4">
          <section className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
            <InteractiveISTCalendar
              activeDates={activeDates}
              taskDates={taskDates}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
            />
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">
                Selected: <strong className="font-mono text-slate-800 dark:text-slate-200">{selectedDate}</strong>
              </span>
              <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {selectedDateMinutes} min logged
              </span>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Today&rsquo;s Tasks
              </h2>
              <Link
                to="/study-planner"
                className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                Open planner
              </Link>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div className="h-full rounded-full bg-blue-600" style={{ width: `${taskPct}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {completedTasksCount} of {state.studyTasks.length} completed ({taskPct}%)
            </p>

            {pendingTasks.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                All scheduled tasks are complete. Add new revision blocks in Study Planner.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {pendingTasks.map((task) => (
                  <li key={task.id} className="flex items-start gap-2.5 py-2.5 text-xs">
                    <button
                      type="button"
                      aria-label={`Mark ${task.title} complete`}
                      onClick={() => void toggleStudyTask(task.id)}
                      className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-slate-300 text-white hover:border-blue-600 dark:border-slate-600"
                    >
                      {task.done && <Check className="h-3 w-3" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="leading-snug text-slate-800 dark:text-slate-200">{task.title}</div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                        Due {task.dueDate}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Career Passport
                </h2>
                <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {state.passportLedger.length} SHA-256 chained record{state.passportLedger.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                to="/passport"
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-center text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Verify ledger
              </Link>
              <Link
                to="/resume-builder"
                className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-center text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap dark:bg-slate-100 dark:text-slate-900"
              >
                Resume Studio
              </Link>
            </div>
          </section>
        </div>
      </div>

      <SampleDataNotice text="Exam dates, eligibility rules, and live vacancies change frequently — always verify final details on the linked official portals." />
    </div>
  );
}
