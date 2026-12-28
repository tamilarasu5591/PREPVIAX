import type {
  CatalogCourse,
  ExamCatalogItem,
  JobListing,
  StudySession,
  UserProfile,
} from './types';

export const IST_TIMEZONE = 'Asia/Kolkata';

const istFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Formats a Date or ISO string as a canonical IST calendar date key (YYYY-MM-DD). */
export function toISTDateKey(input: Date | string): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '';
  const parts = istFormatter.formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return y && m && d ? `${y}-${m}-${d}` : '';
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d + deltaDays);
  const dt = new Date(utc);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Returns IST calendar days remaining until a YYYY-MM-DD target date (0 on exam day, negative if passed),
 * or null if the target date is missing/invalid.
 */
export function computeDaysUntilDateKey(
  targetDateKey: string | undefined,
  referenceNow: Date | string = new Date()
): number | null {
  if (!targetDateKey) return null;
  const parsed = parseYMD(targetDateKey);
  if (!parsed) return null;
  const todayKey = toISTDateKey(referenceNow);
  if (!todayKey) return null;
  const [ty, tm, td] = todayKey.split('-').map(Number);
  const targetUtc = Date.UTC(parsed.y, parsed.m - 1, parsed.d);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((targetUtc - todayUtc) / 86400000);
}

/** Suggests realistic daily study minutes given remaining hours and days left (clamped to 30–480 min/day). */
export function computeDailyPaceRecommendation(
  daysLeft: number | null,
  remainingHours: number
): number | null {
  if (daysLeft === null || daysLeft <= 0 || remainingHours <= 0) return null;
  const rawMinutes = Math.ceil((remainingHours * 60) / daysLeft);
  return Math.max(30, Math.min(480, Math.ceil(rawMinutes / 15) * 15));
}

/**
 * Counts consecutive IST calendar days with studyMinutes > 0 ending today or yesterday
 * (grace until end of current IST day).
 */
export function computeStreakDays(
  sessions: Pick<StudySession, 'studyMinutes' | 'occurredAt'>[],
  referenceNow: Date | string = new Date()
): number {
  const activeDates = new Set<string>();
  for (const s of sessions) {
    if (s.studyMinutes > 0) {
      const key = toISTDateKey(s.occurredAt);
      if (key) activeDates.add(key);
    }
  }
  if (activeDates.size === 0) return 0;

  const todayKey = toISTDateKey(referenceNow);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);

  let cursor = '';
  if (activeDates.has(todayKey)) {
    cursor = todayKey;
  } else if (activeDates.has(yesterdayKey)) {
    cursor = yesterdayKey;
  } else {
    return 0;
  }

  let streak = 0;
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }
  return streak;
}

