import { useState, type ChangeEvent, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  FileText,
  Lock,
  Upload,
  X,
} from 'lucide-react';
import { evaluateATSHeuristic } from '../domain/engines';
import { toISTDateKey } from '../domain/core';
import { apiRequest } from '../data/apiClient';
import { usePrepViax } from '../store/PrepViaxContext';
import { ErrorState } from '../components/StateViews';
import { CircularProgressRing } from '../components/DataVizPrimitives';
import { resumeToPlainText } from '../components/resume-studio/studioConfig';
export { ResumeStudioPage as ResumeBuilderPage } from '../components/resume-studio/ResumeStudioPage';

export function ATSCheckerPage() {
  const { user, state, setLatestAtsReport, addStudyTask, updateProfile } = usePrepViax();
  const [targetRole, setTargetRole] = useState(state.profile.targetRole || '');
  const [company, setCompany] = useState('');
  const [reqSkills, setReqSkills] = useState(() => state.profile.skills.join(', '));
  const [jdText, setJdText] = useState('');
  const [resumeText, setResumeText] = useState(() => {
    const primary = state.resumes[0];
    return primary ? resumeToPlainText(primary) : '';
  });
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploadedCharCount, setUploadedCharCount] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');
  const [promptIdx, setPromptIdx] = useState(0);
  const [decisionNote, setDecisionNote] = useState('');
  const [report, setReport] = useState(state.latestAtsReport);

  const analyzeText = (textToCheck: string, jdToCheck = jdText) => {
    setError('');
    setDecisionNote('');
    setPromptIdx(0);
    if (textToCheck.trim().length < 20) {
      setError('Upload a readable resume or paste at least 20 characters of resume text.');
      return;
    }
    const result = evaluateATSHeuristic({
      resumeText: textToCheck,
      jobDescription: jdToCheck,
      requiredSkills: reqSkills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      targetRole,
    });
    setReport(result);
    setLatestAtsReport(result);
  };

  const processFile = async (file: File) => {
    setError('');
    setDecisionNote('');
    if (file.size > 5 * 1024 * 1024) {
      setError('Resume file must be 5 MB or smaller.');
      return;
    }

    const lowerName = file.name.toLowerCase();
    const isText =
      file.type === 'text/plain' ||
      file.type === 'text/markdown' ||
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md');
    const isPdfOrDocx =
      lowerName.endsWith('.pdf') ||
      lowerName.endsWith('.docx') ||
      file.type === 'application/pdf' ||
      file.type === 'application/x-pdf' ||
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    if (!isText && !isPdfOrDocx) {
      setError('Unsupported file type. Please upload a PDF, DOCX, TXT, or MD resume.');
      return;
    }

    if (isText) {
      try {
        const txt = (await file.text()).trim();
        if (!txt) {
          setError('The selected text file is empty.');
          return;
        }
        setResumeText(txt);
        setUploadedFileName(file.name);
        setUploadedCharCount(txt.length);
        if (txt.length >= 20) {
          analyzeText(txt);
        }
      } catch {
        setError('Could not read the selected text file from your device.');
      }
      return;
    }

    if (!user) {
      setError(
        'Please sign in to parse PDF/DOCX files securely on the server, or upload a .txt resume / paste your resume text below.'
      );
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const data = await apiRequest<{ extractedText: string; fileName?: string; charCount?: number }>(
        '/api/resume/parse',
        {
          method: 'POST',
          formData,
        }
      );
      const extracted = (data.extractedText || '').trim();
      if (!extracted) {
        setError(
          'No readable text was found in this file. If it is a scanned image PDF, upload a text-based PDF/DOCX or paste your resume text.'
        );
        return;
      }
      setResumeText(extracted);
      setUploadedFileName(data.fileName || file.name);
      setUploadedCharCount(data.charCount ?? extracted.length);
      if (extracted.length >= 20) {
        analyzeText(extracted);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not parse uploaded resume.');
    } finally {
      setUploading(false);
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input so re-selecting the same file triggers onChange again
    e.target.value = '';
    if (file) await processFile(file);
  };

  const handleDrop = async (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await processFile(file);
  };

  const runCheck = () => {
    analyzeText(resumeText, jdText);
  };

  const clearUploadedFile = () => {
    setUploadedFileName('');
    setUploadedCharCount(null);
    setResumeText('');
    setReport(null);
    setLatestAtsReport(null);
    setError('');
  };

  const activeMissingSkill = report?.missingSkills[promptIdx] ?? null;

  const handleConfirmSkill = async (skill: string) => {
    const existing = state.profile.skills.map((s) => s.toLowerCase());
    if (!existing.includes(skill.toLowerCase())) {
      await updateProfile({ skills: [...state.profile.skills, skill.toLowerCase()] });
    }
    setDecisionNote(`Confirmed "${skill}" in your Profile skills. Add real evidence to a project bullet in Resume Studio.`);
    setPromptIdx((i) => i + 1);
  };

  const handlePlanSkill = async (skill: string) => {
    await addStudyTask(
      `Learn fundamentals of ${skill}${targetRole ? ` (for ${targetRole})` : ''}`,
      toISTDateKey(new Date(Date.now() + 2 * 86400000))
    );
    setDecisionNote(`Added "${skill}" to your IST Study Planner instead of exaggerating your resume.`);
    setPromptIdx((i) => i + 1);
  };

  const hasJdOrTargets =
    jdText.trim().length > 0 ||
    reqSkills.split(',').some((s) => s.trim().length > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            ATS Resume Compatibility Checker
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Explainable PrepViax heuristic model (30/20/15/15/10/10). Scores are estimates only and never guarantee shortlisting.
          </p>
        </div>
        <Link
          to="/resume-builder"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200"
        >
          Open Resume Studio <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {error && <ErrorState message={error} />}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left Inputs & Upload Zone */}
        <div className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-[#0F172A]">
          {/* Dropzone */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => void handleDrop(e)}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-5 text-center transition-colors ${
              dragOver
                ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                : 'border-slate-300 bg-[#F6F7FB] hover:border-blue-500 dark:border-slate-700 dark:bg-slate-900/60'
            }`}
          >
            <Upload className="h-5 w-5 text-blue-700 dark:text-blue-400" />
            <span className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              {uploading ? 'Reading and analyzing resume...' : 'Drop your CV here or click to upload'}
            </span>
            <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              PDF, DOCX, TXT, or MD up to 5 MB · Automatically analyzes on upload
            </span>
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              onChange={(e) => void handleFileUpload(e)}
              disabled={uploading}
              className="sr-only"
            />
          </label>

          {!user && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <span className="inline-flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                TXT/MD files and pasted text work immediately. Sign in to parse PDF or DOCX files.
              </span>
              <Link
                to="/auth"
                className="shrink-0 font-semibold underline hover:text-amber-950 dark:hover:text-white"
              >
                Sign in
              </Link>
            </div>
          )}

          {uploadedFileName && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
              <span className="inline-flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <span className="truncate font-medium">{uploadedFileName}</span>
                {uploadedCharCount !== null && (
                  <span className="shrink-0 text-emerald-700 dark:text-emerald-300">
                    ({uploadedCharCount.toLocaleString()} chars)
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={clearUploadedFile}
                aria-label="Remove uploaded file"
                className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ats-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Target job title (optional)
              </label>
              <input
                id="ats-role"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Junior Software Engineer"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label htmlFor="ats-comp" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Company (optional)
              </label>
              <input
                id="ats-comp"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. TCS, Wipro"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ats-req" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Required technical skills (comma-separated, optional)
            </label>
            <input
              id="ats-req"
              value={reqSkills}
              onChange={(e) => setReqSkills(e.target.value)}
              placeholder="e.g. python, sql, react, git"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label htmlFor="ats-jd" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Job description text (optional for resume audit, recommended for keyword matching)
            </label>
            <textarea
              id="ats-jd"
              rows={4}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Paste the job description here to compare required keywords..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label htmlFor="ats-res" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Resume text
            </label>
            <textarea
              id="ats-res"
              rows={6}
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              placeholder="Upload a resume above or paste your resume text here..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <button
            type="button"
            disabled={uploading}
            onClick={runCheck}
            className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
          >
            Run Compatibility Check
          </button>
        </div>

        {/* Right Score Ring + Analysis */}
        <div className="space-y-4 lg:col-span-6">
          {!report ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#0F172A]">
              Upload your resume (PDF, DOCX, TXT) or paste text, then click <strong>Run Compatibility Check</strong> to see your ATS score, detected skills, contact checks, and improvement suggestions.
            </div>
          ) : (
            <>
              {/* Score Ring Summary */}
              <div className="rounded-xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-[#0F172A]">
                <div className="flex flex-col items-center gap-5 sm:flex-row">
                  <CircularProgressRing
                    value={report.overallScore}
                    size={104}
                    strokeWidth={10}
                    colorClass={
                      report.overallScore >= 75
                        ? 'stroke-emerald-600 dark:stroke-emerald-400'
                        : report.overallScore >= 50
                        ? 'stroke-amber-500 dark:stroke-amber-400'
                        : 'stroke-rose-500 dark:stroke-rose-400'
                    }
                    sublabel="/100"
                  />
                  <div className="flex-1 text-center sm:text-left">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      PrepViax Compatibility Estimate
                    </p>
                    <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
                      {hasJdOrTargets
                        ? `${report.keywordMatchPct}% JD Keyword Match`
                        : `${report.bonusSkills.length} Core Skill${report.bonusSkills.length === 1 ? '' : 's'} Detected`}
                    </h2>
                    {!hasJdOrTargets && (
                      <p className="mt-1 text-xs text-blue-700 dark:text-blue-400">
                        Resume-only audit complete. Paste a job description for tailored keyword gap matching.
                      </p>
                    )}
                    <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
                      {report.disclaimer}
                    </p>
                  </div>
                </div>

                <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
                  {report.factors.map((f) => (
                    <div key={f.label} className="flex items-center justify-between gap-3 py-2 text-xs">
                      <div>
                        <span className="font-medium text-slate-900 dark:text-slate-100">{f.label}</span>
                        <span className="ml-1.5 text-slate-400">({f.weight}%)</span>
                        <div className="text-[11px] text-slate-500">{f.note}</div>
                      </div>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900 dark:text-white">{f.score}</div>
                        <div
                          className={`text-[11px] ${
                            f.status === 'Strong'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : f.status === 'Missing'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {f.status}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Contact & Parsing Health */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-[#0F172A]">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Contact Checks</h3>
                  <ul className="mt-2.5 space-y-1.5 text-xs">
                    {report.contactCompleteness.map((c) => (
                      <li key={c.label} className="flex items-center gap-2">
                        {c.present ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                        <span className={c.present ? 'text-slate-800 dark:text-slate-200' : 'text-slate-500'}>
                          {c.label}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-[#0F172A]">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Parsing Health</h3>
                  {report.parsingFlags.length === 0 ? (
                    <p className="mt-2.5 inline-flex items-start gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      No ATS parsing risks detected.
                    </p>
                  ) : (
                    <ul className="mt-2.5 space-y-1.5 text-xs text-amber-800 dark:text-amber-300">
                      {report.parsingFlags.map((flag, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{flag}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Zero-Fabrication Prompt */}
              {activeMissingSkill && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-5 dark:border-blue-900/60 dark:bg-blue-950/30">
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                    Zero-Fabrication Keyword Tailoring
                  </p>
                  <p className="mt-1.5 text-sm font-medium text-slate-900 dark:text-white">
                    Do you have genuine hands-on experience with{' '}
                    <span className="capitalize underline decoration-blue-400 underline-offset-2">
                      {activeMissingSkill}
                    </span>
                    ?
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    PrepViax never auto-adds unverified skills to your resume.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleConfirmSkill(activeMissingSkill)}
                      className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Yes, confirm in Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePlanSkill(activeMissingSkill)}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      No, add to Study Plan
                    </button>
                  </div>
                </div>
              )}

              {decisionNote && (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                  {decisionNote}
                </p>
              )}

              {/* Keyword Targeting & Detected Skills */}
              <div className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {hasJdOrTargets ? 'Keyword Targeting Checklist' : 'Skills Detected in Resume'}
                  </h2>
                  <Link
                    to="/skill-gap"
                    className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Full Gap View →
                  </Link>
                </div>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {report.foundSkills.map((skill) => (
                    <li
                      key={`found-${skill}`}
                      className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span className="capitalize">{skill}</span>
                    </li>
                  ))}
                  {report.missingSkills.map((skill) => (
                    <li
                      key={`miss-${skill}`}
                      className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
                    >
                      <Circle className="h-4 w-4 shrink-0 text-rose-500" />
                      <span className="capitalize">{skill} (missing)</span>
                    </li>
                  ))}
                  {report.bonusSkills.map((skill) => (
                    <li
                      key={`bonus-${skill}`}
                      className="flex items-center gap-2 text-xs text-blue-800 dark:text-blue-300"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                      <span className="capitalize">{skill} (detected)</span>
                    </li>
                  ))}
                </ul>
                {report.foundSkills.length === 0 &&
                  report.missingSkills.length === 0 &&
                  report.bonusSkills.length === 0 && (
                    <p className="mt-3 text-xs text-slate-500">
                      No recognized technical keywords found yet. Paste a job description or add a Skills section to your resume.
                    </p>
                  )}
              </div>

              {report.gapClosingPlan.length > 0 && (
                <div className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Gap-Closing Plan
                    </h2>
                    <Link
                      to="/mock-interview"
                      className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Practice Interview →
                    </Link>
                  </div>
                  <div className="mt-3 space-y-3 text-xs">
                    {report.gapClosingPlan.map((g) => (
                      <div key={g.skill} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                        <div className="font-semibold capitalize text-slate-900 dark:text-white">
                          {g.skill} · {g.priority} Priority
                        </div>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">{g.action}</p>
                        <p className="mt-1 text-slate-500">
                          <em>Interview probe:</em> {g.interviewProbe}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
