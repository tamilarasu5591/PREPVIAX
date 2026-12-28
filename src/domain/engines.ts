import { normalizeSkill } from './core.ts';
import type {
  ATSReport,
  ExamCatalogItem,
  ExamSyllabus,
  MarkingScheme,
  MasteryNode,
  PassportEntry,
  PublicQuestion,
} from './types';

export interface MasteryAttempt {
  topicId: string;
  topicName: string;
  overlapGroupId: string;
  isCorrect: boolean;
  timeSpentSec: number;
  targetTimeSec?: number;
  confidence: 1 | 2 | 3 | 4 | 5;
  timestampIso: string;
}

const FSRS_INTERVALS: Array<1 | 3 | 7 | 14 | 30> = [1, 3, 7, 14, 30];

/** Adaptive Knowledge Graph + FSRS-style spaced repetition update. */
export function updateMasteryAndSchedule(
  prev: MasteryNode | undefined,
  attempt: MasteryAttempt
): MasteryNode {
  const targetSec = attempt.targetTimeSec ?? 60;
  const speedBonus = attempt.isCorrect
    ? attempt.timeSpentSec <= targetSec * 0.75
      ? 10
      : attempt.timeSpentSec <= targetSec
      ? 4
      : -4
    : -6;
  const confidenceSignal = attempt.isCorrect ? (attempt.confidence - 3) * 3 : -(attempt.confidence * 2.5);
  const baseDelta = attempt.isCorrect ? 14 : -12;

  const prevScore = prev?.score ?? 40;
  const nextScore = Math.max(0, Math.min(100, Math.round(prevScore + baseDelta + speedBonus * 0.5 + confidenceSignal * 0.5)));

  const prevIntervalIdx = prev ? FSRS_INTERVALS.indexOf(prev.intervalDays) : -1;
  let nextIdx: number;
  if (!attempt.isCorrect) {
    nextIdx = 0; // Reset to 1 day on wrong answer
  } else if (nextScore >= 85 && attempt.confidence >= 4) {
    nextIdx = Math.min(FSRS_INTERVALS.length - 1, Math.max(1, prevIntervalIdx + 2));
  } else {
    nextIdx = Math.min(FSRS_INTERVALS.length - 1, prevIntervalIdx + 1);
  }
  const intervalDays = FSRS_INTERVALS[Math.max(0, nextIdx)];

  const ts = new Date(attempt.timestampIso);
  const nextReview = new Date(ts.getTime() + intervalDays * 86400 * 1000).toISOString();
  const attempts = (prev?.attempts ?? 0) + 1;
  const correctCount = (prev?.correctCount ?? 0) + (attempt.isCorrect ? 1 : 0);
  const avgTimeSec = Math.round(((prev?.avgTimeSec ?? attempt.timeSpentSec) * (attempts - 1) + attempt.timeSpentSec) / attempts);
  const confidenceAvg = Number((((prev?.confidenceAvg ?? attempt.confidence) * (attempts - 1) + attempt.confidence) / attempts).toFixed(1));

  return {
    topicId: attempt.topicId,
    topicName: attempt.topicName,
    overlapGroupId: attempt.overlapGroupId,
    score: nextScore,
    attempts,
    correctCount,
    avgTimeSec,
    confidenceAvg,
    lastReviewedAt: attempt.timestampIso,
    intervalDays,
    nextReviewAt: nextReview,
  };
}

export interface NextBestAction {
  title: string;
  reason: string;
  ctaLabel: string;
  route: string;
  priority: 'Urgent Revision' | 'Diagnostic' | 'Skill Gap' | 'Momentum';
}

