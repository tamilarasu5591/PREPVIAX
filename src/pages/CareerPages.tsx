import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, ExternalLink, ShieldCheck, CheckCircle2, AlertTriangle, Trash2, Download } from 'lucide-react';
import { CATALOG_JOBS } from '../data/catalog';
import { computeJobSkillMatch } from '../domain/core';
import { verifyPassportChain } from '../domain/engines';
import { safeExternalHref } from '../domain/safeUrl';
import { usePrepViax } from '../store/PrepViaxContext';
import { SampleDataNotice, EmptyState } from '../components/StateViews';
import { CircularProgressRing } from '../components/DataVizPrimitives';
import { jsPDF } from 'jspdf';
import type { ApplicationItem } from '../domain/types';

export function JobExplorerPage() {
  const { state, isBookmarked, toggleBookmark, addApplication } = usePrepViax();
  const [filterMode, setFilterMode] = useState<'all' | 'Remote' | 'Hybrid' | 'On-site'>('all');

  const jobs = CATALOG_JOBS.filter((j) => (filterMode === 'all' ? true : j.workMode === filterMode));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Official Career Portals &amp; Skill Match
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Verified official recruitment portals with role-family skill benchmarks (<code className="font-mono text-xs">js→javascript</code>, <code className="font-mono text-xs">py→python</code>).
          </p>
        </div>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/70">
          {(['all', 'Remote', 'Hybrid', 'On-site'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setFilterMode(m)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                filterMode === m ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {m === 'all' ? 'All modes' : m}
            </button>
          ))}
        </div>
      </div>

      <SampleDataNotice text="These links open real official portals directly. Live vacancies, deadlines, and pay vary — always confirm active openings on the official site." />

      <div className="grid gap-4 md:grid-cols-2">
        {jobs.map((job) => {
          const match = computeJobSkillMatch(state.profile.skills, job);
          const saved = isBookmarked('job', job.id);
          return (
            <article key={job.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {job.company} · {job.location} · {job.workMode}
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">{job.title}</h2>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-sm font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                      {match.score}% match
                    </span>
                    <button
                      type="button"
                      aria-label={saved ? 'Remove bookmark' : 'Bookmark job'}
                      onClick={() => void toggleBookmark({ kind: 'job', refId: job.id, title: job.title })}
                      className={saved ? 'text-blue-700 dark:text-blue-400' : 'text-slate-400 hover:text-slate-700'}
                    >
                      <Bookmark className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>
                <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <div><strong>Qualification:</strong> {job.qualification} · <strong>Exp:</strong> {job.experience}</div>
                  <div><strong>Matched:</strong> {match.matched.join(', ') || 'None'}</div>
                  <div className="text-red-700 dark:text-red-400"><strong>Missing:</strong> {match.missing.join(', ') || 'None'}</div>
                  {match.bonus.length > 0 && <div className="text-emerald-700 dark:text-emerald-400"><strong>Bonus:</strong> {match.bonus.join(', ')}</div>}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                {state.applications.some((a) => a.title === job.title && a.company === job.company) ? (
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">
                    Tracked ✓
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      void addApplication({
                        title: job.title,
                        company: job.company,
                        stage: 'saved',
                        url: job.applicationUrl,
                      })
                    }
                    className="font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    + Track in Applications
                  </button>
                )}
                {safeExternalHref(job.applicationUrl) && (
                  <a href={safeExternalHref(job.applicationUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-slate-600 hover:underline dark:text-slate-400">
                    Official portal <ExternalLink className="h-3.5 w-3.5" />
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

export function SkillGapPage() {
  const { state } = usePrepViax();
  const navigate = useNavigate();
  const report = state.latestAtsReport;

  const totalReq = report ? report.foundSkills.length + report.missingSkills.length : 0;
  const keywordMatch = report?.keywordMatchPct ?? 0;
  const structureFactor = report?.factors.find((f) => f.label.toLowerCase().includes('structure'))?.score ?? 0;
  const impactFactor =
    report?.factors.find((f) => {
      const l = f.label.toLowerCase();
      return l.includes('achievement') || l.includes('impact') || l.includes('quantif');
    })?.score ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Skill Gap Analyzer
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Visual coverage from your ATS scan linked directly to YouTube LMS and mock interviews.
          </p>
        </div>
        {report && (
          <Link
            to="/ats-checker"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200"
          >
            Re-run ATS Scan
          </Link>
        )}
      </div>

      {!report ? (
        <EmptyState
          title="No ATS gap report yet"
          description="Run a resume vs. job description scan in ATS Checker to generate donut coverage rings and a prioritized gap-closing plan."
          actionLabel="Open ATS Checker"
          onAction={() => navigate('/ats-checker')}
        />
      ) : (
        <>
          {/* Syce.ai Top Overall Career Readiness Bar */}
          <section className="rounded-xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#0F172A]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Overall Role Readiness Estimate
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {report.foundSkills.length} of {totalReq} required JD skill(s) matched · Heuristic estimate only
                </p>
              </div>
              <span className="font-mono text-2xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
                {report.overallScore}/100
              </span>
            </div>
            <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-600 transition-[width] duration-300"
                style={{ width: `${Math.max(4, report.overallScore)}%` }}
              />
            </div>
          </section>

          {/* 3-Column Donut Coverage Cards */}
          <div className="grid gap-4 md:grid-cols-3">
            <article className="flex flex-col items-center rounded-xl border border-slate-200/80 bg-white p-6 text-center dark:border-slate-800 dark:bg-[#0F172A]">
              <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                Skills Analysis
              </h3>
              <CircularProgressRing
                value={keywordMatch}
                size={108}
                strokeWidth={10}
                colorClass="stroke-blue-600 dark:stroke-blue-400"
                sublabel="JD Match"
              />
              <p className="mt-4 text-xs text-slate-600 dark:text-slate-400">
                Found: <strong className="text-emerald-700 dark:text-emerald-400">{report.foundSkills.length}</strong> · Missing:{' '}
                <strong className="text-rose-700 dark:text-rose-400">{report.missingSkills.length}</strong>
              </p>
            </article>

            <article className="flex flex-col items-center rounded-xl border border-slate-200/80 bg-white p-6 text-center dark:border-slate-800 dark:bg-[#0F172A]">
              <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                Resume Structure
              </h3>
              <CircularProgressRing
                value={structureFactor}
                size={108}
                strokeWidth={10}
                colorClass="stroke-emerald-600 dark:stroke-emerald-400"
                sublabel="Readability"
              />
              <p className="mt-4 text-xs text-slate-600 dark:text-slate-400">
                Sections, formatting, and contact completeness.
              </p>
            </article>

            <article className="flex flex-col items-center rounded-xl border border-slate-200/80 bg-white p-6 text-center dark:border-slate-800 dark:bg-[#0F172A]">
              <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                Impact &amp; Metrics
              </h3>
              <CircularProgressRing
                value={impactFactor}
                size={108}
                strokeWidth={10}
                colorClass="stroke-amber-500 dark:stroke-amber-400"
                sublabel="Clarity"
              />
              <p className="mt-4 text-xs text-slate-600 dark:text-slate-400">
                Action verbs and verified measurable outcomes.
              </p>
            </article>
          </div>

          {/* Prioritized Gap Action Cards */}
          <div className="grid gap-4 md:grid-cols-2">
            {report.gapClosingPlan.map((g) => (
              <div key={g.skill} className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">{g.priority} Priority</p>
                <h2 className="mt-1 text-base font-semibold capitalize text-slate-900 dark:text-white">{g.skill}</h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{g.action}</p>
                <p className="mt-2 text-xs text-slate-500">{g.resourceHint}</p>
                <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                  <Link to="/mock-interview" className="font-medium text-blue-700 hover:underline dark:text-blue-400">
                    Practice interview probe →
                  </Link>
                  <Link to="/youtube-learning" className="font-medium text-slate-600 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-white">
                    Study on YouTube LMS
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function CareerPassportPage() {
  const { state } = usePrepViax();
  const [verifyStatus, setVerifyStatus] = useState<{ valid: boolean; brokenAtIndex: number | null } | null>(null);

  const handleVerify = async () => {
    const res = await verifyPassportChain(state.passportLedger);
    setVerifyStatus(res);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ ledger: state.passportLedger }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'prepviax-career-passport.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(15);
    doc.text('PrepViax Verifiable Career Passport Ledger', 14, 18);
    doc.setFontSize(9);
    let y = 28;
    for (const entry of state.passportLedger) {
      if (y > 272) {
        doc.addPage();
        y = 18;
      }
      doc.text(`#${entry.index} [${entry.kind}] ${entry.summary.slice(0, 88)}`, 14, y);
      y += 5;
      doc.text(`SHA-256: ${entry.hash}`, 14, y);
      y += 7;
    }
    doc.save('prepviax-career-passport.pdf');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Verifiable Career Passport Ledger
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Client-verifiable SHA-256 hash-chained log of mock scores, course milestones, interviews, coding practice, and resume versions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void handleVerify()} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600">
            <ShieldCheck className="h-4 w-4" /> Verify Chain Integrity
          </button>
          <button type="button" onClick={handleExportJson} disabled={state.passportLedger.length === 0} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900">
            <Download className="h-3.5 w-3.5" /> JSON
          </button>
          <button type="button" onClick={handleExportPdf} disabled={state.passportLedger.length === 0} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900">
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
        </div>
      </div>

      {verifyStatus && (
        <div className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium ${
          verifyStatus.valid
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
            : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200'
        }`}>
          {verifyStatus.valid ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          <span>
            {verifyStatus.valid
              ? `All ${state.passportLedger.length} SHA-256 ledger block(s) verified intact.`
              : `Hash chain break detected at entry index #${verifyStatus.brokenAtIndex}.`}
          </span>
        </div>
      )}

      {state.passportLedger.length === 0 ? (
        <EmptyState
          title="Your Career Passport ledger is ready"
          description="Complete a mock test, save a resume version, practice coding, or log a mock interview to mint your first SHA-256 hash-chained entry."
        />
      ) : (
        <div className="space-y-3">
          {state.passportLedger.map((entry) => (
            <div key={entry.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F172A]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-900 dark:text-white">#{entry.index} · {entry.kind}</span>
                <span className="font-mono tabular-nums">{entry.createdAt.slice(0, 19).replace('T', ' ')} UTC</span>
              </div>
              <p className="mt-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">{entry.summary}</p>
              <div className="mt-2 space-y-0.5 font-mono text-[11px] text-slate-500 break-all">
                <div>hash: {entry.hash}</div>
                <div>prev: {entry.prevHash}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ApplicationsPage() {
  const { state, addApplication, updateApplicationStage, deleteApplication } = usePrepViax();
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [stage, setStage] = useState<ApplicationItem['stage']>('applied');

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !company.trim()) return;
    await addApplication({ title: title.trim(), company: company.trim(), stage });
    setTitle('');
    setCompany('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Applications Tracker
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Track government exam applications and private placement drives in one table.
        </p>
      </div>

      <form onSubmit={(e) => void handleAdd(e)} className="flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F172A]">
        <input required placeholder="Role / Exam name" value={title} onChange={(e) => setTitle(e.target.value)} className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
        <input required placeholder="Company / Commission" value={company} onChange={(e) => setCompany(e.target.value)} className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
        <select value={stage} onChange={(e) => setStage(e.target.value as ApplicationItem['stage'])} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
          {['saved', 'applied', 'test', 'interview', 'offer', 'closed'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600">
          Add
        </button>
      </form>

      {state.applications.length === 0 ? (
        <EmptyState title="No applications tracked yet" description="Add a job or exam application above, or save directly from Job Explorer." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800">
                <th className="px-4 py-3 font-medium">Role / Exam</th>
                <th className="px-4 py-3 font-medium">Organization</th>
                <th className="px-4 py-3 font-medium">Stage</th>
                <th className="px-4 py-3 text-right font-medium">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.applications.map((app) => (
                <tr key={app.id}>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{app.title}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{app.company}</td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Stage for ${app.title}`}
                      value={app.stage}
                      onChange={(e) => void updateApplicationStage(app.id, e.target.value as ApplicationItem['stage'])}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs capitalize dark:border-slate-700 dark:bg-slate-900"
                    >
                      {['saved', 'applied', 'test', 'interview', 'offer', 'closed'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" aria-label={`Delete ${app.title}`} onClick={() => void deleteApplication(app.id)} className="text-slate-400 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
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

export function BookmarksPage() {
  const { state, toggleBookmark } = usePrepViax();
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
        Bookmarks
      </h1>
      {state.bookmarks.length === 0 ? (
        <EmptyState title="No saved bookmarks" description="Bookmark exams or job listings to keep quick access here." />
      ) : (
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#0F172A]">
          {state.bookmarks.map((bm) => (
            <div key={bm.id} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
              <div>
                <div className="font-medium text-slate-900 dark:text-white">{bm.title}</div>
                <div className="text-xs text-slate-500 capitalize">{bm.kind} · {bm.updatedAt.slice(0, 10)}</div>
              </div>
              <button
                type="button"
                onClick={() => void toggleBookmark({ kind: bm.kind, refId: bm.refId, title: bm.title })}
                className="text-xs font-medium text-red-700 hover:underline dark:text-red-400"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
