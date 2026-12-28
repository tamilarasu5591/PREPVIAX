import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Landmark,
  Briefcase,
  BookOpen,
  GitCompare,
  Timer,
  ClipboardCheck,
  GraduationCap,
  PlaySquare,
  Sparkles,
  FileSearch,
  FileText,
  Search,
  Target,
  ShieldCheck,
  CalendarDays,
  BookMarked,
  Mic,
  Code2,
  Terminal,
  BarChart3,
  Send,
  Bookmark,
  Bell,
  User,
  Settings,
  Sun,
  Moon,
  Menu,
  X,
  LogOut,
  LogIn,
} from 'lucide-react';
import { usePrepViax } from '../store/PrepViaxContext';
import { OfflineBanner } from './StateViews';
import { CATALOG_COURSES, CATALOG_EXAMS, CATALOG_JOBS, CATALOG_TESTS } from '../data/catalog';

interface NavGroup {
  label: string;
  items: Array<{ to: string; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/study-planner', label: 'Study Planner', icon: CalendarDays },
      { to: '/analytics', label: 'Progress Analytics', icon: BarChart3 },
      { to: '/passport', label: 'Career Passport', icon: ShieldCheck },
    ],
  },
  {
    label: 'Exams & Syllabus',
    items: [
      { to: '/govt-exams', label: 'Govt Exams', icon: Landmark },
      { to: '/private-placement', label: 'Private Placement', icon: Briefcase },
      { to: '/syllabus', label: 'Exam Syllabus', icon: BookOpen },
      { to: '/syllabus-compare', label: 'Overlap Planner', icon: GitCompare },
    ],
  },
  {
    label: 'Practice & Retain',
    items: [
      { to: '/mock-tests', label: 'Mock Simulator', icon: Timer },
      { to: '/assessments', label: 'Assessments', icon: ClipboardCheck },
      { to: '/coding', label: 'Coding Practice', icon: Code2 },
      { to: '/compiler', label: 'Code Compiler', icon: Terminal },
      { to: '/mistakes', label: 'Mistake Notebook', icon: BookMarked },
    ],
  },
  {
    label: 'Learning & AI',
    items: [
      { to: '/courses', label: 'Courses', icon: GraduationCap },
      { to: '/youtube-learning', label: 'YouTube LMS', icon: PlaySquare },
      { to: '/nova', label: 'PrepViax AI', icon: Sparkles },
      { to: '/mock-interview', label: 'Mock Interview', icon: Mic },
    ],
  },
  {
    label: 'Career & Jobs',
    items: [
      { to: '/ats-checker', label: 'ATS Checker', icon: FileSearch },
      { to: '/resume-builder', label: 'Resume Builder', icon: FileText },
      { to: '/jobs', label: 'Job Explorer', icon: Search },
      { to: '/skill-gap', label: 'Skill Gap Analyzer', icon: Target },
      { to: '/applications', label: 'Applications', icon: Send },
      { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/profile', label: 'User Profile', icon: User },
      { to: '/admin', label: 'Admin CMS', icon: Settings },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const { user, isPreviewMode, isOnline, theme, setTheme, state, logout, recoveredFromCorruption, dismissCorruptionNotice } =
    usePrepViax();
  const location = useLocation();
  const unreadCount = state.notifications.filter((n) => !n.read).length;

  const currentLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.to === location.pathname)?.label || 'PrepViax';

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pages = NAV_GROUPS.flatMap((g) => g.items).map((item) => ({
      id: `page-${item.to}`,
      label: item.label,
      category: 'Screen',
      to: item.to,
    }));
    const exams = CATALOG_EXAMS.map((e) => ({
      id: `exam-${e.id}`,
      label: e.name,
      category: `${e.category} Exam`,
      to: '/govt-exams',
    }));
    const tests = CATALOG_TESTS.map((t) => ({
      id: `test-${t.id}`,
      label: t.title,
      category: 'Mock Test',
      to: '/mock-tests',
    }));
    const courses = CATALOG_COURSES.map((c) => ({
      id: `course-${c.id}`,
      label: c.title,
      category: 'Course',
      to: '/courses',
    }));
    const jobs = CATALOG_JOBS.map((j) => ({
      id: `job-${j.id}`,
      label: `${j.title} — ${j.company}`,
      category: 'Career Portal',
      to: '/jobs',
    }));

    const pool = [...pages, ...tests, ...exams, ...courses, ...jobs];
    if (!q) return pages.slice(0, 6);
    return pool.filter((r) => r.label.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)).slice(0, 8);
  }, [searchQuery]);

  const jumpTo = (to: string) => {
    setSearchOpen(false);
    setSearchQuery('');
    navigate(to);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
        <Link
          to="/dashboard"
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-white"
        >
          PrepViax
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <nav className="h-full space-y-4 overflow-y-auto px-3 py-3.5 pb-6" aria-label="Primary navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="px-2.5 pb-1 text-[11px] font-medium tracking-wide text-slate-400 dark:text-slate-500">
                {group.label}
              </div>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        onClick={() => setDrawerOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
                            isActive
                              ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                        {item.to === '/notifications' && unreadCount > 0 && (
                          <span className="ml-auto font-mono text-[11px] tabular-nums text-blue-700 dark:text-blue-300">
                            {unreadCount}
                          </span>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-white to-transparent dark:from-[#0F172A]"
        />
      </div>

      <div className="shrink-0 border-t border-slate-200 p-3 dark:border-slate-800">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5">
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                {state.profile.fullName || user.displayName || 'Learner'}
              </div>
              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {user.emailVerified ? 'Verified account' : 'Verify email to sync'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                void logout().finally(() => {
                  setDrawerOpen(false);
                  navigate('/auth', { replace: true });
                });
              }}
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <Link
            to="/auth"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign in for AI & Cloud
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F7FB] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 border-r border-slate-200/80 bg-white lg:block dark:border-slate-800 dark:bg-[#0F172A]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 max-w-[80vw] border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A]">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <OfflineBanner isOnline={isOnline} />

        {recoveredFromCorruption && (
          <div className="flex items-center justify-between gap-4 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
            <span>Local cache corruption was detected and quarantined safely. Recovered to a clean workspace state.</span>
            <button type="button" onClick={dismissCorruptionNotice} className="font-semibold underline whitespace-nowrap">
              Dismiss
            </button>
          </div>
        )}

        <header className="no-print sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6 dark:border-slate-800 dark:bg-[#0F172A]/95">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="truncate font-semibold text-slate-900 dark:text-slate-100">{currentLabel}</span>
              {isPreviewMode && (
                <>
                  <span aria-hidden="true" className="hidden text-slate-300 md:inline dark:text-slate-700">·</span>
                  <span className="hidden text-xs text-slate-500 md:inline whitespace-nowrap dark:text-slate-400">
                    Guest mode
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Working Global Search / Quick Jump */}
          <div ref={searchWrapRef} className="relative hidden w-full max-w-sm md:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Search screens, mock tests, exams, courses, or jobs"
              placeholder="Search exams, tests, courses, jobs..."
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchResults.length > 0) {
                  e.preventDefault();
                  jumpTo(searchResults[0].to);
                } else if (e.key === 'Escape') {
                  setSearchOpen(false);
                }
              }}
              className="h-9 w-full rounded-lg border border-slate-200 bg-[#F6F7FB] pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-500"
            />
            {searchOpen && (
              <div className="absolute inset-x-0 top-11 z-40 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-[#0F172A]">
                {searchResults.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                    No matching screens or catalog items for &ldquo;{searchQuery}&rdquo;.
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {searchResults.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => jumpTo(item.to)}
                          className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70"
                        >
                          <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                            {item.label}
                          </span>
                          <span className="shrink-0 text-[11px] text-slate-400 dark:text-slate-500">
                            {item.category}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              to="/notifications"
              aria-label="Notifications"
              className="relative rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-blue-600" />
              )}
            </Link>
            <Link
              to="/nova"
              className="rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Ask PrepViax AI
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:py-7">
          {children}
        </main>
      </div>
    </div>
  );
}
