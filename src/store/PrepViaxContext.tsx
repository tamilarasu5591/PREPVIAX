import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  doc,
  setDoc,
  getDoc,
  collection,
  getDocs,
  deleteDoc,
  serverTimestamp,
  limit,
  query,
  Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  testFirestoreConnection,
  handleFirestoreError,
  OperationType,
  signOutUser,
} from '../data/firebaseClient';
import { readSafeStorage, writeSafeStorage } from '../domain/safeStorage';
import {
  createPassportEntry,
  updateMasteryAndSchedule,
} from '../domain/engines';
import { computeStreakDays } from '../domain/core';
import { createUniqueId } from '../domain/safeUrl';
import type {
  ATSReport,
  ApplicationItem,
  AssessmentHistoryItem,
  BookmarkItem,
  CodingRunActivity,
  MasteryNode,
  MistakeNoteItem,
  NotificationItem,
  PassportEntry,
  ResumeDocument,
  StudySession,
  StudyTaskItem,
  ThemeMode,
  UserProfile,
} from '../domain/types';

export interface LocalWorkspaceState {
  profile: UserProfile;
  studySessions: StudySession[];
  masteryNodes: MasteryNode[];
  completedLessonIds: string[];
  completedOverlapIds: string[];
  assessmentHistory: AssessmentHistoryItem[];
  resumes: ResumeDocument[];
  latestAtsReport: ATSReport | null;
  mistakeNotes: MistakeNoteItem[];
  studyTasks: StudyTaskItem[];
  applications: ApplicationItem[];
  bookmarks: BookmarkItem[];
  notifications: NotificationItem[];
  passportLedger: PassportEntry[];
  codingSolvedIds: string[];
  codingActivity: CodingRunActivity[];
  interviewCompletedCount: number;
}

export function createBlankResume(overrides?: Partial<Pick<ResumeDocument, 'fullName' | 'email' | 'targetRole' | 'location' | 'technicalSkills'>>): ResumeDocument {
  return {
    id: createUniqueId('res'),
    label: 'My Resume Draft',
    targetRole: overrides?.targetRole || '',
    fullName: overrides?.fullName || '',
    email: overrides?.email || '',
    phone: '',
    location: overrides?.location || '',
    linkedin: '',
    github: '',
    portfolio: '',
    objective: '',
    summary: '',
    technicalSkills: overrides?.technicalSkills ? [...overrides.technicalSkills] : [],
    softSkills: [],
    education: [],
    experience: [],
    internships: [],
    projects: [],
    certifications: [],
    achievements: [],
    languages: [],
    sectionOrder: [
      'summary',
      'experience',
      'education',
      'projects',
      'skills',
      'certifications',
      'achievements',
      'languages',
      'internships',
    ],
    hiddenSections: [],
    updatedAt: new Date().toISOString(),
  };
}

function createEmptyWorkspaceState(theme: ThemeMode = 'light', uid = 'guest-local'): LocalWorkspaceState {
  return {
    profile: {
      uid,
      fullName: '',
      qualification: '',
      state: '',
      category: 'General',
      targetRole: '',
      skills: [],
      selectedExamIds: [],
      language: 'en',
      theme,
    },
    studySessions: [],
    masteryNodes: [],
    completedLessonIds: [],
    completedOverlapIds: [],
    assessmentHistory: [],
    resumes: [
      {
        ...createBlankResume(),
        id: 'res-default-1',
      },
    ],
    latestAtsReport: null,
    mistakeNotes: [],
    studyTasks: [],
    applications: [],
    bookmarks: [],
    notifications: [
      {
        id: 'notif-welcome',
        title: 'Welcome to PrepViax',
        body: 'Set up your profile, target exams, and skills to personalize your workspace. Always confirm official exam dates, eligibility, and vacancies on government portals.',
        kind: 'verification',
        read: false,
        createdAt: new Date().toISOString(),
      },
    ],
    passportLedger: [],
    codingSolvedIds: [],
    codingActivity: [],
    interviewCompletedCount: 0,
  };
}

const DEFAULT_STATE: LocalWorkspaceState = createEmptyWorkspaceState('light', 'guest-local');

