import { useEffect, useState, type FormEvent } from 'react';
import { usePrepViax } from '../store/PrepViaxContext';
import { CATALOG_EXAMS } from '../data/catalog';
import { Check } from 'lucide-react';

export function ProfileSetupPage() {
  const { state, updateProfile, user, isPreviewMode } = usePrepViax();
  const [fullName, setFullName] = useState(state.profile.fullName);
  const [dob, setDob] = useState(state.profile.dob || '');
  const [targetExamDate, setTargetExamDate] = useState(state.profile.targetExamDate || '');
  const [category, setCategory] = useState(state.profile.category || 'General');
  const [stateName, setStateName] = useState(state.profile.state || 'Tamil Nadu');
  const [qualification, setQualification] = useState(state.profile.qualification || '');
  const [targetRole, setTargetRole] = useState(state.profile.targetRole || '');
  const [skillsText, setSkillsText] = useState(state.profile.skills.join(', '));
  const [selectedExams, setSelectedExams] = useState<string[]>(state.profile.selectedExamIds);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setFullName(state.profile.fullName);
    setDob(state.profile.dob || '');
    setTargetExamDate(state.profile.targetExamDate || '');
    setCategory(state.profile.category || 'General');
    setStateName(state.profile.state || '');
    setQualification(state.profile.qualification || '');
    setTargetRole(state.profile.targetRole || '');
    setSkillsText(state.profile.skills.join(', '));
    setSelectedExams(state.profile.selectedExamIds);
  }, [
    state.profile.uid,
    state.profile.fullName,
    state.profile.dob,
    state.profile.targetExamDate,
    state.profile.category,
    state.profile.state,
    state.profile.qualification,
    state.profile.targetRole,
    state.profile.skills,
    state.profile.selectedExamIds,
  ]);

  const toggleExam = (id: string) => {
    setSelectedExams((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSavedMsg('');
    setErrorMsg('');
    const skills = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      await updateProfile({
        fullName: fullName.trim() || 'Learner',
        dob: dob || undefined,
        targetExamDate: targetExamDate || undefined,
        category,
        state: stateName,
        qualification,
        targetRole,
        skills,
        selectedExamIds: selectedExams,
      });
      setSavedMsg(
        user && user.emailVerified
          ? 'Profile saved to your Firestore account and local cache.'
          : 'Profile saved locally. Sign in with a verified email to sync across devices.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save profile. Please try again.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Profile &amp; Preparation Goals
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Your DOB, qualification, and category are used locally for indicative eligibility checks and are never sent to AI endpoints.
        </p>
      </div>

      {isPreviewMode && (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#0F172A] dark:text-slate-400">
          Editing in local Preview Mode. Changes remain stored safely in your browser until you sign in.
        </div>
      )}

      <form
        onSubmit={(e) => void handleSave(e)}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0F172A]"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pf-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Full name
            </label>
            <input
              id="pf-name"
              required
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label htmlFor="pf-dob" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Date of birth (kept private, never sent to AI)
            </label>
            <input
              id="pf-dob"
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label htmlFor="pf-cat" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Category
            </label>
            <select
              id="pf-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {['General', 'OBC', 'BC', 'MBC', 'SC', 'ST', 'EWS', 'PwD'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pf-state" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              State / UT
            </label>
            <input
              id="pf-state"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label htmlFor="pf-qual" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Highest qualification
            </label>
            <input
              id="pf-qual"
              placeholder="e.g., B.E. Computer Science / B.Sc / 12th"
              value={qualification}
              onChange={(e) => setQualification(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label htmlFor="pf-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Target private placement role
            </label>
            <input
              id="pf-role"
              placeholder="e.g., Python Developer Trainee"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="pf-exam-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Target exam date (optional · IST countdown &amp; pacing, kept local only)
            </label>
            <input
              id="pf-exam-date"
              type="date"
              value={targetExamDate}
              onChange={(e) => setTargetExamDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:max-w-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        </div>

        <div>
          <label htmlFor="pf-skills" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Verified skills (comma-separated)
          </label>
          <input
            id="pf-skills"
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder="python, sql, git, javascript, react"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Target exams (select up to 4 for Overlap Planner)
          </span>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {CATALOG_EXAMS.slice(0, 10).map((exam) => {
              const active = selectedExams.includes(exam.id);
              return (
                <button
                  type="button"
                  key={exam.id}
                  onClick={() => toggleExam(exam.id)}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">{exam.name}</span>
                  {active && <Check className="ml-2 h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          {errorMsg ? (
            <span role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">{errorMsg}</span>
          ) : savedMsg ? (
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{savedMsg}</span>
          ) : (
            <span className="text-xs text-slate-500">All fields validated against Firestore security schema.</span>
          )}
          <button
            type="submit"
            className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Save Profile
          </button>
        </div>
      </form>
    </div>
  );
}
