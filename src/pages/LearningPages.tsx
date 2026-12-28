import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { ExternalLink, CheckCircle2, Play } from 'lucide-react';
import { CATALOG_COURSES } from '../data/catalog';
import { computeCourseCompletion } from '../domain/core';
import { isSafeYoutubeVideoId, safeExternalHref } from '../domain/safeUrl';
import { usePrepViax } from '../store/PrepViaxContext';
import { SafeImage, SampleDataNotice } from '../components/StateViews';
import { Link, useSearchParams } from 'react-router-dom';
import coursePythonImg from '../assets/images/course_python_card_1798441448395.jpg';

export function CoursesPage() {
  const { state, toggleLessonComplete } = usePrepViax();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Structured Learning Courses
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Completion follows each course policy (default: 60% lessons + 40% final quiz pass &ge; 60%).
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {CATALOG_COURSES.map((course) => {
          const quizScores = course.finalQuizTestId
            ? state.assessmentHistory
                .filter((a) => a.testId === course.finalQuizTestId)
                .map((a) => a.accuracyPct)
            : [];
          const finalQuiz = quizScores.length > 0 ? Math.max(...quizScores) : null;
          const progress = computeCourseCompletion(course, state.completedLessonIds, finalQuiz);
          const allLessons = course.modules.flatMap((m) => m.lessons);

          return (
            <article
              key={course.id}
              className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A]"
            >
              <SafeImage
                src={coursePythonImg}
                alt={course.title}
                fallbackTitle={course.category}
                className="h-36 w-full object-cover"
              />
              <div className="flex flex-1 flex-col p-5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {course.category} · {course.level} · {course.completionPolicy === 'lessons_and_quiz' ? '60/40 policy' : 'Lessons only'}
                </p>
                <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                  {course.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {course.description}
                </p>

                <div className="mt-4">
                  <div className="flex justify-between text-xs tabular-nums text-slate-500">
                    <span>{progress.completedLessons}/{progress.totalLessons} lessons</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">{progress.completedPct}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-blue-700 dark:bg-blue-500" style={{ width: `${progress.completedPct}%` }} />
                  </div>
                </div>

                <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  {allLessons.map((lesson) => {
                    const done = state.completedLessonIds.includes(lesson.id);
                    return (
                      <div key={lesson.id} className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => toggleLessonComplete(lesson.id)}
                          className="flex min-w-0 items-center gap-2 text-left text-slate-700 hover:text-blue-700 dark:text-slate-300"
                        >
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${done ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-300 dark:text-slate-600'}`}
                          />
                          <span className="truncate">{lesson.title}</span>
                        </button>
                        <Link
                          to={`/youtube-learning?lesson=${lesson.id}`}
                          className="shrink-0 font-medium text-blue-700 hover:underline dark:text-blue-400"
                        >
                          Watch
                        </Link>
                      </div>
                    );
                  })}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function YouTubeLearningPage() {
  const { state, toggleLessonComplete, logStudyMinutes } = usePrepViax();
  const [searchParams] = useSearchParams();
  const allLessons = CATALOG_COURSES.flatMap((c) => c.modules.flatMap((m) => m.lessons));
  const lessonParam = searchParams.get('lesson');
  const [selectedId, setSelectedId] = useState(lessonParam || allLessons[0]?.id || '');
  useEffect(() => {
    if (lessonParam && allLessons.some((l) => l.id === lessonParam)) {
      setSelectedId(lessonParam);
    }
  }, [lessonParam]);
  const activeLesson = allLessons.find((l) => l.id === selectedId) || allLessons[0];

  if (!activeLesson) return null;
  const done = state.completedLessonIds.includes(activeLesson.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Watch → Learn → Practice → Retain (YouTube LMS)
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Verified curated videos with direct fallback links, clean Markdown study notes, and linked mock practice.
        </p>
      </div>

      <SampleDataNotice text="Fallback direct YouTube links are provided below each player in case embeds are blocked by network or publisher policy." />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-slate-800">
            <div className="aspect-video w-full">
              {isSafeYoutubeVideoId(activeLesson.youtubeVideoId) ? (
                <iframe
                  title={activeLesson.title}
                  src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeLesson.youtubeVideoId)}`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full"
                />
              ) : (
                <div className="flex h-full items-center justify-center p-6 text-center text-xs text-slate-300">
                  Video preview unavailable. Use the direct link below.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0F172A]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeLesson.channelName} · {activeLesson.language} · {activeLesson.estimatedMinutes} min
                </p>
                <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                  {activeLesson.title}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {safeExternalHref(activeLesson.youtubeUrl) && (
                  <a
                    href={safeExternalHref(activeLesson.youtubeUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    Open on YouTube
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!done) void logStudyMinutes(activeLesson.estimatedMinutes, activeLesson.overlapGroupId);
                    toggleLessonComplete(activeLesson.id);
                  }}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium text-white ${
                    done ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-blue-700 hover:bg-blue-800'
                  }`}
                >
                  {done ? 'Completed ✓' : 'Mark Complete'}
                </button>
              </div>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:text-slate-300">
              <div className="mb-2 text-xs font-semibold text-slate-900 dark:text-white">Lesson Notes</div>
              <ReactMarkdown>{activeLesson.notesMarkdown}</ReactMarkdown>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <span className="text-xs text-slate-500">
                Linked practice set: {activeLesson.practiceQuestionIds.length} question(s)
              </span>
              <Link
                to="/mock-tests"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
              >
                <Play className="h-3.5 w-3.5" />
                Practice Topic Quiz Now
              </Link>
            </div>
          </div>
        </div>

        <aside className="space-y-5 lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Curated Lessons</h3>
            <div className="mt-3 space-y-2">
              {allLessons.map((lesson) => {
                const active = lesson.id === activeLesson.id;
                const isDone = state.completedLessonIds.includes(lesson.id);
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => setSelectedId(lesson.id)}
                    className={`w-full rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-100'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-medium">
                      <span className="truncate">{lesson.title}</span>
                      {isDone && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{lesson.channelName} · {lesson.estimatedMinutes}m</div>
                  </button>
                );
              })}
            </div>
          </div>

        </aside>
      </div>
    </div>
  );
}
