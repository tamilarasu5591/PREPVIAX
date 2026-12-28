import { useState, useRef, useEffect, useMemo, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  ChevronDown,
  FileSearch,
  Lock,
  Map,
  MessageSquare,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';
import { streamNovaChat } from '../data/apiClient';
import { usePrepViax } from '../store/PrepViaxContext';
import { SafeImage, ErrorState } from '../components/StateViews';
import { CATALOG_COURSES, CATALOG_EXAMS } from '../data/catalog';
import { createUniqueId, isSafeExternalUrl } from '../domain/safeUrl';
import mentorAvatarImg from '../assets/images/nova_mentor_avatar_1798441448431.jpg';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  elapsedMs?: number;
}

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Hello! I am **PrepViax AI**, your career and exam mentor. Pick a tool on the left or ask me about exam strategy, study schedules, conceptual doubts, or resume improvement. I will never invent official exam dates, vacancies, or unconfirmed resume claims.',
};

const TOOL_MODES = [
  {
    id: 'qa',
    label: 'Q&A Career Chat',
    desc: 'Exam strategy & doubts',
    icon: MessageSquare,
    prompt: 'Compare SSC CGL and TNPSC Group IV overlap and suggest a realistic weekly split for 2 hours/day.',
  },
  {
    id: 'resume',
    label: 'Resume Review',
    desc: 'Bullet clarity & keywords',
    icon: FileSearch,
    prompt: 'Review how I should structure a fresher Software Engineer resume summary without exaggerating experience.',
  },
  {
    id: 'roadmap',
    label: 'Roadmap Generator',
    desc: 'Weekly IST plan',
    icon: Map,
    prompt: 'Create a focused 4-week study roadmap for Python, SQL, and Quantitative Aptitude fundamentals.',
  },
  {
    id: 'interview',
    label: 'Interview Coach',
    desc: 'Mock Q&A & rubric',
    icon: Mic,
    prompt: 'Ask me one realistic technical interview question on SQL joins and explain what a strong answer includes.',
  },
];

const QUICK_ACTIONS = [
  { label: 'Career Strategy', prompt: 'Help me balance government exam prep with private software placement prep.' },
  { label: 'Resume Review', prompt: 'Give me a checklist to improve my project bullets with verified outcomes.' },
  { label: 'Interview Prep', prompt: 'Give me 3 STAR-method prompts for a fresher software trainee interview.' },
  { label: 'Weak Topic Drill', prompt: 'How do I reduce silly mistakes under negative marking in quantitative aptitude?' },
  { label: 'Study Plan', prompt: 'Suggest an IST evening study routine from 7 PM to 9:30 PM with spaced repetition.' },
];

