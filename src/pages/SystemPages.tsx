import { useState } from 'react';
import { diffCatalogRecords } from '../domain/engines';
import { CATALOG_EXAMS } from '../data/catalog';
import { usePrepViax } from '../store/PrepViaxContext';
import { SampleDataNotice } from '../components/StateViews';
import { Check, Download, ShieldAlert } from 'lucide-react';

export function NotificationsPage() {
  const { state, markNotificationRead } = usePrepViax();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Notifications
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Spaced-repetition reminders, verification notices, and milestone updates.
        </p>
      </div>
      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#0F172A]">
        {state.notifications.map((n) => (
          <div key={n.id} className="flex items-start justify-between gap-4 px-5 py-4">
            <div>
              <div className={`text-sm ${n.read ? 'text-slate-500' : 'font-semibold text-slate-900 dark:text-white'}`}>
                {n.title}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{n.body}</p>
            </div>
            {!n.read && (
              <button
                type="button"
                onClick={() => markNotificationRead(n.id)}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
              >
                <Check className="h-3.5 w-3.5" /> Mark Read
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminDashboardPage() {
  const [selectedExamId, setSelectedExamId] = useState(CATALOG_EXAMS[0].id);
  const current = CATALOG_EXAMS.find((e) => e.id === selectedExamId) || CATALOG_EXAMS[0];
  const [draftJson, setDraftJson] = useState(JSON.stringify(current, null, 2));
  const [importError, setImportError] = useState('');
  const [diffs, setDiffs] = useState<Array<{ field: string; before: string; after: string }>>([]);
  const [validated, setValidated] = useState(false);

  const handleSelect = (id: string) => {
    const found = CATALOG_EXAMS.find((e) => e.id === id) || CATALOG_EXAMS[0];
    setSelectedExamId(id);
    setDraftJson(JSON.stringify(found, null, 2));
    setDiffs([]);
    setValidated(false);
    setImportError('');
  };

  const previewDiff = () => {
    setImportError('');
    setValidated(false);
    try {
      const next = JSON.parse(draftJson) as Record<string, unknown>;
      if (!next.officialWebsite || typeof next.officialWebsite !== 'string' || !next.officialWebsite.startsWith('https://')) {
        setImportError('Validation failed: officialWebsite must be an https:// URL.');
        return;
      }
      if (!next.lastVerifiedDate) {
        setImportError('Validation failed: lastVerifiedDate is required before publishing.');
        return;
      }
      setDiffs(diffCatalogRecords(current as unknown as Record<string, unknown>, next));
      setValidated(true);
    } catch {
      setImportError('Invalid JSON format. Fix syntax before running diff.');
    }
  };

  const exportCatalog = () => {
    const blob = new Blob([JSON.stringify({ catalogExams: CATALOG_EXAMS }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'prepviax-catalog-export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Admin Notification Diff &amp; CMS Preview
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Review exam notification changes, inspect JSON diffs, and verify official HTTPS source URLs. Catalog writes require server-side Admin SDK privileges.
          </p>
        </div>
        <button type="button" onClick={exportCatalog} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-900">
          <Download className="h-3.5 w-3.5" /> Export Catalog JSON
        </button>
      </div>

      <SampleDataNotice text="Client-side CMS is strictly read-only/diff-preview. Production catalog publishing is blocked by Firestore rules for non-admin clients." />

      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#0F172A] dark:text-slate-400">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
        <span>Preview mode cannot bypass admin privileges. Firestore rules deny all client writes to catalog collections and admins/*.</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="flex items-center justify-between gap-2">
            <select aria-label="Select catalog exam record" value={selectedExamId} onChange={(e) => handleSelect(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
              {CATALOG_EXAMS.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <button type="button" onClick={previewDiff} className="rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600">
              Validate &amp; Diff
            </button>
          </div>
          <textarea
            aria-label="Draft catalog JSON"
            rows={15}
            value={draftJson}
            onChange={(e) => setDraftJson(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-slate-950 p-3 font-mono text-xs text-slate-100 dark:border-slate-700"
          />
          {importError && <p className="text-xs font-medium text-red-700 dark:text-red-400">{importError}</p>}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-[#0F172A]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Field-Level Verification Diff</h2>
          {diffs.length === 0 ? (
            <p className={`mt-3 text-xs ${validated ? 'font-medium text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}`}>
              {validated
                ? 'Valid JSON and HTTPS source URL — no field differences detected against the current record.'
                : <>Edit a field in the draft JSON and click <strong>Validate &amp; Diff</strong> to review before publishing.</>}
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
              {diffs.map((d) => (
                <div key={d.field} className="py-2.5">
                  <div className="font-mono font-semibold text-slate-900 dark:text-white">{d.field}</div>
                  <div className="mt-1 text-red-700 dark:text-red-400">- {d.before}</div>
                  <div className="text-emerald-700 dark:text-emerald-400">+ {d.after}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
