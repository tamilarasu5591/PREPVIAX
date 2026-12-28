import { useState, useMemo, useEffect, useCallback } from 'react';
import { ExternalLink, Bookmark, Check, Search, RefreshCw } from 'lucide-react';
import { CATALOG_EXAMS, CATALOG_SYLLABI } from '../data/catalog';
import { checkExamEligibility, toISTDateKey } from '../domain/core';
import { compareExamSyllabi } from '../domain/engines';
import { usePrepViax } from '../store/PrepViaxContext';
import { SampleDataNotice } from '../components/StateViews';
import { safeExternalHref } from '../domain/safeUrl';

type RefreshIntervalMs = 0 | 60_000 | 300_000 | 3_600_000;

interface LiveExamPortalInfo {
  id: string;
  applicationUrl: string;
  status: 'online' | 'protected' | 'unverified';
  httpStatus?: number;
  checkedAt: string;
}

function formatISTTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '--';
  }
}

export function ExamDirectoryPage({ mode }: { mode: 'govt' | 'private' }) {
  const { state, isBookmarked, toggleBookmark } = usePrepViax();
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [refreshIntervalMs, setRefreshIntervalMs] = useState<RefreshIntervalMs>(60_000);
  const [liveMap, setLiveMap] = useState<Record<string, LiveExamPortalInfo>>({});
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [todayIST, setTodayIST] = useState(() => toISTDateKey(new Date()));
  const [secondsToNext, setSecondsToNext] = useState<number>(60);

  const syncLivePortals = useCallback(async (force = false) => {
    setSyncing(true);
    setTodayIST(toISTDateKey(new Date()));
    try {
      const resp = await fetch(`/api/catalog/exams/live${force ? '?refresh=1' : ''}`);
      if (resp.ok) {
        const data = (await resp.json()) as {
          checkedAt?: string;
          items?: Record<string, LiveExamPortalInfo>;
        };
        if (data.items) setLiveMap(data.items);
        setLastSyncedAt(data.checkedAt || new Date().toISOString());
      }
    } catch {
      // Keep last known verified catalog links without disrupting browsing
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    void syncLivePortals(false);
  }, [syncLivePortals, mode]);

  useEffect(() => {
    if (refreshIntervalMs === 0) {
      setSecondsToNext(0);
      return;
    }
    const intervalSec = Math.round(refreshIntervalMs / 1000);
    setSecondsToNext(intervalSec);

    const countdownId = window.setInterval(() => {
      setSecondsToNext((prev) => {
        if (prev <= 1) {
          void syncLivePortals(true);
          return intervalSec;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(countdownId);
  }, [refreshIntervalMs, syncLivePortals]);

  const exams = useMemo(() => {
    return CATALOG_EXAMS.filter((e) =>
      mode === 'govt' ? e.category !== 'private-placement' : e.category === 'private-placement'
    )
      .filter((e) => (catFilter === 'all' ? true : e.category === catFilter))
      .filter((e) =>
        `${e.name} ${e.conductingBody} ${e.subjects.join(' ')}`.toLowerCase().includes(query.toLowerCase())
      );
  }, [mode, catFilter, query]);

  const nextSyncLabel =
    refreshIntervalMs === 0
      ? 'Auto-update paused'
      : secondsToNext >= 60
      ? `Next check in ${Math.floor(secondsToNext / 60)}m ${secondsToNext % 60}s`
      : `Next check in ${secondsToNext}s`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {mode === 'govt' ? 'Government Exams Directory' : 'Private Placement Practice Patterns'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {mode === 'govt'
              ? 'Indicative eligibility checks use your profile DOB & qualification. Every apply button opens the official online application portal directly.'
              : 'Configurable PrepViax practice patterns paired with direct official fresher application portals.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-[#0F172A]">
          <span className="text-slate-600 dark:text-slate-300">
            {lastSyncedAt ? `Updated ${formatISTTime(lastSyncedAt)} IST` : 'Checking portals...'}
          </span>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {nextSyncLabel}
          </span>
          <select
            aria-label="Auto-update interval"
            value={refreshIntervalMs}
            onChange={(e) => setRefreshIntervalMs(Number(e.target.value) as RefreshIntervalMs)}
            className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value={60_000}>Every 1 min</option>
            <option value={300_000}>Every 5 min</option>
            <option value={3_600_000}>Every 1 hour</option>
            <option value={0}>Manual only</option>
          </select>
          <button
            type="button"
            onClick={() => {
              if (refreshIntervalMs > 0) setSecondsToNext(Math.round(refreshIntervalMs / 1000));
              void syncLivePortals(true);
            }}
            disabled={syncing}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <SampleDataNotice text="Verify final exam dates, eligibility rules, and live vacancies directly on the linked official application portal." />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            aria-label="Search exams"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search exam, body, or subject..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        {mode === 'govt' && (
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/70">
            {[
              { id: 'all', label: 'All' },
              { id: 'government-central', label: 'Central' },
              { id: 'government-tamilnadu', label: 'Tamil Nadu' },
              { id: 'government-banking', label: 'Banking' },
              { id: 'government-railway', label: 'Railway' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCatFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  catFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {exams.map((exam) => {
          const elig =
            mode === 'govt'
              ? checkExamEligibility(state.profile, exam, todayIST)
              : null;
          const saved = isBookmarked('exam', exam.id);
          const live = liveMap[exam.id];
          const applyUrl = safeExternalHref(
            live?.applicationUrl || exam.applicationUrl || exam.notificationUrl || exam.officialWebsite
          );
          const portalStatusText =
            live?.status === 'online'
              ? 'Application portal online'
              : live?.status === 'protected'
              ? 'Open directly to verify'
              : 'Verify on official portal';
          const portalStatusColor =
            live?.status === 'online'
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-amber-700 dark:text-amber-400';

          return (
            <article
              key={exam.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {exam.conductingBody} · Last checked {live?.checkedAt ? formatISTTime(live.checkedAt) + ' IST' : exam.lastVerifiedDate}
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                      {exam.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleBookmark({ kind: 'exam', refId: exam.id, title: exam.name })}
                    aria-label={saved ? `Remove bookmark for ${exam.name}` : `Bookmark ${exam.name}`}
                    className={`rounded-lg p-1.5 transition-colors ${
                      saved ? 'text-blue-700 dark:text-blue-400' : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    <Bookmark className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <div><strong>Qualification:</strong> {exam.qualification.join(', ')}</div>
                  <div><strong>Stages:</strong> {exam.selectionProcess.join(' → ')}</div>
                  <div><strong>Subjects:</strong> {exam.subjects.join(' · ')}</div>
                  {exam.negativeMarking && <div><strong>Negative marking:</strong> {exam.negativeMarking}</div>}
                  {exam.cycleSchedule && (
                    <div className="mt-2 rounded-md border border-blue-200/70 bg-blue-50/70 px-2.5 py-1.5 text-[11px] font-medium text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
                      <strong>2026–2027 Cycle:</strong> {exam.cycleSchedule}
                    </div>
                  )}
                </div>

                {elig && (
                  <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60">
                    <span className={`font-semibold ${
                      elig.eligible === true
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : elig.eligible === false
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}>
                      {elig.eligible === true
                        ? 'Indicative status: Likely eligible'
                        : elig.eligible === false
                        ? 'Indicative status: May not meet baseline'
                        : 'Indicative status: Indeterminate (complete profile)'}
                    </span>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600 dark:text-slate-400">
                      {elig.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <span className={`font-medium ${portalStatusColor}`}>{portalStatusText}</span>
                {applyUrl && (
                  <a
                    href={applyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    Apply on Official Portal
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function ExamSyllabusPage() {
  const { state, toggleOverlapComplete } = usePrepViax();
  const [selectedExamId, setSelectedExamId] = useState(CATALOG_SYLLABI[0].examId);
  const syl = CATALOG_SYLLABI.find((s) => s.examId === selectedExamId) || CATALOG_SYLLABI[0];
  const examMeta = CATALOG_EXAMS.find((e) => e.id === syl.examId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Structured Exam Syllabus
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Exam → Version → Stage → Paper → Subject → Unit → Topic → Subtopic with canonical overlap IDs.
          </p>
        </div>
        <select
          aria-label="Choose exam syllabus"
          value={selectedExamId}
          onChange={(e) => setSelectedExamId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          {CATALOG_SYLLABI.map((s) => {
            const meta = CATALOG_EXAMS.find((e) => e.id === s.examId);
            return <option key={s.examId} value={s.examId}>{meta?.name || s.examId}</option>;
          })}
        </select>
      </div>

      <SampleDataNotice text={`Syllabus version: ${syl.version} · Stage: ${syl.stage} · Verify updates on ${examMeta?.officialWebsite || 'official portal'}.`} />

      <div className="space-y-5">
        {syl.papers.map((paper) =>
          paper.subjects.map((subject) => (
            <section
              key={subject.id}
              className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]"
            >
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {paper.name} · {subject.name}
              </h2>
              <div className="mt-4 space-y-4">
                {subject.units.map((unit) => (
                  <div key={unit.id}>
                    <div className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                      Unit: {unit.name}
                    </div>
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                      {unit.topics.map((topic) => {
                        const done = state.completedOverlapIds.includes(topic.overlapGroupId);
                        return (
                          <div key={topic.id} className="flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center">
                            <div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => toggleOverlapComplete(topic.overlapGroupId)}
                                  aria-label={`Mark ${topic.name} complete`}
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                                    done
                                      ? 'border-emerald-600 bg-emerald-600 text-white'
                                      : 'border-slate-300 dark:border-slate-600'
                                  }`}
                                >
                                  {done && <Check className="h-3.5 w-3.5" />}
                                </button>
                                <span className={`text-sm font-medium ${done ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-slate-100'}`}>
                                  {topic.name}
                                </span>
                              </div>
                              <p className="mt-1 pl-7 text-xs text-slate-500 dark:text-slate-400">
                                {topic.subtopics.join(' · ')}
                              </p>
                            </div>
                            <div className="pl-7 text-xs text-slate-500 tabular-nums sm:pl-0 sm:text-right dark:text-slate-400">
                              <div className="font-mono text-[11px]">{topic.overlapGroupId}</div>
                              <div>{topic.difficulty} · ~{topic.estimatedHours}h</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}

export function SyllabusComparePage() {
  const { state, toggleOverlapComplete } = usePrepViax();
  const [selectedIds, setSelectedIds] = useState<string[]>(['exam-ssc-cgl', 'exam-tnpsc-group4', 'exam-ibps-po']);

  const toggleExam = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.length > 2
          ? prev.filter((x) => x !== id)
          : prev
        : prev.length < 4
        ? [...prev, id]
        : prev
    );
  };

  const selectedExams = useMemo(
    () => CATALOG_EXAMS.filter((e) => selectedIds.includes(e.id)),
    [selectedIds]
  );
  const result = useMemo(
    () => compareExamSyllabi(selectedExams, CATALOG_SYLLABI, state.completedOverlapIds),
    [selectedExams, state.completedOverlapIds]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Multi-Exam Syllabus Overlap &amp; Synergy Planner
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Compare 2–4 exams using reviewed canonical <code className="font-mono text-xs">overlapGroupId</code> mappings — never fuzzy name matching alone.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {CATALOG_SYLLABI.map((s) => {
          const exam = CATALOG_EXAMS.find((e) => e.id === s.examId);
          if (!exam) return null;
          const active = selectedIds.includes(exam.id);
          return (
            <button
              key={exam.id}
              type="button"
              onClick={() => toggleExam(exam.id)}
              className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {active ? '✓ ' : '+ '}
              {exam.name.split('(')[0].trim()}
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Combined Completion', value: `${result.combinedCompletionPct}%` },
          { label: 'Common Overlap Topics', value: String(result.commonTopics.length) },
          { label: 'Combined Unique Hours', value: `${result.combinedUniqueHours} hrs` },
          { label: 'Estimated Hours Saved', value: `${result.estimatedHoursSaved} hrs` },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
            <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0F172A]">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Common High-Synergy Topics (Study Once, Reuse Across Exams)
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">Done</th>
                <th className="py-2 pr-4 font-medium">Topic</th>
                <th className="py-2 pr-4 font-medium">Overlap ID</th>
                <th className="py-2 pr-4 font-medium">Shared By</th>
                <th className="py-2 text-right font-medium">Est. Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {result.commonTopics.map((topic) => (
                <tr key={topic.overlapGroupId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-4">
                    <input
                      type="checkbox"
                      aria-label={`Mark ${topic.name} complete`}
                      checked={topic.completed}
                      onChange={() => toggleOverlapComplete(topic.overlapGroupId)}
                      className="h-4 w-4 accent-blue-700"
                    />
                  </td>
                  <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">{topic.name}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-slate-500 dark:text-slate-400">{topic.overlapGroupId}</td>
                  <td className="py-2.5 pr-4 text-xs text-slate-600 dark:text-slate-300">
                    {topic.coveredByExamIds
                      .map((id) => CATALOG_EXAMS.find((e) => e.id === id)?.name.split('(')[0].trim() || id)
                      .join(' · ')}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {topic.estimatedHours}h
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {selectedExams.map((exam) => {
          const specifics = result.specificByExam[exam.id] || [];
          return (
            <section
              key={exam.id}
              className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Exam-Specific: {exam.name.split('(')[0].trim()}
              </h3>
              {specifics.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">All listed topics overlap with your other selected exams.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs">
                  {specifics.map((sp) => (
                    <li key={sp.overlapGroupId} className="flex items-center justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-300">{sp.name}</span>
                      <span className="font-mono tabular-nums text-slate-500">{sp.estimatedHours}h</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