const STORAGE_KEY = 'prepviax_workspace_state';
const STORAGE_VERSION = 3;

function isValidWorkspaceState(v: unknown): v is LocalWorkspaceState {
  return (
    Boolean(v) &&
    typeof v === 'object' &&
    'profile' in (v as object) &&
    Array.isArray((v as LocalWorkspaceState).resumes) &&
    Array.isArray((v as LocalWorkspaceState).studySessions)
  );
}

function normalizeOccurredAt(raw: unknown): string {
  if (typeof raw === 'string') return raw;
  if (raw instanceof Timestamp) return raw.toDate().toISOString();
  if (raw && typeof raw === 'object' && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
    return (raw as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

interface PrepViaxContextValue {
  user: User | null;
  authReady: boolean;
  isPreviewMode: boolean;
  isOnline: boolean;
  recoveredFromCorruption: boolean;
  state: LocalWorkspaceState;
  streakDays: number;
  dueRevisions: MasteryNode[];
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  logStudyMinutes: (minutes: number, topicId?: string) => Promise<void>;
  toggleLessonComplete: (lessonId: string) => void;
  toggleOverlapComplete: (overlapGroupId: string) => void;
  toggleBookmark: (item: Omit<BookmarkItem, 'id' | 'updatedAt'>) => Promise<void>;
  isBookmarked: (kind: BookmarkItem['kind'], refId: string) => boolean;
  addStudyTask: (title: string, dueDate: string, topicId?: string) => Promise<void>;
  toggleStudyTask: (id: string) => Promise<void>;
  deleteStudyTask: (id: string) => Promise<void>;
  addMistakeNote: (note: Omit<MistakeNoteItem, 'id' | 'updatedAt'>) => Promise<void>;
  toggleMistakeMastered: (id: string) => Promise<void>;
  deleteMistakeNote: (id: string) => Promise<void>;
  addApplication: (app: Omit<ApplicationItem, 'id' | 'updatedAt'>) => Promise<void>;
  updateApplicationStage: (id: string, stage: ApplicationItem['stage']) => Promise<void>;
  deleteApplication: (id: string) => Promise<void>;
  markNotificationRead: (id: string) => void;
  recordAssessmentResult: (result: AssessmentHistoryItem) => Promise<void>;
  saveResumeVersion: (docData: ResumeDocument) => Promise<void>;
  setLatestAtsReport: (report: ATSReport | null) => void;
  markCodingSolved: (challengeId: string) => Promise<void>;
  recordCodingRun: (entry: Omit<CodingRunActivity, 'id' | 'ranAt'>) => Promise<void>;
  recordInterviewMilestone: (summary: string) => Promise<void>;
  appendPassport: (kind: PassportEntry['kind'], summary: string, metadata: Record<string, string | number>) => Promise<void>;
  logout: () => Promise<void>;
  dismissCorruptionNotice: () => void;
}

const PrepViaxContext = createContext<PrepViaxContextValue | null>(null);

export function PrepViaxProvider({ children }: { children: React.ReactNode }) {
  const initialLoad = useMemo(
    () => readSafeStorage(STORAGE_KEY, STORAGE_VERSION, isValidWorkspaceState, DEFAULT_STATE),
    []
  );

  const [state, setState] = useState<LocalWorkspaceState>(() => ({
    ...DEFAULT_STATE,
    ...initialLoad.value,
    codingActivity: Array.isArray(initialLoad.value.codingActivity)
      ? initialLoad.value.codingActivity
      : [],
  }));
  const [recoveredFromCorruption, setRecoveredFromCorruption] = useState(
    initialLoad.recoveredFromCorruption
  );
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Refs prevent stale closures on rapid sequential updates (e.g., SHA-256 passport chain)
  const activeUidRef = useRef<string | null>(null);
  const themeRef = useRef<ThemeMode>(state.profile.theme);
  const passportLedgerRef = useRef<PassportEntry[]>(state.passportLedger);
  const passportQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    themeRef.current = state.profile.theme;
  }, [state.profile.theme]);

  useEffect(() => {
    passportLedgerRef.current = state.passportLedger;
  }, [state.passportLedger]);

  // Sync theme with <html class="dark">
  useEffect(() => {
    const mode = state.profile.theme;
    const root = document.documentElement;
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const shouldDark = mode === 'dark' || (mode === 'system' && prefersDark);
    root.classList.toggle('dark', shouldDark);
  }, [state.profile.theme]);

  // Network listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Persist local validated snapshot on state change
  useEffect(() => {
    writeSafeStorage(STORAGE_KEY, STORAGE_VERSION, state);
  }, [state]);

  // Firebase Auth listener + startup connection test + strict per-UID isolation
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      const prevUid = activeUidRef.current;
      const nextUid = fbUser?.uid ?? null;
      activeUidRef.current = nextUid;
      setUser(fbUser);
      setAuthReady(true);

      if (!fbUser) {
        if (prevUid !== null) {
          // Clear previous signed-in user's workspace state on logout
          const clean = createEmptyWorkspaceState(themeRef.current, 'guest-local');
          passportLedgerRef.current = [];
          setState(clean);
        }
        return;
      }

      // Reset state cleanly if switching between different accounts on the same browser
      setState((prev) => {
        if (prev.profile.uid && prev.profile.uid !== fbUser.uid) {
          const fresh = createEmptyWorkspaceState(prev.profile.theme, fbUser.uid);
          fresh.profile.email = fbUser.email ?? '';
          fresh.profile.fullName = fbUser.displayName || '';
          fresh.resumes = [
            {
              ...createBlankResume({
                fullName: fbUser.displayName || '',
                email: fbUser.email || '',
              }),
              id: 'res-default-1',
            },
          ];
          passportLedgerRef.current = [];
          return fresh;
        }
        return prev;
      });

      try {
        const [profSnap, taskSnaps, bmSnaps, appSnaps, noteSnaps, sessionSnaps] = await Promise.all([
          getDoc(doc(db, 'users', fbUser.uid)),
          getDocs(query(collection(db, 'users', fbUser.uid, 'studyTasks'), limit(50))),
          getDocs(query(collection(db, 'users', fbUser.uid, 'bookmarks'), limit(50))),
          getDocs(query(collection(db, 'users', fbUser.uid, 'applications'), limit(50))),
          getDocs(query(collection(db, 'users', fbUser.uid, 'mistakeNotes'), limit(50))),
          getDocs(query(collection(db, 'users', fbUser.uid, 'studySessions'), limit(100))),
        ]);

        // Discard stale async hydration if the user switched/signed out while loading
        if (activeUidRef.current !== fbUser.uid) return;

        const remoteTasks = taskSnaps.docs.map((ds) => {
          const raw = ds.data() as Record<string, unknown>;
          return {
            id: ds.id,
            title: String(raw.title || ''),
            topicId: typeof raw.topicId === 'string' ? raw.topicId : undefined,
            dueDate: String(raw.dueDate || ''),
            done: Boolean(raw.done),
            updatedAt: normalizeOccurredAt(raw.updatedAt),
          } as StudyTaskItem;
        });

        const remoteBookmarks = bmSnaps.docs.map((ds) => {
          const raw = ds.data() as Record<string, unknown>;
          return {
            id: ds.id,
            kind: (raw.kind as BookmarkItem['kind']) || 'exam',
            refId: String(raw.refId || ''),
            title: String(raw.title || ''),
            updatedAt: normalizeOccurredAt(raw.updatedAt),
          } as BookmarkItem;
        });

        const remoteApps = appSnaps.docs.map((ds) => {
          const raw = ds.data() as Record<string, unknown>;
          return {
            id: ds.id,
            title: String(raw.title || ''),
            company: String(raw.company || ''),
            stage: (raw.stage as ApplicationItem['stage']) || 'saved',
            url: typeof raw.url === 'string' ? raw.url : undefined,
            followUpOn: typeof raw.followUpOn === 'string' ? raw.followUpOn : undefined,
            updatedAt: normalizeOccurredAt(raw.updatedAt),
          } as ApplicationItem;
        });

        const remoteNotes = noteSnaps.docs.map((ds) => {
          const raw = ds.data() as Record<string, unknown>;
          return {
            id: ds.id,
            questionId: String(raw.questionId || ''),
            topic: String(raw.topic || ''),
            note: String(raw.note || ''),
            mastered: Boolean(raw.mastered),
            updatedAt: normalizeOccurredAt(raw.updatedAt),
          } as MistakeNoteItem;
        });

        const remoteSessions: StudySession[] = sessionSnaps.docs
          .map((ds) => {
            const raw = ds.data() as Record<string, unknown>;
            return {
              id: ds.id,
              studyMinutes: Number(raw.studyMinutes) || 0,
              topicId: typeof raw.topicId === 'string' ? raw.topicId : undefined,
              occurredAt: normalizeOccurredAt(raw.occurredAt),
            };
          })
          .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

        setState((prev) => {
          const remoteProfile = profSnap.exists() ? (profSnap.data() as Partial<UserProfile>) : null;
          const nextProfile: UserProfile = {
            ...prev.profile,
            ...(remoteProfile || {}),
            uid: fbUser.uid,
            email: fbUser.email ?? prev.profile.email ?? '',
            fullName: remoteProfile?.fullName || fbUser.displayName || prev.profile.fullName || '',
            skills: Array.isArray(remoteProfile?.skills) ? remoteProfile.skills : prev.profile.skills,
            selectedExamIds: Array.isArray(remoteProfile?.selectedExamIds)
              ? remoteProfile.selectedExamIds
              : prev.profile.selectedExamIds,
          };

          // Keep a single blank draft hydrated with the user's real identity if they haven't customized it yet
          const nextResumes =
            prev.resumes.length === 1 && !prev.resumes[0].fullName && !prev.resumes[0].email
              ? [
                  {
                    ...prev.resumes[0],
                    fullName: nextProfile.fullName,
                    email: nextProfile.email || '',
                    targetRole: nextProfile.targetRole || prev.resumes[0].targetRole,
                    location: nextProfile.state || prev.resumes[0].location,
                    technicalSkills:
                      prev.resumes[0].technicalSkills.length > 0
                        ? prev.resumes[0].technicalSkills
                        : nextProfile.skills,
                  },
                ]
              : prev.resumes;

          return {
            ...prev,
            profile: nextProfile,
            resumes: nextResumes,
            studyTasks: remoteTasks,
            bookmarks: remoteBookmarks,
            applications: remoteApps,
            mistakeNotes: remoteNotes,
            studySessions: remoteSessions.length > 0 ? remoteSessions : prev.studySessions,
          };
        });
      } catch (err) {
        console.warn('Could not sync remote profile yet:', err instanceof Error ? err.message : 'sync error');
      }
    });
    return unsub;
  }, []);

  const canWriteCloud = Boolean(user && user.emailVerified);
  const isPreviewMode = !user;

  const setTheme = useCallback((theme: ThemeMode) => {
    setState((prev) => ({ ...prev, profile: { ...prev.profile, theme } }));
  }, []);

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      const nextProfile: UserProfile = {
        ...state.profile,
        ...patch,
        uid: user?.uid || state.profile.uid,
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, profile: nextProfile }));

      if (canWriteCloud && user) {
        const ref = doc(db, 'users', user.uid);
        try {
          const snap = await getDoc(ref);
          const payload: Record<string, unknown> = {
            uid: user.uid,
            fullName: (nextProfile.fullName || 'Learner').slice(0, 120),
            skills: nextProfile.skills.slice(0, 100),
            selectedExamIds: nextProfile.selectedExamIds.slice(0, 10),
            language: nextProfile.language,
            theme: nextProfile.theme,
            updatedAt: serverTimestamp(),
          };
          if (nextProfile.dob && /^\d{4}-\d{2}-\d{2}$/.test(nextProfile.dob)) payload.dob = nextProfile.dob;
          if (nextProfile.category) payload.category = nextProfile.category.slice(0, 40);
          if (nextProfile.state) payload.state = nextProfile.state.slice(0, 60);
          if (nextProfile.qualification) payload.qualification = nextProfile.qualification.slice(0, 120);
          if (nextProfile.targetRole) payload.targetRole = nextProfile.targetRole.slice(0, 120);
          if (!snap.exists()) payload.createdAt = serverTimestamp();
          await setDoc(ref, payload, { merge: true });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
        }
      }
    },
    [state.profile, user, canWriteCloud]
  );

  // Serialized append keeps SHA-256 hash chain unbroken across rapid back-to-back events
  const appendPassport = useCallback(
    async (
      kind: PassportEntry['kind'],
      summary: string,
      metadata: Record<string, string | number>
    ) => {
      const run = async () => {
        const current = passportLedgerRef.current;
        const prevHash = current.length > 0 ? current[current.length - 1].hash : '0'.repeat(64);
        const entry = await createPassportEntry({
          index: current.length,
          kind,
          summary,
          metadata,
          prevHash,
        });
        const nextLedger = [...current, entry];
        passportLedgerRef.current = nextLedger;
        setState((prev) => ({
          ...prev,
          passportLedger: nextLedger,
        }));
      };
      const queued = passportQueueRef.current.then(run, run);
      passportQueueRef.current = queued;
      await queued;
    },
    []
  );

  const logStudyMinutes = useCallback(
    async (minutes: number, topicId?: string) => {
      const clamped = Math.max(1, Math.min(720, Math.round(minutes)));
      const nowIso = new Date().toISOString();
      const session: StudySession = {
        id: createUniqueId('sess'),
        studyMinutes: clamped,
        topicId,
        occurredAt: nowIso,
      };
      setState((prev) => ({ ...prev, studySessions: [session, ...prev.studySessions] }));
      if (canWriteCloud && user) {
        try {
          await setDoc(doc(db, 'users', user.uid, 'studySessions', session.id!), {
            studyMinutes: clamped,
            ...(topicId ? { topicId: topicId.slice(0, 128) } : {}),
            occurredAt: new Date(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/studySessions`);
        }
      }
    },
    [canWriteCloud, user]
  );

  const toggleLessonComplete = useCallback((lessonId: string) => {
    setState((prev) => {
      const has = prev.completedLessonIds.includes(lessonId);
      return {
        ...prev,
        completedLessonIds: has
          ? prev.completedLessonIds.filter((id) => id !== lessonId)
          : [...prev.completedLessonIds, lessonId],
      };
    });
  }, []);

  const toggleOverlapComplete = useCallback((overlapGroupId: string) => {
    setState((prev) => {
      const has = prev.completedOverlapIds.includes(overlapGroupId);
      return {
        ...prev,
        completedOverlapIds: has
          ? prev.completedOverlapIds.filter((id) => id !== overlapGroupId)
          : [...prev.completedOverlapIds, overlapGroupId],
      };
    });
  }, []);

  const isBookmarked = useCallback(
    (kind: BookmarkItem['kind'], refId: string) =>
      state.bookmarks.some((b) => b.kind === kind && b.refId === refId),
    [state.bookmarks]
  );

  const toggleBookmark = useCallback(
    async (item: Omit<BookmarkItem, 'id' | 'updatedAt'>) => {
      const existing = state.bookmarks.find((b) => b.kind === item.kind && b.refId === item.refId);
      const id = existing?.id || `${item.kind}-${item.refId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      if (existing) {
        setState((prev) => ({
          ...prev,
          bookmarks: prev.bookmarks.filter((b) => b.id !== existing.id),
        }));
        if (canWriteCloud && user) {
          await deleteDoc(doc(db, 'users', user.uid, 'bookmarks', id)).catch((err) => {
            console.warn('Bookmark delete sync failed:', err instanceof Error ? err.message : 'error');
          });
        }
      } else {
        const record: BookmarkItem = {
          ...item,
          id,
          updatedAt: new Date().toISOString(),
        };
        setState((prev) => ({ ...prev, bookmarks: [record, ...prev.bookmarks] }));
        if (canWriteCloud && user) {
          await setDoc(doc(db, 'users', user.uid, 'bookmarks', id), {
            kind: item.kind,
            refId: item.refId.slice(0, 128),
            title: item.title.slice(0, 200),
            updatedAt: serverTimestamp(),
          }).catch((err) => {
            console.warn('Bookmark save sync failed:', err instanceof Error ? err.message : 'error');
          });
        }
      }
    },
    [state.bookmarks, canWriteCloud, user]
  );

  const addStudyTask = useCallback(
    async (title: string, dueDate: string, topicId?: string) => {
      const id = createUniqueId('task');
      const item: StudyTaskItem = {
        id,
        title: title.trim().slice(0, 200),
        dueDate,
        topicId,
        done: false,
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, studyTasks: [item, ...prev.studyTasks] }));
      if (canWriteCloud && user) {
        await setDoc(doc(db, 'users', user.uid, 'studyTasks', id), {
          title: item.title,
          dueDate: item.dueDate,
          ...(topicId ? { topicId } : {}),
          done: false,
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Task save sync failed:', err instanceof Error ? err.message : 'error');
        });
      }
    },
    [canWriteCloud, user]
  );

  const toggleStudyTask = useCallback(
    async (id: string) => {
      const current = state.studyTasks.find((t) => t.id === id);
      if (!current) return;
      const nextDone = !current.done;
      setState((prev) => ({
        ...prev,
        studyTasks: prev.studyTasks.map((t) =>
          t.id === id ? { ...t, done: nextDone, updatedAt: new Date().toISOString() } : t
        ),
      }));
      if (canWriteCloud && user) {
        await setDoc(
          doc(db, 'users', user.uid, 'studyTasks', id),
          { done: nextDone, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch((err) => {
          console.warn('Task update sync failed:', err instanceof Error ? err.message : 'error');
        });
      }
    },
    [state.studyTasks, canWriteCloud, user]
  );

  const deleteStudyTask = useCallback(
    async (id: string) => {
      setState((prev) => ({ ...prev, studyTasks: prev.studyTasks.filter((t) => t.id !== id) }));
      if (canWriteCloud && user) {
        await deleteDoc(doc(db, 'users', user.uid, 'studyTasks', id)).catch((err) => {
          console.warn('Task delete sync failed:', err instanceof Error ? err.message : 'error');
        });
      }
    },
    [canWriteCloud, user]
  );

  const addMistakeNote = useCallback(
    async (note: Omit<MistakeNoteItem, 'id' | 'updatedAt'>) => {
      const id = createUniqueId('note');
      const record: MistakeNoteItem = {
        ...note,
        id,
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, mistakeNotes: [record, ...prev.mistakeNotes] }));
      if (canWriteCloud && user) {
        await setDoc(doc(db, 'users', user.uid, 'mistakeNotes', id), {
          questionId: note.questionId.slice(0, 128),
          topic: note.topic.slice(0, 120),
          note: note.note.slice(0, 4000),
          mastered: note.mastered,
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Mistake note save sync failed:', err instanceof Error ? err.message : 'error');
        });
      }
    },
    [canWriteCloud, user]
  );

  const toggleMistakeMastered = useCallback(
    async (id: string) => {
      const current = state.mistakeNotes.find((n) => n.id === id);
      if (!current) return;
      const nextMastered = !current.mastered;
      setState((prev) => ({
        ...prev,
        mistakeNotes: prev.mistakeNotes.map((n) =>
          n.id === id ? { ...n, mastered: nextMastered, updatedAt: new Date().toISOString() } : n
        ),
      }));
      if (canWriteCloud && user) {
        await setDoc(
          doc(db, 'users', user.uid, 'mistakeNotes', id),
          { mastered: nextMastered, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch((err) => {
          console.warn('Mistake note update sync failed:', err instanceof Error ? err.message : 'error');
        });
      }
    },
    [state.mistakeNotes, canWriteCloud, user]
  );

  const deleteMistakeNote = useCallback(
    async (id: string) => {
      setState((prev) => ({ ...prev, mistakeNotes: prev.mistakeNotes.filter((n) => n.id !== id) }));
      if (canWriteCloud && user) {
        await deleteDoc(doc(db, 'users', user.uid, 'mistakeNotes', id)).catch((err) => {
          console.warn('Mistake note delete sync failed:', err instanceof Error ? err.message : 'error');
        });
      }
    },
    [canWriteCloud, user]
  );

  const addApplication = useCallback(
    async (app: Omit<ApplicationItem, 'id' | 'updatedAt'>) => {
      const id = createUniqueId('app');
      const record: ApplicationItem = { ...app, id, updatedAt: new Date().toISOString() };
      setState((prev) => ({ ...prev, applications: [record, ...prev.applications] }));
      if (canWriteCloud && user) {
        await setDoc(doc(db, 'users', user.uid, 'applications', id), {
          title: app.title.slice(0, 160),
          company: app.company.slice(0, 160),
          stage: app.stage,
          ...(app.url && app.url.startsWith('https://') ? { url: app.url.slice(0, 500) } : {}),
          ...(app.followUpOn ? { followUpOn: app.followUpOn.slice(0, 10) } : {}),
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Application save sync failed:', err instanceof Error ? err.message : 'error');
        });
      }
    },
    [canWriteCloud, user]
  );

  const updateApplicationStage = useCallback(
    async (id: string, stage: ApplicationItem['stage']) => {
      setState((prev) => ({
        ...prev,
        applications: prev.applications.map((a) =>
          a.id === id ? { ...a, stage, updatedAt: new Date().toISOString() } : a
        ),
      }));
      if (canWriteCloud && user) {
        await setDoc(
          doc(db, 'users', user.uid, 'applications', id),
          { stage, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch((err) => {
          console.warn('Application stage sync failed:', err instanceof Error ? err.message : 'error');
        });
      }
    },
    [canWriteCloud, user]
  );

  const deleteApplication = useCallback(
    async (id: string) => {
      setState((prev) => ({ ...prev, applications: prev.applications.filter((a) => a.id !== id) }));
      if (canWriteCloud && user) {
        await deleteDoc(doc(db, 'users', user.uid, 'applications', id)).catch((err) => {
          console.warn('Application delete sync failed:', err instanceof Error ? err.message : 'error');
        });
      }
    },
    [canWriteCloud, user]
  );

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const recordAssessmentResult = useCallback(
    async (result: AssessmentHistoryItem) => {
      setState((prev) => {
        const nextNodes = [...prev.masteryNodes];
        for (const pq of result.perQuestion || []) {
          const idx = nextNodes.findIndex((m) => m.overlapGroupId === pq.overlapGroupId);
          const rawConf = pq.confidence;
          const conf: 1 | 2 | 3 | 4 | 5 =
            rawConf === 1 || rawConf === 2 || rawConf === 3 || rawConf === 4 || rawConf === 5
              ? rawConf
              : 3;
          const updated = updateMasteryAndSchedule(idx >= 0 ? nextNodes[idx] : undefined, {
            topicId: pq.overlapGroupId,
            topicName: pq.topic,
            overlapGroupId: pq.overlapGroupId,
            isCorrect: pq.isCorrect,
            timeSpentSec: pq.timeSpentSec,
            confidence: conf,
            timestampIso: result.submittedAt,
          });
          if (idx >= 0) nextNodes[idx] = updated;
          else nextNodes.push(updated);
        }
        return {
          ...prev,
          assessmentHistory: [result, ...prev.assessmentHistory].slice(0, 30),
          masteryNodes: nextNodes,
        };
      });
      await appendPassport(
        'assessment',
        `Completed ${result.testTitle} — Score ${result.score}/${result.maxScore} (${result.accuracyPct}% accuracy)`,
        { testId: result.testId, score: result.score, maxScore: result.maxScore, accuracyPct: result.accuracyPct }
      );
      await logStudyMinutes(Math.max(5, Math.round(result.totalTimeSec / 60)));
    },
    [appendPassport, logStudyMinutes]
  );

  const saveResumeVersion = useCallback(
    async (docData: ResumeDocument) => {
      const updated: ResumeDocument = { ...docData, updatedAt: new Date().toISOString() };
      setState((prev) => ({
        ...prev,
        resumes: [updated, ...prev.resumes.filter((r) => r.id !== updated.id)].slice(0, 15),
      }));
      await appendPassport('resume_version', `Saved resume version: ${updated.label}`, {
        targetRole: updated.targetRole,
        skillCount: updated.technicalSkills.length,
      });
    },
    [appendPassport]
  );

  const setLatestAtsReport = useCallback((report: ATSReport | null) => {
    setState((prev) => ({ ...prev, latestAtsReport: report }));
  }, []);

  const markCodingSolved = useCallback(
    async (challengeId: string) => {
      setState((prev) => ({
        ...prev,
        codingSolvedIds: prev.codingSolvedIds.includes(challengeId)
          ? prev.codingSolvedIds
          : [...prev.codingSolvedIds, challengeId],
      }));
      await appendPassport('coding', `Practiced coding challenge: ${challengeId}`, { challengeId });
    },
    [appendPassport]
  );

  const recordCodingRun = useCallback(
    async (entry: Omit<CodingRunActivity, 'id' | 'ranAt'>) => {
      const ranAt = new Date().toISOString();
      const record: CodingRunActivity = {
        ...entry,
        id: createUniqueId('run'),
        code: entry.code.slice(0, 16000),
        ranAt,
      };
      setState((prev) => ({
        ...prev,
        codingActivity: [record, ...(prev.codingActivity || [])].slice(0, 50),
        codingSolvedIds:
          entry.allPassed && !prev.codingSolvedIds.includes(entry.challengeId)
            ? [...prev.codingSolvedIds, entry.challengeId]
            : prev.codingSolvedIds,
      }));
      await appendPassport(
        'coding',
        `Ran ${entry.challengeTitle} (${entry.language.toUpperCase()}) — ${entry.statusLabel}`,
        {
          challengeId: entry.challengeId,
          language: entry.language,
          passed: entry.passedCount,
          total: entry.totalCount,
        }
      );
      await logStudyMinutes(entry.allPassed ? 10 : 2, `coding:${entry.challengeId}`);
    },
    [appendPassport, logStudyMinutes]
  );

  const recordInterviewMilestone = useCallback(
    async (summary: string) => {
      let nextCount = 0;
      setState((prev) => {
        nextCount = prev.interviewCompletedCount + 1;
        return { ...prev, interviewCompletedCount: nextCount };
      });
      await appendPassport('interview', summary, { session: nextCount || state.interviewCompletedCount + 1 });
    },
    [appendPassport, state.interviewCompletedCount]
  );

  const logout = useCallback(async () => {
    await signOutUser();
  }, []);

  const streakDays = useMemo(() => computeStreakDays(state.studySessions), [state.studySessions]);
  const dueRevisions = useMemo(() => {
    const nowMs = Date.now();
    return state.masteryNodes.filter((n) => new Date(n.nextReviewAt).getTime() <= nowMs);
  }, [state.masteryNodes]);

  const value: PrepViaxContextValue = {
    user,
    authReady,
    isPreviewMode,
    isOnline,
    recoveredFromCorruption,
    state,
    streakDays,
    dueRevisions,
    theme: state.profile.theme,
    setTheme,
    updateProfile,
    logStudyMinutes,
    toggleLessonComplete,
    toggleOverlapComplete,
    toggleBookmark,
    isBookmarked,
    addStudyTask,
    toggleStudyTask,
    deleteStudyTask,
    addMistakeNote,
    toggleMistakeMastered,
    deleteMistakeNote,
    addApplication,
    updateApplicationStage,
    deleteApplication,
    markNotificationRead,
    recordAssessmentResult,
    saveResumeVersion,
    setLatestAtsReport,
    markCodingSolved,
    recordCodingRun,
    recordInterviewMilestone,
    appendPassport,
    logout,
    dismissCorruptionNotice: () => setRecoveredFromCorruption(false),
  };

  return <PrepViaxContext.Provider value={value}>{children}</PrepViaxContext.Provider>;
}

export function usePrepViax(): PrepViaxContextValue {
  const ctx = useContext(PrepViaxContext);
  if (!ctx) throw new Error('usePrepViax must be used inside PrepViaxProvider');
  return ctx;
}
