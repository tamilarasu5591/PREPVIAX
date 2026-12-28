export type ThemeMode = 'light' | 'dark' | 'system';
export type LanguageCode = 'en' | 'ta';

export interface UserProfile {
  uid: string;
  fullName: string;
  email?: string;
  dob?: string; // YYYY-MM-DD
  targetExamDate?: string; // YYYY-MM-DD (local IST countdown, never sent to AI)
  category?: 'General' | 'OBC' | 'BC' | 'MBC' | 'SC' | 'ST' | 'EWS' | 'PwD' | string;
  state?: string;
  qualification?: string;
  targetRole?: string;
  skills: string[];
  selectedExamIds: string[];
  language: LanguageCode;
  theme: ThemeMode;
  createdAt?: string;
  updatedAt?: string;
}

export interface StudySession {
  id?: string;
  studyMinutes: number;
  topicId?: string;
  occurredAt: string; // ISO string
}

export interface ExamCatalogItem {
  id: string;
  name: string;
  category: 'government-central' | 'government-tamilnadu' | 'government-banking' | 'government-railway' | 'private-placement';
  conductingBody: string;
  officialWebsite: string;
  qualification: string[];
  qualificationLevels?: string[]; // Normalized for eligibility checks
  ageMin?: number;
  ageMax?: number;
  categoryAgeRelaxation?: Record<string, number>;
  ageRelaxationNote?: string;
  selectionProcess: string[];
  stages?: string[];
  subjects: string[];
  negativeMarking?: string;
  status: 'published' | 'published-sample' | 'sample-verify' | 'draft-sample';
  sourceType: 'sample-data' | 'prepviax-practice-pattern' | 'verified';
  lastVerifiedDate: string;
  cycleSchedule?: string;
  applicationUrl?: string;
  notificationUrl?: string;
  disclaimer?: string;
}

export interface SyllabusSubtopic {
  name: string;
}

export interface SyllabusTopic {
  id: string;
  name: string;
  overlapGroupId: string; // Canonical reviewed ID — never fuzzy match alone
  difficulty: 'Easy' | 'Medium' | 'Hard';
  importance: 'High' | 'Medium' | 'Low';
  estimatedHours: number;
  subtopics: string[];
}

export interface SyllabusUnit {
  id: string;
  name: string;
  topics: SyllabusTopic[];
}

export interface SyllabusSubject {
  id: string;
  name: string;
  units: SyllabusUnit[];
}

export interface SyllabusPaper {
  id: string;
  name: string;
  subjects: SyllabusSubject[];
}

export interface ExamSyllabus {
  examId: string;
  version: string;
  stage: string;
  papers: SyllabusPaper[];
}

export interface MarkingScheme {
  correct: number;
  incorrect: number;
  unattempted: number;
}

export interface CatalogTest {
  id: string;
  examId: string;
  title: string;
  category: 'government-mock' | 'private-mock' | 'diagnostic' | 'coding';
  durationMinutes: number;
  totalQuestions: number;
  sections: string[];
  markingScheme: MarkingScheme;
  randomizeQuestions?: boolean;
  allowResume?: boolean;
  status: string;
  sourceType: string;
}

/** Public question shape — STRICTLY excludes correctIndex and explanation */
export interface PublicQuestion {
  id: string;
  testSetId: string;
  examId: string;
  section: string;
  topic: string;
  overlapGroupId: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  prompt: string;
  options: string[];
  sourceType: string;
  status: string;
}

export interface LessonItem {
  id: string;
  title: string;
  youtubeVideoId: string;
  youtubeUrl: string;
  channelName: string;
  language: string;
  skillLevel: string;
  topicTags: string[];
  overlapGroupId?: string;
  learningObjectives: string[];
  notesMarkdown: string;
  estimatedMinutes: number;
  practiceQuestionIds: string[];
  status: string;
}

export interface CourseModule {
  id: string;
  title: string;
  lessons: LessonItem[];
}

export interface CatalogCourse {
  id: string;
  title: string;
  category: string;
  level: string;
  language?: string;
  completionPolicy: 'lessons_only' | 'lessons_and_quiz';
  finalQuizTestId?: string;
  description?: string;
  modules: CourseModule[];
}

export interface JobListing {
  id: string;
  title: string;
  company: string;
  location: string;
  workMode: 'On-site' | 'Hybrid' | 'Remote';
  employmentType: string;
  qualification: string;
  experience: string;
  salaryRange: string;
  requiredSkills: string[];
  preferredSkills: string[];
  applicationUrl: string;
  sourceType: string;
  lastVerifiedDate: string;
  disclaimer: string;
}

export interface InterviewQuestion {
  id: string;
  category: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  prompt: string;
  relatedSkill?: string;
}

export interface CodingChallenge {
  id: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  topic: string;
  prompt: string;
  constraints: string[];
  starterCode: Record<'python' | 'javascript' | 'java' | 'cpp', string>;
  sampleCases: Array<{ input: string; expected: string; explanation?: string }>;
  complexityHint: string;
  solutionOutline: string;
}