export function getNextBestAction(params: {
  masteryNodes: MasteryNode[];
  assessmentCount: number;
  missingAtsSkills: string[];
  nowIso?: string;
}): NextBestAction {
  const now = params.nowIso ?? new Date().toISOString();
  if (params.assessmentCount === 0) {
    return {
      title: 'Take your first diagnostic mock test',
      reason: 'Unlock your personalized Knowledge Graph, IST readiness score, and weak-topic schedule.',
      ctaLabel: 'Start Diagnostic',
      route: '/mock-tests',
      priority: 'Diagnostic',
    };
  }

  const due = params.masteryNodes
    .filter((n) => n.nextReviewAt <= now)
    .sort((a, b) => a.score - b.score);

  if (due.length > 0) {
    return {
      title: `Revise ${due[0].topicName} (mastery ${due[0].score}/100)`,
      reason: `Scheduled by spaced repetition (${due[0].intervalDays}-day interval due). Reviewing now preserves recall.`,
      ctaLabel: 'Practice Now',
      route: '/mock-tests',
      priority: 'Urgent Revision',
    };
  }

  const weakest = [...params.masteryNodes].sort((a, b) => a.score - b.score)[0];
  if (weakest && weakest.score < 65) {
    return {
      title: `Strengthen ${weakest.topicName} (${weakest.score}/100)`,
      reason: 'Lowest-scoring topic in your Knowledge Graph gives the highest immediate score lift.',
      ctaLabel: 'Open Study Plan',
      route: '/study-planner',
      priority: 'Momentum',
    };
  }

  if (params.missingAtsSkills.length > 0) {
    return {
      title: `Close skill gap: ${params.missingAtsSkills[0]}`,
      reason: 'Flagged by your latest ATS resume check and queued for your mock interview loop.',
      ctaLabel: 'View Skill Gaps',
      route: '/skill-gap',
      priority: 'Skill Gap',
    };
  }

  return {
    title: 'Run a full timed sectional mock',
    reason: 'All tracked topics are above 65% mastery — build exam pressure resilience next.',
    ctaLabel: 'Open Simulator',
    route: '/mock-tests',
    priority: 'Momentum',
  };
}

export interface SyllabusComparisonResult {
  selectedExams: ExamCatalogItem[];
  commonTopics: Array<{
    overlapGroupId: string;
    name: string;
    estimatedHours: number;
    coveredByExamIds: string[];
    completed: boolean;
  }>;
  specificByExam: Record<string, Array<{
    overlapGroupId: string;
    name: string;
    estimatedHours: number;
    completed: boolean;
  }>>;
  combinedCompletionPct: number;
  totalIndividualHours: number;
  combinedUniqueHours: number;
  estimatedHoursSaved: number;
}

/**
 * Multi-Exam Syllabus Overlap & Synergy Planner.
 * Strictly compares reviewed `overlapGroupId` mappings — NEVER fuzzy name matching alone.
 */
export function compareExamSyllabi(
  exams: ExamCatalogItem[],
  syllabi: ExamSyllabus[],
  completedOverlapIds: string[]
): SyllabusComparisonResult {
  const completedSet = new Set(completedOverlapIds);
  const byGroup = new Map<string, { name: string; hours: number; examIds: Set<string> }>();
  let totalIndividualHours = 0;

  for (const exam of exams) {
    const syl = syllabi.find((s) => s.examId === exam.id);
    if (!syl) continue;
    const seenInExam = new Set<string>();
    for (const paper of syl.papers) {
      for (const subject of paper.subjects) {
        for (const unit of subject.units) {
          for (const topic of unit.topics) {
            if (!topic.overlapGroupId) continue;
            if (seenInExam.has(topic.overlapGroupId)) continue;
            seenInExam.add(topic.overlapGroupId);
            totalIndividualHours += topic.estimatedHours;

            const existing = byGroup.get(topic.overlapGroupId);
            if (existing) {
              existing.examIds.add(exam.id);
              existing.hours = Math.max(existing.hours, topic.estimatedHours);
            } else {
              byGroup.set(topic.overlapGroupId, {
                name: topic.name,
                hours: topic.estimatedHours,
                examIds: new Set([exam.id]),
              });
            }
          }
        }
      }
    }
  }

  const commonTopics: SyllabusComparisonResult['commonTopics'] = [];
  const specificByExam: SyllabusComparisonResult['specificByExam'] = {};
  for (const e of exams) specificByExam[e.id] = [];

  let combinedUniqueHours = 0;
  let completedCount = 0;

  for (const [overlapGroupId, info] of byGroup.entries()) {
    combinedUniqueHours += info.hours;
    const completed = completedSet.has(overlapGroupId);
    if (completed) completedCount += 1;
    if (info.examIds.size >= 2) {
      commonTopics.push({
        overlapGroupId,
        name: info.name,
        estimatedHours: info.hours,
        coveredByExamIds: Array.from(info.examIds),
        completed,
      });
    } else {
      const onlyExam = Array.from(info.examIds)[0];
      specificByExam[onlyExam]?.push({
        overlapGroupId,
        name: info.name,
        estimatedHours: info.hours,
        completed,
      });
    }
  }

  const totalUnique = byGroup.size;
  return {
    selectedExams: exams,
    commonTopics: commonTopics.sort((a, b) => b.coveredByExamIds.length - a.coveredByExamIds.length),
    specificByExam,
    combinedCompletionPct: totalUnique === 0 ? 0 : Math.round((completedCount / totalUnique) * 100),
    totalIndividualHours,
    combinedUniqueHours,
    estimatedHoursSaved: Math.max(0, totalIndividualHours - combinedUniqueHours),
  };
}

