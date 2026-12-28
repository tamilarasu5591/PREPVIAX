import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ShieldCheck, GitCompare, FileSearch, PlaySquare } from 'lucide-react';
import { SafeImage } from '../components/StateViews';
import { usePrepViax } from '../store/PrepViaxContext';
import heroWorkspaceImg from '../assets/images/hero_study_workspace_1798441445425.jpg';

export function WelcomePage() {
  const { user, authReady, logout } = usePrepViax();
  const autoLoggedOutRef = useRef(false);

  // Automatically log out when exiting the dashboard back to the first entry page
  useEffect(() => {
    if (!authReady || !user || autoLoggedOutRef.current) return;
    autoLoggedOutRef.current = true;
    void logout().catch(() => {
      // ignore transient sign-out failure
    });
  }, [authReady, user, logout]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Clean 3-zone Top Bar Contract */}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-[#0F172A]/90">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-6">
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
          >
            PrepViax
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex dark:text-slate-400">
            <Link to="/govt-exams" className="hover:text-slate-900 whitespace-nowrap shrink-0 dark:hover:text-white">
              Govt Exams
            </Link>
            <Link to="/syllabus-compare" className="hover:text-slate-900 whitespace-nowrap shrink-0 dark:hover:text-white">
              Overlap Planner
            </Link>
            <Link to="/ats-checker" className="hover:text-slate-900 whitespace-nowrap shrink-0 dark:hover:text-white">
              ATS Checker
            </Link>
            <Link to="/courses" className="hover:text-slate-900 whitespace-nowrap shrink-0 dark:hover:text-white">
              Learning
            </Link>
          </nav>

          <div className="shrink-0">
            <Link
              to={user ? '/dashboard' : '/auth'}
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {user ? 'Continue to PrepViax' : 'Sign In'}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section className="mx-auto max-w-[1200px] px-6 py-12 lg:py-16">
        <div className="grid items-stretch gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-medium tracking-wide text-blue-700 dark:text-blue-400">
              India · Government Exams &amp; Private Placements
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold leading-[1.12] tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              Learn Smarter. Prepare Better. Build Your Career.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-400">
              One focused preparation workspace combining adaptive mastery tracking, multi-exam syllabus overlap planning, server-graded mock pressure simulation, and zero-fabrication resume tools.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={user ? '/dashboard' : '/auth'}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {user ? 'Continue to PrepViax' : 'Sign In to PrepViax'}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                IST Study Streaks
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Answer-Key Isolation
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                SHA-256 Career Passport
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <SafeImage
                src={heroWorkspaceImg}
                alt="Sunlit Indian university study desk with notebook and laptop"
                fallbackTitle="PrepViax Study Workspace"
                className="h-72 w-full object-cover lg:h-full lg:min-h-[380px]"
              />
            </div>
          </div>
        </div>

        {/* Full-width Capabilities Row */}
        <div className="mt-14 grid gap-6 border-t border-slate-200 pt-10 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
          {[
            {
              icon: GitCompare,
              title: 'Syllabus Overlap Planner',
              desc: 'Compare SSC CGL, TNPSC Group IV, IBPS PO & more using reviewed overlapGroupId mappings.',
              to: '/syllabus-compare',
            },
            {
              icon: FileSearch,
              title: 'ATS-to-Interview Loop',
              desc: 'Find real JD gaps, follow a gap-closing plan, and practice probing mock interview questions.',
              to: '/ats-checker',
            },
            {
              icon: PlaySquare,
              title: 'Watch · Practice · Retain',
              desc: 'Curated YouTube lessons paired with structured notes, quizzes, and spaced-repetition tracking.',
              to: '/youtube-learning',
            },
            {
              icon: ShieldCheck,
              title: 'Verifiable Passport Ledger',
              desc: 'Client-verifiable SHA-256 hash-chained log of mock scores, milestones, and resume versions.',
              to: '/passport',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <Link
                key={feat.title}
                to={feat.to}
                className="group rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-blue-300 dark:border-slate-800 dark:bg-[#0F172A] dark:hover:border-blue-700"
              >
                <Icon className="h-5 w-5 text-blue-700 dark:text-blue-400" />
                <h2 className="mt-3 text-sm font-semibold text-slate-900 group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-400">
                  {feat.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{feat.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-6 dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-2 px-6 text-xs text-slate-500 sm:flex-row sm:items-center dark:text-slate-400">
          <span>PrepViax · Direct links to official exam and career portals are provided for verification.</span>
          <span className="tabular-nums">Asia/Kolkata (IST)</span>
        </div>
      </footer>
    </div>
  );
}
