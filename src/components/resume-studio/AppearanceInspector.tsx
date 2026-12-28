import { useState } from 'react';
import { LayoutGrid, Sparkles, History, Check, RotateCcw } from 'lucide-react';
import type { ResumeAppearance, ResumeDensity, ResumeDocument, ResumeThemeId } from '../../domain/types';
import { RESUME_FONT_OPTIONS, RESUME_THEMES, resumeToPlainText } from './studioConfig';
import { evaluateATSHeuristic } from '../../domain/engines';
import { apiRequest } from '../../data/apiClient';
import { usePrepViax } from '../../store/PrepViaxContext';
import { ErrorState } from '../StateViews';

export type InspectorTab = 'design' | 'ai' | 'versions';

interface AppearanceInspectorProps {
  draft: ResumeDocument;
  appearance: ResumeAppearance;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  onAppearanceChange: (next: ResumeAppearance) => void;
  onApplySummary: (summary: string) => void;
  onLoadVersion: (doc: ResumeDocument) => void;
  onSaveVersion: () => Promise<void>;
}

function ThemeMiniCard({
  themeId,
  selected,
  name,
  onClick,
}: {
  themeId: ResumeThemeId;
  selected: boolean;
  name: string;
  onClick: () => void;
}) {
  const isCentered = themeId === 'centered-editorial';
  const isMinimal = themeId === 'modern-minimal';
  const isCompact = themeId === 'compact-tech';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col overflow-hidden rounded-lg border text-left transition-all ${
        selected
          ? 'border-blue-500 ring-1 ring-blue-500/40 dark:border-zinc-200 dark:ring-zinc-200/30'
          : 'border-slate-200 hover:border-slate-400 dark:border-zinc-800 dark:hover:border-zinc-600'
      }`}
    >
      {/* Crisp Mini A4 Wireframe */}
      <div className="relative h-32 w-full overflow-hidden bg-white p-2.5 text-[4px] leading-tight text-slate-600">
        {isMinimal && <div className="absolute inset-x-0 top-0 h-1 bg-sky-600" />}
        {isCentered ? (
          <div className="mb-1.5 text-center">
            <div className="mx-auto h-1.5 w-12 rounded-xs bg-slate-900" />
            <div className="mx-auto mt-0.5 h-1 w-8 rounded-xs bg-slate-400" />
            <div className="mx-auto mt-1 h-0.5 w-16 bg-slate-300" />
          </div>
        ) : (
          <div className="mb-1.5 flex items-start justify-between">
            <div>
              <div className="h-1.5 w-10 rounded-xs bg-slate-900" />
              <div className="mt-0.5 h-1 w-7 rounded-xs bg-slate-400" />
              <div className="mt-1 space-y-0.5">
                <div className="h-0.5 w-12 bg-slate-300" />
                <div className="h-0.5 w-10 bg-slate-300" />
              </div>
            </div>
            <div className="space-y-0.5 text-right">
              <div className="ml-auto h-0.5 w-6 bg-blue-500" />
              <div className="ml-auto h-0.5 w-5 bg-blue-500" />
            </div>
          </div>
        )}

        <div className={`${isCompact ? 'space-y-1.5' : 'space-y-2'}`}>
          {[1, 2, 3].map((block) => (
            <div key={block}>
              <div className={`mb-0.5 flex items-center ${isCentered ? 'justify-center' : ''}`}>
                <div className={`h-1 w-8 rounded-xs ${isMinimal ? 'bg-slate-800' : 'bg-slate-700'}`} />
              </div>
              <div className={`mb-1 ${isMinimal ? 'h-[1px] w-4 bg-sky-600' : 'h-[1px] w-full bg-slate-200'}`} />
              <div className="space-y-0.5">
                <div className="h-0.5 w-full bg-slate-300" />
                <div className="h-0.5 w-11/12 bg-slate-300" />
                <div className="h-0.5 w-4/5 bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div
        className={`flex items-center justify-between border-t px-2 py-1.5 text-[11px] font-medium ${
          selected
            ? 'border-blue-100 bg-blue-50 text-blue-900 dark:border-zinc-700 dark:bg-zinc-100 dark:text-zinc-900'
            : 'border-slate-100 bg-slate-50 text-slate-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
        }`}
      >
        <span className="truncate">{selected ? 'Selected Theme' : name}</span>
        {selected && <Check className="h-3 w-3 shrink-0" />}
      </div>
    </button>
  );
}

function ColorSwatchControl({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <label className="block cursor-pointer">
      <span className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400">{label}</span>
      <div className="mt-1.5 flex items-center gap-2 rounded-md border border-slate-300 bg-white p-1 transition-colors hover:border-slate-400 dark:border-zinc-700 dark:bg-zinc-900">
        <span
          className="h-5 w-full rounded-[3px] border border-black/10 dark:border-white/15"
          style={{ backgroundColor: value }}
        />
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="sr-only"
          aria-label={label}
        />
      </div>
      <span className="mt-0.5 block font-mono text-[10px] uppercase tabular-nums text-slate-400 dark:text-zinc-500">
        {value}
      </span>
    </label>
  );
}

export function AppearanceInspector({
  draft,
  appearance,
  activeTab,
  onTabChange,
  onAppearanceChange,
  onApplySummary,
  onLoadVersion,
  onSaveVersion,
}: AppearanceInspectorProps) {
  const { user, state } = usePrepViax();
  const [confirmedFacts, setConfirmedFacts] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<{
    rewrittenText: string;
    changesMade: string[];
    missingFactsToAskUser: string[];
  } | null>(null);
  const [targetJd, setTargetJd] = useState('');
  const [quickAts, setQuickAts] = useState<ReturnType<typeof evaluateATSHeuristic> | null>(null);

  const selectTheme = (themeId: ResumeThemeId) => {
    const def = RESUME_THEMES.find((t) => t.id === themeId);
    if (!def) return;
    onAppearanceChange({
      ...appearance,
      themeId,
      headingColor: def.defaults.headingColor ?? appearance.headingColor,
      bodyColor: def.defaults.bodyColor ?? appearance.bodyColor,
      backgroundColor: def.defaults.backgroundColor ?? appearance.backgroundColor,
      linkColor: def.defaults.linkColor ?? appearance.linkColor,
      fontFamily: def.defaults.fontFamily ?? appearance.fontFamily,
    });
  };

  const runQuickAts = () => {
    const plain = resumeToPlainText(draft);
    const res = evaluateATSHeuristic({
      resumeText: plain,
      jobDescription: targetJd,
      requiredSkills: draft.technicalSkills.slice(0, 6),
      targetRole: draft.targetRole || 'Software Engineer',
    });
    setQuickAts(res);
  };

  const handleAiRewrite = async () => {
    setAiError('');
    setAiResult(null);
    if (!user) {
      setAiError('Sign in to use the Zero-Fabrication AI Rewriter.');
      return;
    }
    if (!confirmedFacts.trim()) {
      setAiError('Enter verified facts first — PrepViax AI will never invent metrics or skills.');
      return;
    }
    setAiBusy(true);
    try {
      const res = await apiRequest<{
        rewrittenText: string;
        changesMade: string[];
        missingFactsToAskUser: string[];
      }>('/api/ai/resume/rewrite', {
        method: 'POST',
        body: {
          currentText: draft.summary || draft.objective,
          targetRole: draft.targetRole,
          jdKeywords: state.latestAtsReport?.missingSkills.slice(0, 8) || [],
          confirmedFacts,
        },
      });
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI rewrite failed.');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Compact Tab Strip */}
      <div className="flex shrink-0 border-b border-slate-200 px-3 pt-2.5 dark:border-zinc-800">
        {([
          { id: 'design', label: 'Design', icon: LayoutGrid },
          { id: 'ai', label: 'AI Coach', icon: Sparkles },
          { id: 'versions', label: 'Versions', icon: History },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'border-blue-600 text-slate-900 dark:border-zinc-100 dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-500 dark:hover:text-zinc-300'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === 'design' && (
          <div className="space-y-6">
            {/* Themes Gallery */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">Themes</h2>
                <button
                  type="button"
                  onClick={() => selectTheme('classic-split')}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:text-zinc-500 dark:hover:text-zinc-200"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {RESUME_THEMES.map((t) => (
                  <ThemeMiniCard
                    key={t.id}
                    themeId={t.id}
                    name={t.name}
                    selected={appearance.themeId === t.id}
                    onClick={() => selectTheme(t.id)}
                  />
                ))}
              </div>
            </div>

            <div className="h-px bg-slate-200 dark:bg-zinc-800" />

            {/* Appearance Controls */}
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">Appearance</h2>

              <div className="grid grid-cols-2 gap-3">
                <ColorSwatchControl
                  label="Heading color"
                  value={appearance.headingColor}
                  onChange={(headingColor) => onAppearanceChange({ ...appearance, headingColor })}
                />
                <ColorSwatchControl
                  label="Body text color"
                  value={appearance.bodyColor}
                  onChange={(bodyColor) => onAppearanceChange({ ...appearance, bodyColor })}
                />
                <ColorSwatchControl
                  label="Background color"
                  value={appearance.backgroundColor}
                  onChange={(backgroundColor) => onAppearanceChange({ ...appearance, backgroundColor })}
                />
                <ColorSwatchControl
                  label="Link color"
                  value={appearance.linkColor}
                  onChange={(linkColor) => onAppearanceChange({ ...appearance, linkColor })}
                />
              </div>

              <div>
                <label
                  htmlFor="studio-font-select"
                  className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400"
                >
                  Font
                </label>
                <select
                  id="studio-font-select"
                  value={appearance.fontFamily}
                  onChange={(e) => onAppearanceChange({ ...appearance, fontFamily: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {RESUME_FONT_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                  Spacing density
                </span>
                <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-zinc-900">
                  {(['compact', 'standard', 'spacious'] as ResumeDensity[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onAppearanceChange({ ...appearance, density: d })}
                      className={`rounded-md py-1.5 text-[11px] font-medium capitalize transition-colors ${
                        appearance.density === d
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'ai' && (
          <div className="space-y-5">
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Zero-Fabrication AI Rewrite
              </h2>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-zinc-400">
                List only facts you genuinely accomplished. Missing metrics are asked back to you instead of invented.
              </p>
              <textarea
                rows={4}
                value={confirmedFacts}
                onChange={(e) => setConfirmedFacts(e.target.value)}
                placeholder="e.g., Built a Python expense tracker in college using SQLite; completed SQL course."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
              {aiError && <ErrorState message={aiError} />}
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => void handleAiRewrite()}
                className="w-full rounded-lg bg-blue-700 px-3 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
              >
                {aiBusy ? 'Rewriting...' : 'Rewrite Summary from Facts'}
              </button>
              {aiResult && (
                <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs dark:border-zinc-700 dark:bg-zinc-900">
                  <p className="text-slate-900 dark:text-zinc-100">{aiResult.rewrittenText}</p>
                  <button
                    type="button"
                    onClick={() => onApplySummary(aiResult.rewrittenText)}
                    className="font-semibold text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Apply to Summary
                  </button>
                  {aiResult.missingFactsToAskUser.length > 0 && (
                    <div className="border-t border-blue-200/70 pt-2 text-[11px] text-slate-600 dark:border-zinc-800 dark:text-zinc-400">
                      <div className="font-semibold text-slate-800 dark:text-zinc-200">
                        Questions to strengthen (not invented):
                      </div>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4">
                        {aiResult.missingFactsToAskUser.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="h-px bg-slate-200 dark:bg-zinc-800" />

            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Live ATS Quick Scan
              </h2>
              <textarea
                rows={2}
                value={targetJd}
                onChange={(e) => setTargetJd(e.target.value)}
                placeholder="Paste target job keywords..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={runQuickAts}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Scan Active Draft
              </button>
              {quickAts && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900/70">
                  <div className="flex items-baseline justify-between">
                    <span className="text-slate-600 dark:text-zinc-400">Heuristic Estimate</span>
                    <span className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                      {quickAts.overallScore}/100
                    </span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-600 dark:text-zinc-400">
                    Missing: {quickAts.missingSkills.join(', ') || 'None'}
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-400 dark:text-zinc-500">
                    Estimate only — never guarantees shortlisting.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'versions' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Saved Versions ({state.resumes.length})
              </h2>
              <button
                type="button"
                onClick={() => void onSaveVersion()}
                className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                + Save
              </button>
            </div>
            <div className="space-y-2">
              {state.resumes.map((ver) => (
                <button
                  key={ver.id}
                  type="button"
                  onClick={() => onLoadVersion(ver)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-600"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-slate-900 dark:text-zinc-100">
                      {ver.label}
                    </div>
                    <div className="truncate text-[10px] text-slate-500 dark:text-zinc-500">
                      {ver.targetRole || 'General'} · {ver.appearance?.themeId || 'classic-split'}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400 dark:text-zinc-500">
                    {ver.updatedAt.slice(0, 10)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