/**
 * Explainable PrepViax ATS Heuristic Compatibility Model (0–100):
 * Keyword alignment 30% + Section completeness 20% + Required skill coverage 15% +
 * Relevant achievements 15% + Document structure/parsing 10% + Readability/consistency 10%.
 */
export function evaluateATSHeuristic(params: {
  resumeText: string;
  jobDescription: string;
  requiredSkills: string[];
  targetRole: string;
}): ATSReport {
  const resumeLower = params.resumeText.toLowerCase();
  const jdLower = params.jobDescription.toLowerCase();

  // Extract normalized JD skill keywords
  const KNOWN_TECH = [
    'python', 'javascript', 'typescript', 'react', 'node.js', 'sql', 'postgresql',
    'mongodb', 'git', 'docker', 'aws', 'rest api', 'java', 'c++', 'html', 'css',
    'tailwind', 'data structures', 'algorithms', 'dbms', 'linux', 'excel', 'power bi',
    'testing', 'ci/cd', 'kubernetes', 'django', 'flask', 'spring boot', 'agile',
  ];

  const matchesSkillToken = (text: string, skill: string): boolean => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    return pattern.test(text);
  };

  const userReq = params.requiredSkills.map(normalizeSkill).filter(Boolean);
  const autoJdSkills = KNOWN_TECH.filter((kw) => matchesSkillToken(jdLower, kw));
  const targetSkills = Array.from(new Set([...userReq, ...autoJdSkills]));

  const foundSkills: string[] = [];
  const missingSkills: string[] = [];
  for (const s of targetSkills) {
    if (matchesSkillToken(resumeLower, s)) {
      foundSkills.push(s);
    } else {
      missingSkills.push(s);
    }
  }
  const bonusSkills = KNOWN_TECH.filter((kw) => !targetSkills.includes(kw) && matchesSkillToken(resumeLower, kw)).slice(0, 8);
  const hasTargets = targetSkills.length > 0;
  const keywordMatchPct = hasTargets
    ? Math.round((foundSkills.length / targetSkills.length) * 100)
    : Math.min(100, bonusSkills.length * 16);

  // Section completeness (20%)
  const sections = ['summary', 'education', 'experience', 'project', 'skill', 'certification'];
  const presentSections = sections.filter((sec) => resumeLower.includes(sec)).length;
  const sectionScore = Math.round((presentSections / sections.length) * 100);

  // Required skill coverage (15%)
  const reqFound = userReq.filter((s) => matchesSkillToken(resumeLower, s)).length;
  const reqCoverageScore = userReq.length === 0 ? keywordMatchPct : Math.round((reqFound / userReq.length) * 100);

  // Relevant achievements / quantified metrics (15%)
  const metricMatches = params.resumeText.match(/\b\d+(?:\.\d+)?(?:%|x|\+|k|ms|sec|hours|days|users|projects)(?=$|[\s,.;:)!?])/gi) ?? [];
  const actionVerbs = ['built', 'developed', 'implemented', 'designed', 'improved', 'reduced', 'led', 'automated', 'created', 'optimized'];
  const verbCount = actionVerbs.filter((v) => resumeLower.includes(v)).length;
  const achievementScore = Math.min(100, metricMatches.length * 18 + verbCount * 10);

  // Structure & parsing safety (10%)
  const parsingFlags: string[] = [];
  if (params.resumeText.includes('│') || params.resumeText.includes('\t\t')) {
    parsingFlags.push('Detected multi-column or tab-aligned layout characters that can confuse legacy ATS parsers.');
  }
  if (params.resumeText.length < 250) {
    parsingFlags.push('Resume text is very brief (<250 characters); add verified education, projects, and skills.');
  }
  if (!/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(params.resumeText)) {
    parsingFlags.push('Missing email address in resume text.');
  }
  const structureScore = Math.max(20, 100 - parsingFlags.length * 22);

  // Readability / consistency (10%)
  const words = params.resumeText.trim().split(/\s+/).filter(Boolean).length;
  const readabilityScore = words >= 180 && words <= 900 ? 92 : words >= 100 ? 70 : 40;

  const statusOf = (n: number): 'Strong' | 'Needs Improvement' | 'Missing' =>
    n >= 75 ? 'Strong' : n >= 40 ? 'Needs Improvement' : 'Missing';

  const factors: ATSReport['factors'] = [
    {
      label: hasTargets ? 'Keyword Alignment' : 'Skill Visibility',
      weight: 30,
      score: keywordMatchPct,
      status: statusOf(keywordMatchPct),
      note: hasTargets
        ? `${foundSkills.length} of ${targetSkills.length} JD keywords matched.`
        : `${bonusSkills.length} core technical skill(s) detected. Paste a job description for tailored JD matching.`,
    },
    { label: 'Section Completeness', weight: 20, score: sectionScore, status: statusOf(sectionScore), note: `${presentSections} of ${sections.length} core sections detected.` },
    { label: 'Required Skill Coverage', weight: 15, score: reqCoverageScore, status: statusOf(reqCoverageScore), note: userReq.length ? `${reqFound} of ${userReq.length} required skills present.` : hasTargets ? 'Derived from JD keywords.' : 'Add required skills or a JD to compare.' },
    { label: 'Relevant Achievements', weight: 15, score: achievementScore, status: statusOf(achievementScore), note: `${metricMatches.length} quantified ${metricMatches.length === 1 ? 'metric' : 'metrics'} and ${verbCount} action ${verbCount === 1 ? 'verb' : 'verbs'} detected.` },
    { label: 'Document Structure / Parsing', weight: 10, score: structureScore, status: statusOf(structureScore), note: parsingFlags.length === 0 ? 'Clean single-column ATS-safe text flow.' : `${parsingFlags.length} parsing flag(s) found.` },
    { label: 'Readability & Consistency', weight: 10, score: readabilityScore, status: statusOf(readabilityScore), note: `${words} words (target 180–900 words for freshers/early-career).` },
  ];

  const overallScore = Math.round(factors.reduce((sum, f) => sum + (f.score * f.weight) / 100, 0));

  const contactCompleteness = [
    { label: 'Email address', present: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(params.resumeText) },
    { label: 'Phone number', present: /(\+91[-\s]?)?[6-9]\d{9}|\d{3}[-\s]\d{3}[-\s]\d{4}/.test(params.resumeText) },
    { label: 'LinkedIn profile', present: /linkedin\.com/i.test(params.resumeText) },
    { label: 'GitHub / Portfolio', present: /github\.com|gitlab\.com|portfolio/i.test(params.resumeText) },
  ];

  const gapClosingPlan: ATSReport['gapClosingPlan'] = missingSkills.slice(0, 6).map((skill, idx) => ({
    skill,
    priority: idx < 3 ? 'High' : 'Medium',
    action: `Complete a hands-on exercise in ${skill} and only add it to your resume once you can explain a real project you built with it.`,
    resourceHint: `Search "${skill} fundamentals for placements" in YouTube Learning.`,
    interviewProbe: `You listed ${params.targetRole || 'this role'} as your target. Can you walk through how you would learn or apply ${skill} in a production task?`,
  }));

  return {
    overallScore,
    keywordMatchPct,
    foundSkills,
    missingSkills,
    bonusSkills,
    factors,
    parsingFlags,
    contactCompleteness,
    gapClosingPlan,
    disclaimer:
      'PrepViax heuristic compatibility model (not a universal ATS standard). Scores are estimates only and never guarantee shortlisting or interviews.',
  };
}

