import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BellRing,
  Cpu,
  Layers,
  Mic,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import { AiOrb } from '../components/common/AiOrb';
import { ModeBadge } from '../components/common/ModeBadge';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

const FEATURES = [
  {
    icon: Sparkles,
    title: 'Genuine Intent Understanding',
    description:
      'Go beyond keyword bots. InteractAI parses multi-step instructions, resolves dates in your timezone, and tracks follow-up references.',
  },
  {
    icon: Layers,
    title: 'Dynamic UI Generation',
    description:
      'Every response synthesizes interactive React surfaces — daily planners, editable tables, note drafts, and reward cards.',
  },
  {
    icon: Award,
    title: 'Credit Points & Vouchers',
    description:
      'Earn credits automatically when completing tasks and focus sprints, then redeem them for real café, cloud, and tech vouchers.',
  },
  {
    icon: BellRing,
    title: 'SMS & Email Reminders',
    description:
      'Schedule time-sensitive reminders delivered simultaneously via In-App Alerts, Email, and SMS with a live delivery audit log.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified Action Engine',
    description:
      'Zero arbitrary AI code execution. Every mutation validates against a strict server allowlist and asks confirmation when needed.',
  },
  {
    icon: Mic,
    title: 'Voice-First Intelligence',
    description:
      'Speak naturally via Web Speech API with hands-free mode, spoken replies, barge-in interruption, and instant text fallback.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Speak or Type Naturally',
    text: 'Tell InteractAI what you need — from "Plan my day tomorrow" to "Make its priority high".',
  },
  {
    step: '02',
    title: 'AI Synthesizes Structure',
    text: 'The orchestration layer resolves context and outputs a strictly validated JSON UI & action proposal.',
  },
  {
    step: '03',
    title: 'Review, Adjust & Execute',
    text: 'Edit priorities or times right inside the rendered component, confirm, and persist to the database.',
  },
];

const TECH_STACK = [
  { name: 'React 19 + TypeScript', role: 'Modular Dynamic UI Registry' },
  { name: 'Google Gemini API', role: 'Structured Intent & Schema Orchestration' },
  { name: 'Supabase + RLS', role: 'PostgreSQL Auth & Row-Level Isolation' },
  { name: 'Web Speech API', role: 'Real-Time Voice Input & Synthesis' },
];

export function LandingPage() {
  const { user, systemStatus, demoQuickLogin } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [startingDemo, setStartingDemo] = useState(false);

  function handleGetStarted() {
    if (user) {
      navigate('/dashboard');
      return;
    }
    navigate('/auth?mode=signup');
  }

  async function handleTryDemo() {
    if (user) {
      navigate('/workspace');
      return;
    }
    if (systemStatus?.supabaseConfigured) {
      pushToast({
        title: 'Live Supabase Auth Active',
        description: 'Sign in or register an account to enter your workspace.',
        variant: 'info',
      });
      navigate('/auth');
      return;
    }

    setStartingDemo(true);
    try {
      await demoQuickLogin();
      pushToast({
        title: 'Entered Demo Workspace',
        description: 'Running in Demo Mode with persistent local storage.',
        variant: 'info',
      });
      navigate('/workspace');
    } catch (err) {
      pushToast({
        title: 'Could not start demo session',
        description: err instanceof Error ? err.message : 'Check backend API connection.',
        variant: 'error',
      });
    } finally {
      setStartingDemo(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#050814] text-slate-100 cosmic-grid overflow-x-hidden">
      {/* Header */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-3">
          <AiOrb size="sm" />
          <span className="text-lg font-bold tracking-tight">InteractAI</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:block">
            <ModeBadge systemStatus={systemStatus} />
          </div>
          {user ? (
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
            >
              Open Dashboard
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate('/auth')}
                className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/5"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={handleGetStarted}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 hover:brightness-110"
              >
                Get Started
              </button>
            </>
          )}
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-6 pb-20 pt-10 md:pt-16">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-7"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1 text-xs font-medium text-blue-300">
              <Zap className="h-3.5 w-3.5" />
              Stop navigating interfaces. Start interacting with intelligence.
            </span>

            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-6xl leading-[1.08]">
              The Interface of{' '}
              <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-violet-400 bg-clip-text text-transparent">
                Tomorrow.
              </span>
            </h1>

            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-300">
              One intelligent interface. Infinite possibilities. Just tell InteractAI what you need.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleGetStarted}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-xl shadow-blue-600/25 transition hover:brightness-110"
              >
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={startingDemo}
                onClick={handleTryDemo}
                className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-semibold text-slate-100 backdrop-blur-md transition hover:border-blue-400/40 hover:bg-white/10 disabled:opacity-60"
              >
                <Terminal className="h-4 w-4 text-blue-400" />
                <span>{startingDemo ? 'Launching Demo...' : 'Try Demo'}</span>
              </button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="flex flex-col items-center justify-center lg:col-span-5"
          >
            <div className="glass-panel relative flex flex-col items-center rounded-3xl p-8 text-center shadow-2xl border border-blue-500/20">
              <AiOrb size="lg" state="idle" />
              <div className="mt-6 w-full rounded-2xl border border-white/10 bg-black/40 p-4 text-left">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-400">
                  Live Natural Language → Dynamic UI
                </p>
                <p className="mt-1.5 text-xs text-slate-300">
                  “I have to complete my DSA assignment, revise mathematics and prepare for my hackathon presentation tomorrow.”
                </p>
                <div className="mt-3 flex items-center gap-2 text-[11px] text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span>Generates interactive planner + verifies & saves to DB</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <div className="mb-10">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">Engineered Beyond Chatbots</h2>
          <p className="mt-2 text-sm text-slate-400">
            Natural language intelligence paired with strict component & action guardrails.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="glass-panel rounded-2xl p-5 transition hover:border-blue-500/35"
              >
                <div className="inline-flex rounded-xl bg-blue-500/15 p-2.5 text-blue-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-100">{f.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">{f.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <h2 className="text-2xl font-bold text-white sm:text-3xl">How InteractAI Works</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.step} className="glass-elevated rounded-2xl p-6">
              <span className="font-mono text-xs font-bold text-violet-400">STEP {s.step}</span>
              <h3 className="mt-2 text-lg font-semibold text-slate-100">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Technology Section */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <div className="glass-panel rounded-3xl p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
                <Cpu className="h-4 w-4" />
                <span>Core Architecture</span>
              </div>
              <h2 className="mt-1 text-2xl font-bold text-white">Production Technology Stack</h2>
            </div>
            <ModeBadge systemStatus={systemStatus} />
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TECH_STACK.map((tech) => (
              <div key={tech.name} className="rounded-xl border border-white/10 bg-black/30 p-4">
                <p className="text-sm font-semibold text-slate-100">{tech.name}</p>
                <p className="mt-1 text-xs text-slate-400">{tech.role}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-200">InteractAI</span>
            <span>— Stop navigating interfaces. Start interacting with intelligence.</span>
          </div>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => navigate('/auth')} className="hover:text-slate-200">
              Sign In
            </button>
            <button type="button" onClick={handleTryDemo} className="hover:text-slate-200">
              Try Demo
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
