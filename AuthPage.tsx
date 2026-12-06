import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, KeyRound, Lock, Mail, Sparkles, User } from 'lucide-react';
import { AiOrb } from '../components/common/AiOrb';
import { ModeBadge } from '../components/common/ModeBadge';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

type AuthMode = 'login' | 'signup' | 'reset';

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const initialMode = (searchParams.get('mode') as AuthMode) || 'login';
  const [mode, setMode] = useState<AuthMode>(
    ['login', 'signup', 'reset'].includes(initialMode) ? initialMode : 'login',
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const { systemStatus, login, signup, requestPasswordReset, demoQuickLogin } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        pushToast({ title: 'Welcome back to InteractAI', variant: 'success' });
        navigate('/dashboard');
      } else if (mode === 'signup') {
        const res = await signup(email, password, fullName);
        if (res.needsVerification) {
          setNotice('Account created! Please verify your email address before signing in.');
          setMode('login');
        } else {
          pushToast({ title: 'Account created successfully', variant: 'success' });
          navigate('/dashboard');
        }
      } else {
        const msg = await requestPasswordReset(
          email,
          systemStatus?.supabaseConfigured ? undefined : newPassword,
        );
        setNotice(msg);
      }
    } catch (err) {
      pushToast({
        title: 'Authentication Error',
        description: err instanceof Error ? err.message : 'Unable to complete request.',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoClick() {
    setSubmitting(true);
    try {
      await demoQuickLogin();
      pushToast({
        title: 'Demo Session Active',
        description: 'Signed in as Alex Morgan (demo@interactai.local).',
        variant: 'info',
      });
      navigate('/dashboard');
    } catch (err) {
      pushToast({
        title: 'Demo login unavailable',
        description: err instanceof Error ? err.message : 'Ensure backend API is running.',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#050814] text-slate-100 cosmic-grid flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to InteractAI</span>
        </button>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel rounded-3xl p-7 shadow-2xl border border-white/15"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <AiOrb size="sm" />
              <div>
                <h1 className="text-lg font-bold">InteractAI</h1>
                <p className="text-xs text-slate-400">
                  {mode === 'login'
                    ? 'Sign in to your intelligent workspace'
                    : mode === 'signup'
                      ? 'Create your InteractAI account'
                      : 'Recover your account access'}
                </p>
              </div>
            </div>
            <ModeBadge systemStatus={systemStatus} />
          </div>

          {/* Mode Tabs */}
          <div className="mt-6 grid grid-cols-3 rounded-xl bg-black/35 p-1 text-xs font-medium">
            {(['login', 'signup', 'reset'] as AuthMode[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMode(tab);
                  setNotice(null);
                }}
                className={`rounded-lg py-2 capitalize transition ${
                  mode === tab ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab === 'reset' ? 'Recovery' : tab === 'signup' ? 'Sign Up' : 'Login'}
              </button>
            ))}
          </div>

          {notice && (
            <div className="mt-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full rounded-xl border border-white/10 bg-black/30 py-2 pl-9 pr-3 text-sm text-slate-100 focus:border-blue-500/60 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-white/10 bg-black/30 py-2 pl-9 pr-3 text-sm text-slate-100 focus:border-blue-500/60 focus:outline-none"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-white/10 bg-black/30 py-2 pl-9 pr-3 text-sm text-slate-100 focus:border-blue-500/60 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {mode === 'reset' && !systemStatus?.supabaseConfigured && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  New Password (Demo Local Reset)
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full rounded-xl border border-white/10 bg-black/30 py-2 pl-9 pr-3 text-sm text-slate-100 focus:border-blue-500/60 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 hover:brightness-110 disabled:opacity-60"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : mode === 'signup'
                    ? 'Create Account'
                    : 'Reset Password'}
            </button>
          </form>

          {!systemStatus?.supabaseConfigured && (
            <div className="mt-6 border-t border-white/10 pt-5">
              <div className="rounded-2xl border border-blue-500/25 bg-blue-500/10 p-3.5">
                <p className="text-xs font-semibold text-blue-300">Demo Mode Active</p>
                <p className="mt-1 text-[11px] text-slate-300">
                  Supabase credentials are not configured in `.env`. Launch the instant demo account (`demo@interactai.local`) with persistent local storage.
                </p>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDemoClick}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-blue-400/40 bg-blue-600/25 py-2 text-xs font-semibold text-blue-100 hover:bg-blue-600/40"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>One-Click Demo Workspace</span>
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