export interface PressureReport {
  totalAttempted: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  timeWastedOnWrongSec: number;
  avgTimeCorrectSec: number;
  negativeMarksLost: number;
  lowConfidenceWrongCount: number;
  marksSavedIfSkipped: number;
  riskWarnings: string[];
}

export function analyzePressureReport(
  questions: PublicQuestion[],
  results: Array<{
    questionId: string;
    selectedIndex: number | null;
    isCorrect: boolean;
    timeSpentSec: number;
    confidence?: 1 | 2 | 3 | 4 | 5;
  }>,
  markingScheme: MarkingScheme
): PressureReport {
  let correctCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;
  let timeWastedOnWrongSec = 0;
  let correctTimeSum = 0;
  let lowConfidenceWrongCount = 0;

  for (const r of results) {
    if (r.selectedIndex === null) {
      unattemptedCount += 1;
    } else if (r.isCorrect) {
      correctCount += 1;
      correctTimeSum += r.timeSpentSec;
    } else {
      incorrectCount += 1;
      timeWastedOnWrongSec += r.timeSpentSec;
      if (typeof r.confidence === 'number' && r.confidence <= 2) {
        lowConfidenceWrongCount += 1;
      }
    }
  }

  const penalty = Math.abs(markingScheme.incorrect);
  const negativeMarksLost = Number((incorrectCount * penalty).toFixed(2));
  const marksSavedIfSkipped = markingScheme.incorrect < 0
    ? Number((lowConfidenceWrongCount * penalty).toFixed(2))
    : 0;
  const riskWarnings: string[] = [];
  if (markingScheme.incorrect < 0 && incorrectCount >= 2) {
    riskWarnings.push(`Negative marking deducted ${negativeMarksLost} marks across ${incorrectCount} wrong attempt(s). Skip low-confidence guesses.`);
  }
  if (marksSavedIfSkipped > 0) {
    riskWarnings.push(`No-Guess Check: skipping ${lowConfidenceWrongCount} wrong low-confidence guess(es) would have saved ${marksSavedIfSkipped} negative mark(s).`);
  }
  if (timeWastedOnWrongSec > 90) {
    riskWarnings.push(`${timeWastedOnWrongSec}s spent on incorrect questions. Practice a 60-second skip rule.`);
  }
  if (questions.length > 0 && unattemptedCount > questions.length * 0.4) {
    riskWarnings.push('More than 40% of questions were left unattempted — improve first-pass pacing.');
  }

  return {
    totalAttempted: correctCount + incorrectCount,
    correctCount,
    incorrectCount,
    unattemptedCount,
    timeWastedOnWrongSec,
    avgTimeCorrectSec: correctCount === 0 ? 0 : Math.round(correctTimeSum / correctCount),
    negativeMarksLost,
    lowConfidenceWrongCount,
    marksSavedIfSkipped,
    riskWarnings,
  };
}

