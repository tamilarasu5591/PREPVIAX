import { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronRight,
  Clock,
  Lock,
  RotateCcw,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { CATALOG_TESTS, CATALOG_QUESTIONS_PUBLIC } from '../data/catalog';
import { apiRequest } from '../data/apiClient';
import { usePrepViax } from '../store/PrepViaxContext';
import { SampleDataNotice, ErrorState, EmptyState } from '../components/StateViews';
import { CountdownRing, DonutBreakdownChart } from '../components/DataVizPrimitives';
import type { AssessmentHistoryItem, CatalogTest } from '../domain/types';

interface ServerSubmissionResponse extends AssessmentHistoryItem {
  pressure?: {
    timeWastedOnWrongSec: number;
    avgTimeCorrectSec: number;
    negativeMarksLost: number;
    lowConfidenceWrongCount?: number;
    marksSavedIfSkipped?: number;
    riskWarnings: string[];
  };
}

const CONFIDENCE_OPTIONS: Array<{ value: 1 | 2 | 3 | 4 | 5; label: string }> = [
  { value: 1, label: 'Guess (1)' },
  { value: 2, label: 'Unsure (2)' },
  { value: 3, label: 'OK (3)' },
  { value: 4, label: 'Sure (4)' },
  { value: 5, label: 'Certain (5)' },
];

export function MockTestsPage() {
  const { user, state, recordAssessmentResult, addMistakeNote } = usePrepViax();
  const [activeTest, setActiveTest] = useState<CatalogTest | null>(null);
  const [customQuestionIds, setCustomQuestionIds] = useState<string[] | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [confidences, setConfidences] = useState<Record<string, 1 | 2 | 3 | 4 | 5>>({});
  const [reviewFlags, setReviewFlags] = useState<Record<string, boolean>>({});
  const [visitedIds, setVisitedIds] = useState<Record<string, boolean>>({});
  const [timeSpent, setTimeSpent] = useState<Record<string, number>>({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ServerSubmissionResponse | null>(null);
  const [localSummary, setLocalSummary] = useState<{
    attempted: number;
    total: number;
    totalTimeSec: number;
  } | null>(null);
  const startRef = useRef<number>(0);
  const autoSubmittedRef = useRef(false);

  const testQuestions = activeTest
    ? customQuestionIds
      ? customQuestionIds
          .map((id) => CATALOG_QUESTIONS_PUBLIC.find((q) => q.id === id))
          .filter((q): q is (typeof CATALOG_QUESTIONS_PUBLIC)[number] => Boolean(q))
      : CATALOG_QUESTIONS_PUBLIC.filter((q) => q.testSetId === activeTest.id)
    : [];
  const currentQ = testQuestions[qIdx];

  useEffect(() => {
    if (currentQ) {
      setVisitedIds((prev) => (prev[currentQ.id] ? prev : { ...prev, [currentQ.id]: true }));
    }
  }, [currentQ]);

  useEffect(() => {
    if (!activeTest || result || localSummary) return;
    const interval = window.setInterval(() => {
      setRemainingSec((s) => (s > 0 ? s - 1 : 0));
      if (currentQ) {
        setTimeSpent((prev) => ({ ...prev, [currentQ.id]: (prev[currentQ.id] ?? 0) + 1 }));
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeTest, currentQ, result, localSummary]);

  const startTest = (test: CatalogTest, questionIdsOverride?: string[]) => {
    const ids = questionIdsOverride ?? null;
    const firstQ = ids
      ? CATALOG_QUESTIONS_PUBLIC.find((q) => q.id === ids[0])
      : CATALOG_QUESTIONS_PUBLIC.find((q) => q.testSetId === test.id);
    setActiveTest(test);
    setCustomQuestionIds(ids);
    setQIdx(0);
    setAnswers({});
    setConfidences({});
    setReviewFlags({});
    setVisitedIds(firstQ ? { [firstQ.id]: true } : {});
    setTimeSpent({});
    setRemainingSec(test.durationMinutes * 60);
    setResult(null);
    setLocalSummary(null);
    setError('');
    startRef.current = Date.now();
    autoSubmittedRef.current = false;
  };

  const weakOrDueNodes = useMemo(() => {
    const nowIso = new Date().toISOString();
    return state.masteryNodes.filter((n) => n.nextReviewAt <= nowIso || n.score < 70);
  }, [state.masteryNodes]);
  const weakOverlapSet = useMemo(() => new Set(weakOrDueNodes.map((n) => n.overlapGroupId)), [weakOrDueNodes]);
  const mistakeTopicSet = useMemo(
    () => new Set(state.mistakeNotes.filter((m) => !m.mastered).map((m) => m.topic.toLowerCase())),
    [state.mistakeNotes]
  );
  const customDrillQuestions = useMemo(
    () =>
      CATALOG_QUESTIONS_PUBLIC.filter(
        (q) => weakOverlapSet.has(q.overlapGroupId) || mistakeTopicSet.has(q.topic.toLowerCase())
      ).slice(0, 8),
    [weakOverlapSet, mistakeTopicSet]
  );

  const startWeakTopicDrill = () => {
    if (customDrillQuestions.length === 0) return;
    const drillTest: CatalogTest = {
      id: 'custom-weak-topics-drill',
      examId: 'exam-ssc-cgl',
      title: 'Due & Weak Topics Targeted Drill',
      category: 'diagnostic',
      durationMinutes: Math.max(5, Math.ceil(customDrillQuestions.length * 1.5)),
      totalQuestions: customDrillQuestions.length,
      sections: Array.from(new Set(customDrillQuestions.map((q) => q.topic))),
      markingScheme: { correct: 1, incorrect: -0.25, unattempted: 0 },
      status: 'custom',
      sourceType: 'original-practice',
    };
    startTest(drillTest, customDrillQuestions.map((q) => q.id));
  };

  const handleSubmit = async () => {
    if (!activeTest) return;
    setError('');
    const totalTimeSec = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));

    if (!user) {
      const attempted = Object.values(answers).filter((v) => v !== null && v !== undefined).length;
      setLocalSummary({ attempted, total: testQuestions.length, totalTimeSec });
      return;
    }

    setSubmitting(true);
    try {
      const graded = customQuestionIds
        ? await apiRequest<ServerSubmissionResponse>('/api/assessments/submit-custom', {
            method: 'POST',
            body: {
              title: activeTest.title,
              questionIds: customQuestionIds,
              answers,
              timeSpentByQuestion: timeSpent,
              confidenceByQuestion: confidences,
              totalTimeSec,
            },
          })
        : await apiRequest<ServerSubmissionResponse>('/api/assessments/submit', {
            method: 'POST',
            body: {
              testId: activeTest.id,
              answers,
              timeSpentByQuestion: timeSpent,
              confidenceByQuestion: confidences,
              totalTimeSec,
            },
          });
      setResult(graded);
      await recordAssessmentResult(graded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit test for grading.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRef = useRef(handleSubmit);
  handleSubmitRef.current = handleSubmit;

  useEffect(() => {
    if (!activeTest || result || localSummary || submitting) return;
    if (remainingSec === 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      void handleSubmitRef.current();
    }
  }, [remainingSec, activeTest, result, localSummary, submitting]);

  if (activeTest && result) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Server-Graded Assessment Review
            </p>
            <h1 className="mt-0.5 font-display text-2xl font-bold text-slate-900 dark:text-white">
              {activeTest.title}
            </h1>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => startTest(activeTest, customQuestionIds ?? undefined)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Re-attempt
            </button>
            <button
              type="button"
              onClick={() => setActiveTest(null)}
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              Back to Mock Tests
            </button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            {[
              { label: 'Final Score', value: `${result.score} / ${result.maxScore}` },
              { label: 'Accuracy', value: `${result.accuracyPct}%` },
              { label: 'Avg Time / Correct', value: `${result.pressure?.avgTimeCorrectSec ?? 0}s` },
              { label: 'Time Wasted on Wrong', value: `${result.pressure?.timeWastedOnWrongSec ?? 0}s` },
            ].map((k) => (
              <div
                key={k.label}
                className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]"
              >
                <div className="text-xs text-slate-500 dark:text-slate-400">{k.label}</div>
                <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {k.value}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-[#0F172A]">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
              Attempt Distribution
            </h2>
            <DonutBreakdownChart
              centerValue={`${result.accuracyPct}%`}
              centerLabel="Accuracy"
              size={126}
              segments={[
                { label: 'Correct', value: result.correctCount, stroke: '#10B981', dotClass: 'bg-emerald-500' },
                { label: 'Incorrect', value: result.incorrectCount, stroke: '#EF4444', dotClass: 'bg-red-500' },
                { label: 'Skipped', value: result.unattemptedCount, stroke: '#94A3B8', dotClass: 'bg-slate-400' },
              ]}
            />
          </div>
        </div>

        {result.pressure && result.pressure.riskWarnings.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              Time-Management &amp; Negative Marking Report
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {result.pressure.riskWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-3">
          {(result.perQuestion || []).map((pq, idx) => (
            <div
              key={pq.questionId}
              className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {pq.isCorrect ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" /> Correct
                    </span>
                  ) : pq.selectedIndex === null ? (
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <SkipForward className="h-4 w-4" /> Unattempted
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400">
                      <XCircle className="h-4 w-4" /> Incorrect
                    </span>
                  )}
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Q{idx + 1} · {pq.topic} · {pq.timeSpentSec}s spent
                    {pq.confidence ? ` · Confidence ${pq.confidence}/5` : ''}
                  </span>
                </div>
                {!pq.isCorrect && (
                  <button
                    type="button"
                    onClick={() =>
                      void addMistakeNote({
                        questionId: pq.questionId,
                        topic: pq.topic,
                        note: pq.explanation,
                        mastered: false,
                      })
                    }
                    className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    + Save to Mistake Notebook
                  </button>
                )}
              </div>
              {pq.prompt && (
                <p className="mt-2 text-sm font-medium text-slate-900 dark:text-white">
                  {pq.prompt}
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                <span className={pq.isCorrect ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}>
                  Your answer:{' '}
                  <strong>
                    {pq.selectedIndex !== null ? pq.options?.[pq.selectedIndex] ?? `Option ${pq.selectedIndex + 1}` : 'Skipped'}
                  </strong>
                </span>
                {!pq.isCorrect && pq.correctIndex >= 0 && (
                  <span className="text-emerald-700 dark:text-emerald-400">
                    Correct answer: <strong>{pq.options?.[pq.correctIndex] ?? `Option ${pq.correctIndex + 1}`}</strong>
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Explanation: {pq.explanation}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (activeTest && localSummary) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-slate-200/80 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#0F172A]">
        <Lock className="mx-auto h-9 w-9 text-blue-700 dark:text-blue-400" />
        <h2 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
          Answer Keys Are Server-Protected
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          You completed {localSummary.attempted} of {localSummary.total} questions in{' '}
          {localSummary.totalTimeSec}s while signed out. PrepViax isolates answer keys on
          the server — sign in to submit for official grading, explanations, FSRS mastery updates,
          and your SHA-256 Career Passport record.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to="/auth"
            className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
          >
            Sign In to Grade
          </Link>
          <button
            type="button"
            onClick={() => setActiveTest(null)}
            className="rounded-lg border border-slate-300 px-5 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
          >
            Back to Tests
          </button>
        </div>
      </div>
    );
  }

  if (activeTest && currentQ) {
    const selected = answers[currentQ.id] ?? null;
    const isMarked = Boolean(reviewFlags[currentQ.id]);
    const isNegMarking = activeTest.markingScheme.incorrect < 0;
    const remMin = Math.floor(remainingSec / 60);
    const remSec = remainingSec % 60;

    const attemptedCount = testQuestions.filter(
      (q) => answers[q.id] !== undefined && answers[q.id] !== null
    ).length;
    const reviewCount = testQuestions.filter((q) => Boolean(reviewFlags[q.id])).length;
    const notAttemptedVisitedCount = testQuestions.filter(
      (q) => visitedIds[q.id] && (answers[q.id] === undefined || answers[q.id] === null) && !reviewFlags[q.id]
    ).length;
    const unvisitedCount = testQuestions.length - testQuestions.filter((q) => visitedIds[q.id]).length;

    return (
      <div className="space-y-5">
        {/* Breadcrumb Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => setActiveTest(null)}
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Mock Simulator
            </button>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="truncate font-medium text-slate-700 dark:text-slate-300">
              {currentQ.section}
            </span>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="truncate font-semibold text-slate-900 dark:text-white">
              {currentQ.topic}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            className="rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60 whitespace-nowrap"
          >
            {submitting ? 'Grading...' : 'End & Submit Exam'}
          </button>
        </div>

        {error && <ErrorState message={error} />}

        {isNegMarking && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              Negative marking active: +{activeTest.markingScheme.correct} correct,{' '}
              {activeTest.markingScheme.incorrect} incorrect, 0 skipped.
            </span>
          </div>
        )}

        {/* Real-Time MCQ Split Layout */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left 8-Col Question Card */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-6 lg:col-span-8 dark:border-slate-800 dark:bg-[#0F172A]">
            <div>
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <span className="rounded-lg bg-blue-700 px-3 py-1 font-mono text-xs font-semibold tabular-nums text-white dark:bg-blue-600">
                    Q{qIdx + 1} / {testQuestions.length}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Single Choice · {currentQ.difficulty} ·{' '}
                    <span className="font-mono tabular-nums">{timeSpent[currentQ.id] ?? 0}s</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setReviewFlags((prev) => ({ ...prev, [currentQ.id]: !prev[currentQ.id] }))
                  }
                  aria-label={isMarked ? 'Remove review flag' : 'Mark question for review'}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    isMarked
                      ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Bookmark className="h-3.5 w-3.5" fill={isMarked ? 'currentColor' : 'none'} />
                  <span className="hidden sm:inline">{isMarked ? 'Flagged' : 'Flag for Review'}</span>
                </button>
              </div>

              <h2 className="mt-5 text-base font-medium leading-relaxed text-slate-900 dark:text-white">
                {currentQ.prompt}
              </h2>

              <div className="mt-5 space-y-3">
                {currentQ.options.map((opt, oi) => {
                  const isSelected = selected === oi;
                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: oi }))}
                      className={`group flex w-full items-center gap-4 rounded-xl border p-4 text-left text-sm transition-colors ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/70 text-blue-950 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-100'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold transition-colors ${
                          isSelected
                            ? 'bg-blue-700 text-white dark:bg-blue-600'
                            : 'bg-amber-500/15 text-amber-800 group-hover:bg-amber-500/25 dark:bg-amber-500/20 dark:text-amber-300'
                        }`}
                      >
                        {String.fromCharCode(65 + oi)}
                      </span>
                      <span className="flex-1 leading-snug">{opt}</span>
                      <span
                        className={`h-4 w-4 shrink-0 rounded-full border-2 ${
                          isSelected
                            ? 'border-blue-700 bg-blue-700 dark:border-blue-400 dark:bg-blue-400'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Confidence (feeds FSRS &amp; No-Guess check):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CONFIDENCE_OPTIONS.map((opt) => {
                    const active = (confidences[currentQ.id] ?? 3) === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setConfidences((prev) => ({ ...prev, [currentQ.id]: opt.value }))
                        }
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: null }))}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                Clear response
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={qIdx === 0}
                  onClick={() => setQIdx((i) => Math.max(0, i - 1))}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Previous
                </button>
                {qIdx < testQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setQIdx((i) => Math.min(testQuestions.length - 1, i + 1))}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Save &amp; Next
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSubmit()}
                    disabled={submitting}
                    className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
                  >
                    Submit Test
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right 4-Col Circular Countdown Timers + Question Overview Palette */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
              <h3 className="text-center text-xs font-semibold text-slate-600 dark:text-slate-300">
                Time Left
              </h3>
              <div className="mt-4 flex items-center justify-center gap-6">
                <CountdownRing
                  value={remMin}
                  max={activeTest.durationMinutes}
                  unit="Min"
                  colorClass={remMin < 2 ? 'stroke-red-500' : 'stroke-rose-500 dark:stroke-rose-400'}
                />
                <CountdownRing
                  value={remSec}
                  max={60}
                  unit="Sec"
                  colorClass="stroke-amber-500 dark:stroke-amber-400"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Question Overview
              </h3>
              <div className="mt-3 grid grid-cols-5 gap-2">
                {testQuestions.map((tq, idx) => {
                  const answered = answers[tq.id] !== undefined && answers[tq.id] !== null;
                  const flagged = Boolean(reviewFlags[tq.id]);
                  const visited = Boolean(visitedIds[tq.id]);

                  let paletteCls =
                    'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400';
                  if (flagged && answered) {
                    paletteCls = 'border-blue-600 bg-blue-600 text-white';
                  } else if (flagged) {
                    paletteCls = 'border-amber-500 bg-amber-500 text-white';
                  } else if (answered) {
                    paletteCls = 'border-emerald-600 bg-emerald-600 text-white';
                  } else if (visited) {
                    paletteCls = 'border-rose-500 bg-rose-500 text-white';
                  }

                  return (
                    <button
                      key={tq.id}
                      type="button"
                      onClick={() => setQIdx(idx)}
                      aria-label={`Question ${idx + 1}`}
                      className={`h-9 rounded-full border font-mono text-xs font-semibold tabular-nums transition-transform ${paletteCls} ${
                        idx === qIdx ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-[#0F172A]' : ''
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" aria-hidden="true" />
                  <span>Attempted ({attemptedCount})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" aria-hidden="true" />
                  <span>Skipped ({notAttemptedVisitedCount})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden="true" />
                  <span>Review ({reviewCount})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900" aria-hidden="true" />
                  <span>Not viewed ({unvisitedCount})</span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Mock Test Simulator
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Select a timed practice set with per-question tracking, negative-marking cautions, and server-side answer key protection.
          </p>
        </div>
        <Link
          to="/assessments"
          className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap dark:text-blue-400"
        >
          View results history →
        </Link>
      </div>

      <SampleDataNotice text="Original PrepViax practice questions — do not reproduce official exam papers. Explanations release only after submission." />

      {customDrillQuestions.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-blue-200 bg-blue-50/60 p-5 dark:border-blue-900/60 dark:bg-blue-950/30">
          <div>
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              Adaptive FSRS Drill · Negative Marking Mode (+1 / −0.25)
            </p>
            <h2 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-white">
              Re-test Due &amp; Weak Topics ({customDrillQuestions.length} targeted Qs)
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Focused on {Array.from(new Set(customDrillQuestions.map((q) => q.topic))).slice(0, 4).join(', ')} from your Knowledge Graph and Mistake Notebook.
            </p>
          </div>
          <button
            type="button"
            onClick={startWeakTopicDrill}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600"
          >
            Start Targeted Drill
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {CATALOG_TESTS.map((test) => {
          const count = CATALOG_QUESTIONS_PUBLIC.filter((q) => q.testSetId === test.id).length;
          const prevAttempt = state.assessmentHistory.find((h) => h.testId === test.id);
          return (
            <article
              key={test.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-5 transition-colors hover:border-blue-300 dark:border-slate-800 dark:bg-[#0F172A] dark:hover:border-blue-700"
            >
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {test.category} · {test.durationMinutes} min · {count} Qs
                </p>
                <h2 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-white">
                  {test.title}
                </h2>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                  {test.sections.join(' · ')}
                </p>
                <div className="mt-3 flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  <span>
                    +{test.markingScheme.correct} correct · {test.markingScheme.incorrect} wrong · 0 skip
                  </span>
                </div>
                {prevAttempt && (
                  <p className="mt-2 font-mono text-xs font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                    Last attempt: {prevAttempt.score}/{prevAttempt.maxScore} ({prevAttempt.accuracyPct}%)
                  </p>
                )}
              </div>

              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => startTest(test)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  {prevAttempt ? 'Re-attempt Test' : 'Start Test'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function AssessmentsHistoryPage() {
  const { state } = usePrepViax();
  const navigate = useNavigate();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Assessments &amp; Results History
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Review past mock test scores, accuracy trends, and time spent per attempt.
        </p>
      </div>

      {state.assessmentHistory.length === 0 ? (
        <EmptyState
          title="No completed assessments yet"
          description="Take the PrepViax Diagnostic Assessment or any timed mock to populate your score history and FSRS mastery graph."
          actionLabel="Go to Mock Simulator"
          onAction={() => navigate('/mock-tests')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-[#0F172A]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="px-4 py-3 font-medium">Assessment</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 text-right font-medium">Score</th>
                <th className="px-4 py-3 text-right font-medium">Accuracy</th>
                <th className="px-4 py-3 text-right font-medium">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.assessmentHistory.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                    {item.testTitle}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500">
                    {item.submittedAt.slice(0, 10)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {item.score}/{item.maxScore}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {item.accuracyPct}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {item.totalTimeSec}s
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