export interface ExactAgeResult {
  years: number;
  months: number;
  days: number;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function parseYMD(ymd: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

/**
 * Calendar-exact age in Years/Months/Days.
 * Feb 29 birthdays clamp to Feb 28 in non-leap year reference cutoffs.
 */
export function calculateExactAge(dob: string, referenceDate: string): ExactAgeResult | null {
  const birth = parseYMD(dob);
  const ref = parseYMD(referenceDate);
  if (!birth || !ref) return null;

  const birthDayClamped =
    birth.m === 2 && birth.d === 29 && !isLeapYear(ref.y) ? 28 : birth.d;

  if (
    ref.y < birth.y ||
    (ref.y === birth.y && ref.m < birth.m) ||
    (ref.y === birth.y && ref.m === birth.m && ref.d < birthDayClamped)
  ) {
    return null;
  }

  let years = ref.y - birth.y;
  let months = ref.m - birth.m;
  let days = ref.d - birthDayClamped;

  // Handle exact anniversary clamp when ref month is later than Feb or earlier
  if (days < 0) {
    months -= 1;
    const prevMonth = ref.m === 1 ? 12 : ref.m - 1;
    const prevMonthYear = ref.m === 1 ? ref.y - 1 : ref.y;
    days += daysInMonth(prevMonthYear, prevMonth);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days };
}

export interface EligibilityResult {
  eligible: boolean | 'indeterminate';
  exactAge: ExactAgeResult | null;
  reasons: string[];
  disclaimer: string;
}

const QUALIFICATION_RANK: Array<{ match: RegExp; rank: number; label: string }> = [
  { match: /\b(phd|doctorate)\b/i, rank: 5, label: 'Doctorate' },
  { match: /\b(m\.?e|m\.?tech|m\.?sc|mba|mca|master|post\s?grad|pg)\b/i, rank: 4, label: 'Postgraduate' },
  { match: /\b(b\.?e|b\.?tech|b\.?sc|bca|b\.?com|b\.?a|bachelor|graduat|degree)\b/i, rank: 3, label: 'Graduate' },
  { match: /\b(diploma|12th|hsc|higher secondary|intermediate)\b/i, rank: 2, label: '12th / Diploma' },
  { match: /\b(10th|sslc|matric)\b/i, rank: 1, label: '10th / SSLC' },
];

function getQualificationRank(text: string | undefined): number | null {
  if (!text || !text.trim()) return null;
  for (const q of QUALIFICATION_RANK) {
    if (q.match.test(text)) return q.rank;
  }
  return null;
}

export function checkExamEligibility(
  user: Pick<UserProfile, 'dob' | 'qualification' | 'category'>,
  exam: ExamCatalogItem,
  referenceDate: string
): EligibilityResult {
  const disclaimer =
    'Eligibility check is indicative only. The latest official notification from the conducting body supersedes all PrepViax estimates.';
  const reasons: string[] = [];
  let indeterminate = false;
  let ineligible = false;

  // Qualification evaluation
  const userRank = getQualificationRank(user.qualification);
  const examMinRank = exam.qualification.reduce<number | null>((acc, q) => {
    const r = getQualificationRank(q);
    if (r === null) return acc;
    return acc === null ? r : Math.min(acc, r);
  }, null);

  if (userRank === null || examMinRank === null) {
    indeterminate = true;
    reasons.push('Qualification could not be verified automatically; add your exact degree in Profile Setup.');
  } else if (userRank >= examMinRank) {
    reasons.push(`Qualification meets minimum baseline (${exam.qualification[0]}).`);
  } else {
    ineligible = true;
    reasons.push(`Qualification appears below required baseline (${exam.qualification[0]}).`);
  }

  // Age evaluation (strictly uses relaxation ONLY if explicitly present in verified record)
  let exactAge: ExactAgeResult | null = null;
  if (exam.ageMin !== undefined || exam.ageMax !== undefined) {
    if (!user.dob) {
      indeterminate = true;
      reasons.push('Date of birth not set; add DOB in Profile Setup to check age limit.');
    } else {
      exactAge = calculateExactAge(user.dob, referenceDate);
      if (!exactAge) {
        indeterminate = true;
        reasons.push('Invalid date of birth or reference date for age calculation.');
      } else {
        const relaxation =
          exam.sourceType === 'verified' &&
          user.category &&
          exam.categoryAgeRelaxation &&
          typeof exam.categoryAgeRelaxation[user.category] === 'number'
            ? exam.categoryAgeRelaxation[user.category]
            : 0;

        if (exam.ageMin !== undefined && exactAge.years < exam.ageMin) {
          ineligible = true;
          reasons.push(`Age ${exactAge.years}y ${exactAge.months}m is below minimum ${exam.ageMin} years.`);
        }
        if (exam.ageMax !== undefined) {
          const effectiveMax = exam.ageMax + relaxation;
          if (exactAge.years > effectiveMax || (exactAge.years === effectiveMax && (exactAge.months > 0 || exactAge.days > 0))) {
            ineligible = true;
            reasons.push(
              `Age ${exactAge.years}y ${exactAge.months}m exceeds ${effectiveMax} years${relaxation > 0 ? ` (includes +${relaxation}y verified relaxation)` : ''}.`
            );
          } else {
            reasons.push(
              `Age ${exactAge.years}y ${exactAge.months}m is within ${exam.ageMin ?? 0}–${effectiveMax} years${relaxation > 0 ? ` (+${relaxation}y relaxation)` : ''}.`
            );
          }
        }
        if (user.category && user.category !== 'General' && relaxation === 0) {
          reasons.push('Category age relaxation is not applied automatically until verified against the official notification.');
        }
      }
    }
  } else {
    reasons.push('No structured age limit in current record — verify directly on the official site.');
  }

  return {
    eligible: ineligible ? false : indeterminate ? 'indeterminate' : true,
    exactAge,
    reasons,
    disclaimer,
  };
}

export interface ReadinessInput {
  activityCount: number;
  // Govt readiness components (0–100 each)
  syllabusCompletionPct?: number;
  mockAccuracyWeightedPct?: number;
  topicMasteryPct?: number;
  studyConsistencyPct?: number;
  mistakeNotebookMasteryPct?: number;
  // Private placement readiness components (0–100 each)
  aptitudePct?: number;
  technicalPct?: number;
  codingPct?: number;
  atsScorePct?: number;
  mockInterviewPct?: number;
  courseProjectPct?: number;
}

export interface ReadinessResult {
  score: number | null;
  message: string;
  breakdown: Array<{ label: string; weight: number; value: number }>;
}

function clamp100(n: number | undefined): number {
  if (typeof n !== 'number' || Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

/**
 * Computes recency-weighted average accuracy (0–100) from newest-first assessment items.
 * Newest attempt receives weight N, oldest receives weight 1.
 */
export function computeRecencyWeightedAccuracy(
  items: Array<{ accuracyPct: number }>
): number {
  if (items.length === 0) return 0;
  let weightedSum = 0;
  let weightTotal = 0;
  const n = items.length;
  for (let i = 0; i < n; i++) {
    const w = n - i;
    weightedSum += clamp100(items[i].accuracyPct) * w;
    weightTotal += w;
  }
  return weightTotal === 0 ? 0 : Math.round(weightedSum / weightTotal);
}

export function computeReadiness(
  mode: 'govt' | 'private',
  input: ReadinessInput
): ReadinessResult {
  if (input.activityCount < 3) {
    return {
      score: null,
      message: 'Complete diagnostic assessment to unlock score',
      breakdown: [],
    };
  }

  if (mode === 'govt') {
    const breakdown = [
      { label: 'Syllabus Completion', weight: 0.3, value: clamp100(input.syllabusCompletionPct) },
      { label: 'Mock Accuracy (recency-weighted)', weight: 0.25, value: clamp100(input.mockAccuracyWeightedPct) },
      { label: 'Topic Mastery', weight: 0.2, value: clamp100(input.topicMasteryPct) },
      { label: 'Study Consistency (IST)', weight: 0.15, value: clamp100(input.studyConsistencyPct) },
      { label: 'Mistake Notebook Mastery', weight: 0.1, value: clamp100(input.mistakeNotebookMasteryPct) },
    ];
    const score = Math.round(breakdown.reduce((sum, b) => sum + b.value * b.weight, 0));
    return { score, message: 'PrepViax indicative readiness index based on your recorded activity.', breakdown };
  }

  const breakdown = [
    { label: 'Aptitude & Reasoning', weight: 0.2, value: clamp100(input.aptitudePct) },
    { label: 'Technical Assessments', weight: 0.2, value: clamp100(input.technicalPct) },
    { label: 'Coding Practice', weight: 0.15, value: clamp100(input.codingPct) },
    { label: 'ATS Resume Score', weight: 0.15, value: clamp100(input.atsScorePct) },
    { label: 'Mock Interview', weight: 0.15, value: clamp100(input.mockInterviewPct) },
    { label: 'Course / Project Completion', weight: 0.15, value: clamp100(input.courseProjectPct) },
  ];
  const score = Math.round(breakdown.reduce((sum, b) => sum + b.value * b.weight, 0));
  return { score, message: 'PrepViax indicative readiness index based on your recorded activity.', breakdown };
}

export function computeCourseCompletion(
  course: Pick<CatalogCourse, 'completionPolicy' | 'modules'>,
  completedLessonIds: string[],
  finalQuizScorePct?: number | null
): { completedPct: number; completedLessons: number; totalLessons: number; quizPassed: boolean; isComplete: boolean } {
  const allLessons = course.modules.flatMap((m) => m.lessons);
  const totalLessons = allLessons.length;
  if (totalLessons === 0) {
    return { completedPct: 0, completedLessons: 0, totalLessons: 0, quizPassed: false, isComplete: false };
  }
  const doneSet = new Set(completedLessonIds);
  const completedLessons = allLessons.filter((l) => doneSet.has(l.id)).length;
  const lessonsRatio = completedLessons / totalLessons;

  if (course.completionPolicy === 'lessons_only') {
    const pct = Math.round(lessonsRatio * 100);
    return {
      completedPct: pct,
      completedLessons,
      totalLessons,
      quizPassed: true,
      isComplete: completedLessons === totalLessons,
    };
  }

  const quizScore = typeof finalQuizScorePct === 'number' ? Math.max(0, Math.min(100, finalQuizScorePct)) : 0;
  const quizPassed = quizScore >= 60;
  const weightedPct = Math.round((lessonsRatio * 0.6 + (quizPassed ? 0.4 : (quizScore / 100) * 0.4)) * 100);
  return {
    completedPct: weightedPct,
    completedLessons,
    totalLessons,
    quizPassed,
    isComplete: completedLessons === totalLessons && quizPassed,
  };
}

const SKILL_ALIASES: Record<string, string> = {
  js: 'javascript',
  'java script': 'javascript',
  ts: 'typescript',
  reactjs: 'react',
  'react.js': 'react',
  nextjs: 'next.js',
  nodejs: 'node.js',
  py: 'python',
  python3: 'python',
  postgres: 'postgresql',
  mysql: 'sql',
  'rest apis': 'rest api',
  restful: 'rest api',
  cpp: 'c++',
  cplusplus: 'c++',
  dsa: 'data structures',
  ml: 'machine learning',
};

export function normalizeSkill(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return SKILL_ALIASES[cleaned] ?? cleaned;
}

export interface JobSkillMatchResult {
  score: number;
  matched: string[];
  missing: string[];
  bonus: string[];
}

export function computeJobSkillMatch(
  userSkills: string[],
  job: Pick<JobListing, 'requiredSkills' | 'preferredSkills'>
): JobSkillMatchResult {
  const userSet = new Set(userSkills.map(normalizeSkill).filter(Boolean));
  const reqNorm = Array.from(new Set(job.requiredSkills.map(normalizeSkill).filter(Boolean)));
  const prefNorm = Array.from(new Set(job.preferredSkills.map(normalizeSkill).filter(Boolean)))
    .filter((s) => !reqNorm.includes(s));

  const matched: string[] = [];
  const missing: string[] = [];
  const bonus: string[] = [];

  let earned = 0;
  let maxPossible = 0;

  for (const s of reqNorm) {
    maxPossible += 1.0;
    if (userSet.has(s)) {
      earned += 1.0;
      matched.push(s);
    } else {
      missing.push(s);
    }
  }

  for (const s of prefNorm) {
    maxPossible += 0.5;
    if (userSet.has(s)) {
      earned += 0.5;
      bonus.push(s);
    }
  }

  const score = maxPossible === 0 ? 0 : Math.round((earned / maxPossible) * 100);
  return { score, matched, missing, bonus };
}
