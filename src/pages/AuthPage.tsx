import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  signInWithGoogle,
  signInEmail,
  signUpEmail,
  requestPasswordReset,
  resendVerification,
  mapAuthErrorMessage,
  isFirebaseConfigured,
} from '../data/firebaseClient';
import { usePrepViax } from '../store/PrepViaxContext';
import { ErrorState } from '../components/StateViews';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';

export function AuthPage() {
  const navigate = useNavigate();
  const { user, authReady, theme, setTheme, logout } = usePrepViax();
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const signingInRef = useRef(false);
  const autoLoggedOutRef = useRef(false);

  // Automatically log out whenever a signed-in user exits the workspace back to /auth
  useEffect(() => {
    if (!authReady || !user || signingInRef.current || autoLoggedOutRef.current) return;
    autoLoggedOutRef.current = true;
    void logout()
      .then(() => {
        setNotice('You have been signed out automatically.');
      })
      .catch(() => {
        setError('Could not complete automatic sign-out. Please click Sign out.');
      });
  }, [authReady, user, logout]);

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const switchMode = (nextMode: 'login' | 'signup' | 'reset') => {
    setMode(nextMode);
    setError('');
    setNotice('');
    setConfirmPassword('');
  };

  const handleGoogle = async () => {
    setError('');
    setNotice('');
    if (!isFirebaseConfigured) {
      setError('Authentication is not configured for this environment yet.');
      return;
    }
    setBusy(true);
    signingInRef.current = true;
    try {
      await signInWithGoogle();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      signingInRef.current = false;
      setError(mapAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const trimmedEmail = email.trim();

    if (!isFirebaseConfigured) {
      setError('Authentication is not configured for this environment yet.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode !== 'reset' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    if (mode !== 'reset') signingInRef.current = true;
    try {
      if (mode === 'reset') {
        await requestPasswordReset(trimmedEmail);
        setNotice('Password reset link sent if an account exists for that email.');
      } else if (mode === 'signup') {
        const { verificationSent } = await signUpEmail(trimmedEmail, password);
        setPassword('');
        setConfirmPassword('');
        setNotice(
          verificationSent
            ? 'Account created! We sent a verification link to your email. Verify it to enable cloud sync, then continue to Profile Setup.'
            : 'Account created! We could not send the verification email automatically — use "Resend verification email" below.'
        );
      } else {
        await signInEmail(trimmedEmail, password);
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      signingInRef.current = false;
      setError(mapAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await logout();
      setNotice('You have been signed out.');
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await resendVerification();
      setNotice('Verification email sent. Check your inbox and spam folder.');
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7FB] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Minimal standalone header — no sidebar or Dashboard link */}
      <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-[#0F172A]/95">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white"
          >
            PrepViax
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Home
            </Link>
            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-800 dark:bg-[#0F172A]">
          {user ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0">
                  <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    You are signed in
                  </h1>
                  <p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-400">
                    {user.email || user.displayName || 'Authenticated account'}
                  </p>
                </div>
              </div>

              {error && <ErrorState message={error} />}
              {notice && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
                  {notice}
                </div>
              )}

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                <div className="font-medium">
                  Email status:{' '}
                  <span
                    className={
                      user.emailVerified
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }
                  >
                    {user.emailVerified ? 'Verified (cloud sync active)' : 'Not verified yet'}
                  </span>
                </div>
                {!user.emailVerified && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResend()}
                    className="mt-2 font-medium text-blue-700 underline disabled:opacity-60 dark:text-blue-400"
                  >
                    Resend verification email
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-2.5">
                <Link
                  to="/profile"
                  className="flex w-full items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  Continue to Profile
                </Link>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSignOut()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {mode === 'login' ? 'Sign in to PrepViax' : mode === 'signup' ? 'Create account' : 'Reset password'}
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  Access server-graded mock reviews, PrepViax AI mentoring, and cloud sync.
                </p>
              </div>

              {error && (
                <div className="mb-4">
                  <ErrorState message={error} />
                </div>
              )}
              {notice && (
                <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
                  {notice}
                </div>
              )}

              {mode !== 'reset' && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleGoogle()}
                    disabled={busy}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    <ShieldCheck className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                    Continue with Google
                  </button>

                  <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                    <span>or with email</span>
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  </div>
                </>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@email.com"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                {mode !== 'reset' && (
                  <div>
                    <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Password
                    </label>
                    <div className="relative mt-1">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-10 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'signup' && (
                  <div>
                    <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Confirm password
                    </label>
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  {busy
                    ? 'Please wait...'
                    : mode === 'login'
                    ? 'Sign In'
                    : mode === 'signup'
                    ? 'Create Account'
                    : 'Send Reset Link'}
                </button>
              </form>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                {mode === 'login' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="hover:text-blue-700 hover:underline dark:hover:text-blue-400"
                    >
                      Need an account? Sign up
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="hover:text-blue-700 hover:underline dark:hover:text-blue-400"
                    >
                      Forgot password?
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="hover:text-blue-700 hover:underline dark:hover:text-blue-400"
                  >
                    Back to sign in
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