export interface CodingRunActivity {
  id: string;
  challengeId: string;
  challengeTitle: string;
  language: 'javascript' | 'python' | 'java' | 'cpp';
  passedCount: number;
  totalCount: number;
  allPassed: boolean;
  statusLabel: string;
  execTimeMs?: number;
  code: string;
  ranAt: string; // ISO string
}

export interface MasteryNode {
  topicId: string;
  topicName: string;
  overlapGroupId: string;
  score: number; // 0-100
  attempts: number;
  correctCount: number;
  avgTimeSec: number;
  confidenceAvg: number; // 1-5
  lastReviewedAt: string;
  intervalDays: 1 | 3 | 7 | 14 | 30;
  nextReviewAt: string;
}

export interface AssessmentHistoryItem {
  id: string;
  testId: string;
  testTitle: string;
  category: CatalogTest['category'];
  submittedAt: string;
  score: number;
  maxScore: number;
  accuracyPct: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  totalTimeSec: number;
  perQuestion?: Array<{
    questionId: string;
    prompt?: string;
    options?: string[];
    selectedIndex: number | null;
    correctIndex: number;
    isCorrect: boolean;
    timeSpentSec: number;
    confidence?: 1 | 2 | 3 | 4 | 5;
    explanation: string;
    topic: string;
    overlapGroupId: string;
  }>;
}

export interface ResumeExperience {
  id: string;
  role: string;
  company: string;
  duration: string;
  location?: string;
  bullets: string[];
}

export interface ResumeEducation {
  id: string;
  degree: string;
  institution: string;
  year: string;
  score?: string;
}

export interface ResumeProject {
  id: string;
  title: string;
  techStack: string;
  link?: string;
  bullets: string[];
}

export type ResumeThemeId = 'classic-split' | 'centered-editorial' | 'modern-minimal' | 'compact-tech';
export type ResumeDensity = 'compact' | 'standard' | 'spacious';

export interface ResumeAppearance {
  themeId: ResumeThemeId;
  headingColor: string;
  bodyColor: string;
  backgroundColor: string;
  linkColor: string;
  fontFamily: string;
  density: ResumeDensity;
}

export type ResumeSectionKey =
  | 'summary'
  | 'skills'
  | 'experience'
  | 'internships'
  | 'projects'
  | 'education'
  | 'certifications'
  | 'achievements'
  | 'languages';

export interface ResumeDocument {
  id: string;
  label: string;
  targetRole: string;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  portfolio: string;
  objective: string;
  summary: string;
  technicalSkills: string[];
  softSkills: string[];
  education: ResumeEducation[];
  experience: ResumeExperience[];
  internships: ResumeExperience[];
  projects: ResumeProject[];
  certifications: string[];
  achievements: string[];
  languages: string[];
  sectionOrder: Array<ResumeSectionKey>;
  hiddenSections?: Array<ResumeSectionKey>;
  appearance?: ResumeAppearance;
  updatedAt: string;
}

export interface ATSFactorBreakdown {
  label: string;
  weight: number;
  score: number;
  status: 'Strong' | 'Needs Improvement' | 'Missing';
  note: string;
}

export interface ATSReport {
  overallScore: number;
  keywordMatchPct: number;
  foundSkills: string[];
  missingSkills: string[];
  bonusSkills: string[];
  factors: ATSFactorBreakdown[];
  parsingFlags: string[];
  contactCompleteness: { label: string; present: boolean }[];
  gapClosingPlan: Array<{
    skill: string;
    priority: 'High' | 'Medium';
    action: string;
    resourceHint: string;
    interviewProbe: string;
  }>;
  disclaimer: string;
}

export interface PassportEntry {
  id: string;
  index: number;
  kind: 'assessment' | 'course_completion' | 'interview' | 'resume_version' | 'coding';
  summary: string;
  createdAt: string;
  metadata: Record<string, string | number>;
  prevHash: string;
  hash: string;
}

export interface MistakeNoteItem {
  id: string;
  questionId: string;
  topic: string;
  prompt?: string;
  note: string;
  mastered: boolean;
  updatedAt: string;
}

export interface StudyTaskItem {
  id: string;
  title: string;
  topicId?: string;
  dueDate: string;
  done: boolean;
  updatedAt: string;
}

export interface ApplicationItem {
  id: string;
  title: string;
  company: string;
  stage: 'saved' | 'applied' | 'test' | 'interview' | 'offer' | 'closed';
  url?: string;
  followUpOn?: string;
  updatedAt: string;
}

export interface BookmarkItem {
  id: string;
  kind: 'exam' | 'course' | 'lesson' | 'job' | 'question';
  refId: string;
  title: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  kind: 'revision' | 'verification' | 'milestone' | 'system';
  read: boolean;
  createdAt: string;
}