/** Computes a SHA-256 hex digest using Web Crypto API (Node 22+ and all modern browsers). */
export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  const bytes = Array.from(new Uint8Array(hashBuffer));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function createPassportEntry(params: {
  index: number;
  kind: PassportEntry['kind'];
  summary: string;
  metadata: Record<string, string | number>;
  prevHash: string;
  createdAt?: string;
}): Promise<PassportEntry> {
  const createdAt = params.createdAt ?? new Date().toISOString();
  const canonicalPayload = JSON.stringify({
    index: params.index,
    kind: params.kind,
    summary: params.summary,
    createdAt,
    metadata: params.metadata,
    prevHash: params.prevHash,
  });
  const hash = await sha256Hex(canonicalPayload);
  return {
    id: `ledger-${params.index}-${hash.slice(0, 8)}`,
    index: params.index,
    kind: params.kind,
    summary: params.summary,
    createdAt,
    metadata: params.metadata,
    prevHash: params.prevHash,
    hash,
  };
}

export async function verifyPassportChain(
  entries: PassportEntry[]
): Promise<{ valid: boolean; brokenAtIndex: number | null }> {
  let expectedPrev = '0'.repeat(64);
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.prevHash !== expectedPrev) {
      return { valid: false, brokenAtIndex: i };
    }
    const canonicalPayload = JSON.stringify({
      index: e.index,
      kind: e.kind,
      summary: e.summary,
      createdAt: e.createdAt,
      metadata: e.metadata,
      prevHash: e.prevHash,
    });
    const recomputed = await sha256Hex(canonicalPayload);
    if (recomputed !== e.hash) {
      return { valid: false, brokenAtIndex: i };
    }
    expectedPrev = e.hash;
  }
  return { valid: true, brokenAtIndex: null };
}

export interface RecordDiff {
  field: string;
  before: string;
  after: string;
}

export function diffCatalogRecords(
  prev: Record<string, unknown>,
  next: Record<string, unknown>
): RecordDiff[] {
  const keys = Array.from(new Set([...Object.keys(prev), ...Object.keys(next)]));
  const diffs: RecordDiff[] = [];
  for (const k of keys) {
    const b = JSON.stringify(prev[k] ?? '');
    const a = JSON.stringify(next[k] ?? '');
    if (b !== a) {
      diffs.push({ field: k, before: b, after: a });
    }
  }
  return diffs;
}