export function NovaCoachPage() {
  const { user, state, streakDays, dueRevisions } = usePrepViax();
  const [activeMode, setActiveMode] = useState('qa');
  const [responseMode, setResponseMode] = useState<'fast' | 'deep'>('fast');
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, streaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const totalLessons = CATALOG_COURSES.flatMap((c) => c.modules.flatMap((m) => m.lessons)).length;
  const lessonPct = totalLessons === 0 ? 0 : Math.round((state.completedLessonIds.length / totalLessons) * 100);
  const taskPct =
    state.studyTasks.length === 0
      ? 0
      : Math.round((state.studyTasks.filter((t) => t.done).length / state.studyTasks.length) * 100);
  const masteryPct =
    state.masteryNodes.length === 0
      ? 0
      : Math.round(state.masteryNodes.reduce((s, m) => s + m.score, 0) / state.masteryNodes.length);

  const selectedExamNames = useMemo(
    () =>
      state.profile.selectedExamIds
        .map((id) => CATALOG_EXAMS.find((e) => e.id === id)?.name || id)
        .slice(0, 6),
    [state.profile.selectedExamIds]
  );

  const weakTopicNames = useMemo(
    () =>
      state.masteryNodes
        .filter((n) => n.score < 65)
        .sort((a, b) => a.score - b.score)
        .slice(0, 4)
        .map((n) => `${n.topicName} (${n.score}%)`),
    [state.masteryNodes]
  );

  const readinessSummary = useMemo(() => {
    const parts = [
      `Streak: ${streakDays}d`,
      `Mastery avg: ${state.masteryNodes.length ? `${masteryPct}%` : 'no graded mocks yet'}`,
      `Due reviews: ${dueRevisions.length}`,
      `Tasks done: ${taskPct}%`,
      `Lessons done: ${lessonPct}%`,
    ];
    if (weakTopicNames.length > 0) {
      parts.push(`Weak topics: ${weakTopicNames.join(', ')}`);
    }
    return parts.join('; ');
  }, [streakDays, state.masteryNodes.length, masteryPct, dueRevisions.length, taskPct, lessonPct, weakTopicNames]);

  const handleStop = () => {
    abortRef.current?.abort();
    setStreaming(false);
  };

  const handleReset = () => {
    abortRef.current?.abort();
    setStreaming(false);
    setError('');
    setMessages([WELCOME_MESSAGE]);
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || streaming) return;
    setError('');
    setInput('');
    setQuickMenuOpen(false);

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome' && m.content.trim().length > 0 && m.content !== '_Generation stopped._')
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

    const userMsg: ChatMessage = { id: createUniqueId('u'), role: 'user', content: text };
    const assistantId = createUniqueId('a');
    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: 'assistant', content: '' }]);

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);
    const startedAt = performance.now();

    try {
      await streamNovaChat(
        {
          message: text,
          history: historyPayload,
          mode: responseMode,
          context: {
            qualification: state.profile.qualification || undefined,
            targetRole: state.profile.targetRole || undefined,
            selectedExams: selectedExamNames,
            skills: state.profile.skills.slice(0, 20),
            readinessSummary,
          },
        },
        (delta) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + delta } : m))
          );
        },
        controller.signal
      );
      const elapsedMs = Math.round(performance.now() - startedAt);
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, elapsedMs } : m))
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: m.content || '_Generation stopped._' } : m
          )
        );
      } else {
        setError(err instanceof Error ? err.message : 'Unable to reach PrepViax AI.');
        setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content.length > 0));
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const applyPrompt = (prompt: string, modeId?: string) => {
    if (modeId) setActiveMode(modeId);
    setInput(prompt);
    setQuickMenuOpen(false);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Context Rail */}
      <aside className="space-y-5 lg:col-span-4">
        <section className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <SafeImage
              src={mentorAvatarImg}
              alt="PrepViax AI compass emblem"
              fallbackTitle="P"
              className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
            />
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                PrepViax AI
              </h1>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                Live mentoring · Private session
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
            {TOOL_MODES.map((mode) => {
              const Icon = mode.icon;
              const active = activeMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => applyPrompt(mode.prompt, mode.id)}
                  className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                      : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? 'bg-blue-700 text-white dark:bg-blue-600'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {mode.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{mode.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-white">My Progress</h2>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {streakDays}d IST streak
            </span>
          </div>
          <div className="mt-4 space-y-3">
            {[
              { label: 'Topic Mastery', pct: masteryPct, color: 'bg-blue-600' },
              { label: 'Study Tasks', pct: taskPct, color: 'bg-indigo-500' },
              { label: 'Course Lessons', pct: lessonPct, color: 'bg-emerald-500' },
            ].map((row) => (
              <div key={row.label}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-300">{row.label}</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {row.pct}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className={`h-full rounded-full ${row.color}`} style={{ width: `${row.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <Briefcase className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Target: {state.profile.targetRole || 'Set in Profile'}</span>
          </div>
        </section>
      </aside>

      {/* Right Chat Workspace */}
      <section className="flex h-[calc(100vh-8.5rem)] min-h-[520px] flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white lg:col-span-8 dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              PrepViax AI Session
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Response speed mode"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-medium dark:border-slate-700 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => setResponseMode('fast')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                  responseMode === 'fast'
                    ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-800 dark:text-blue-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Zap className="h-3 w-3" />
                Fast
              </button>
              <button
                type="button"
                onClick={() => setResponseMode('deep')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                  responseMode === 'deep'
                    ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-800 dark:text-blue-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Deep
              </button>
            </div>

            {messages.length > 1 && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3 w-3" />
                New chat
              </button>
            )}

            {!user && (
              <Link
                to="/auth"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap dark:text-blue-400"
              >
                <Lock className="h-3.5 w-3.5" />
                Sign in to send
              </Link>
            )}
          </div>
        </div>

        {error && (
          <div className="px-5 pt-3">
            <ErrorState message={error} />
          </div>
        )}

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <SafeImage
                  src={mentorAvatarImg}
                  alt="PrepViax AI"
                  fallbackTitle="P"
                  className="mt-0.5 h-8 w-8 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
                />
              )}
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'border border-slate-200/80 bg-[#F6F7FB] text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                }`}
              >
                {msg.role === 'assistant' ? (
                  <>
                    <div className="prose prose-sm max-w-none dark:prose-invert">
                      {msg.content ? (
                        <ReactMarkdown
                          urlTransform={(url) => (isSafeExternalUrl(url) ? url : '')}
                        >
                          {msg.content}
                        </ReactMarkdown>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">Thinking…</span>
                      )}
                    </div>
                    {typeof msg.elapsedMs === 'number' && (
                      <div className="mt-1.5 text-right font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                        {(msg.elapsedMs / 1000).toFixed(1)}s
                      </div>
                    )}
                  </>
                ) : (
                  <span className="whitespace-pre-wrap">{msg.content}</span>
                )}
              </div>
            </div>
          ))}
          <div ref={scrollEndRef} />
        </div>

        {/* Composer + Quick Actions Popover */}
        <div className="relative shrink-0 border-t border-slate-100 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-[#0F172A]">
          {quickMenuOpen && (
            <div className="mb-2.5 grid gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-lg sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-900">
              {QUICK_ACTIONS.map((qa) => (
                <button
                  key={qa.label}
                  type="button"
                  onClick={() => applyPrompt(qa.prompt)}
                  className="rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-blue-50 hover:text-blue-800 dark:text-slate-200 dark:hover:bg-blue-950/60 dark:hover:text-blue-200"
                >
                  {qa.label}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={(e) => void handleSend(e)} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <button
              type="button"
              onClick={() => setQuickMenuOpen((v) => !v)}
              aria-expanded={quickMenuOpen}
              className="inline-flex h-11 shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-[#F6F7FB] px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Quick Actions
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            <input
              aria-label="Message PrepViax AI"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={4000}
              placeholder="Ask about SSC CGL overlap, study plans, Python interview questions..."
              className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-[#F6F7FB] px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            {streaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 whitespace-nowrap"
              >
                <Square className="h-4 w-4" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-blue-700 px-5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap dark:bg-blue-600"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            )}
          </form>
        </div>
      </section>
    </div>
  );
}
