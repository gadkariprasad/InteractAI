import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  Award,
  Bell,
  CheckSquare,
  Clock,
  Command,
  FileText,
  Flame,
  Mail,
  Send,
  Smartphone,
  Sparkles,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { AiOrb } from '../components/common/AiOrb';
import { FocusTimerModal } from '../components/common/FocusTimerModal';
import { VoiceMicButton } from '../components/voice/VoiceMicButton';
import { useAuth } from '../contexts/AuthContext';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { apiRequest } from '../services/apiClient';
import type { DashboardOverview } from '../types/interactai';

const SUGGESTED_PROMPTS = [
  'Plan my day tomorrow.',
  'What should I work on first?',
  'Remind me at 6 PM via SMS and email.',
  'Show my credits and vouchers.',
  'Summarize my tasks.',
];

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [now, setNow] = useState(() => new Date());
  const [prompt, setPrompt] = useState('');
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [focusOpen, setFocusOpen] = useState(false);

  const mic = useSpeechRecognition({
    lang: user?.voice_preferences.sttLang ?? 'en-US',
    onFinalTranscript: (text) => {
      setPrompt(text);
    },
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await apiRequest<DashboardOverview>('/dashboard/overview');
        if (active) setOverview(data);
      } finally {
        if (active) setLoadingOverview(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user?.credits_balance]);

  function launchPrompt(text: string) {
    const clean = text.trim();
    if (!clean) return;
    navigate(`/workspace?q=${encodeURIComponent(clean)}`);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    launchPrompt(prompt);
  }

  const firstName = user?.full_name?.split(' ')[0] || 'there';
  const greeting = getGreeting(now.getHours());
  const formattedDate = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const totalTasks = overview?.stats.tasks.total ?? 0;
  const completedTasks = overview?.stats.tasks.completed ?? 0;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Executive Header */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap items-center justify-between gap-4"
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-400">
            Executive Command Center
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            {greeting}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Plan with AI, earn credits on every completed task, and dispatch reminders via In-App, Email & SMS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setFocusOpen(true)}
            className="glass-panel inline-flex items-center gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20"
          >
            <Timer className="h-4 w-4 text-amber-400" />
            <span>Start Focus Sprint</span>
          </button>

          <div className="glass-panel flex items-center gap-3 rounded-2xl px-4 py-2.5">
            <Clock className="h-4 w-4 text-blue-400" />
            <div className="text-right">
              <p className="text-sm font-semibold tabular-nums">{formattedTime}</p>
              <p className="text-[11px] text-slate-400">{formattedDate}</p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Central Conversational Launcher */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="glass-panel relative overflow-hidden rounded-3xl p-6 sm:p-8 border border-blue-500/25 shadow-2xl"
      >
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-blue-600/10 blur-3xl" />
        <div className="pointer-events-none absolute -left-24 -bottom-24 h-64 w-64 rounded-full bg-violet-600/10 blur-3xl" />

        <div className="relative flex flex-col items-center text-center">
          <AiOrb size="md" state={mic.isListening ? 'listening' : 'idle'} />
          <h2 className="mt-4 text-lg font-semibold text-slate-100">
            What would you like InteractAI to build or handle?
          </h2>
          <p className="mt-1 flex items-center gap-2 text-xs text-slate-400">
            <span>Voice & text orchestration • Dynamic UI cards</span>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px]">
              <Command className="h-2.5 w-2.5" />K
            </span>
          </p>
        </div>

        <form onSubmit={handleSubmit} className="relative mt-6 flex items-center gap-2.5">
          <VoiceMicButton
            isListening={mic.isListening}
            isSupported={mic.isSupported}
            onClick={mic.toggleListening}
          />
          <input
            type="text"
            value={mic.isListening && mic.transcript ? mic.transcript : prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. I have to complete my DSA assignment, revise math and prep hackathon slides tomorrow..."
            className="min-w-0 flex-1 rounded-2xl border border-white/15 bg-black/35 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!prompt.trim() && !mic.transcript.trim()}
            className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 hover:brightness-110 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Interact</span>
          </button>
        </form>

        {mic.error && <p className="mt-2 text-xs text-amber-300">{mic.error}</p>}

        {/* Suggested Prompts */}
        <div className="relative mt-5 flex flex-wrap items-center justify-center gap-2">
          {SUGGESTED_PROMPTS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => launchPrompt(item)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-blue-400/40 hover:bg-blue-500/10 hover:text-blue-200"
            >
              <Sparkles className="h-3 w-3 text-blue-400" />
              <span>{item}</span>
            </button>
          ))}
        </div>
      </motion.section>

      {/* Executive KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => navigate('/tasks')}
          className="glass-elevated group rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-blue-500/40"
        >
          <div className="flex items-center justify-between">
            <div className="rounded-xl bg-blue-500/15 p-2 text-blue-400">
              <CheckSquare className="h-5 w-5" />
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-500 transition group-hover:text-blue-300" />
          </div>
          <p className="mt-4 text-2xl font-bold tabular-nums">
            {loadingOverview ? '—' : (overview?.stats.tasks.pending ?? 0) + (overview?.stats.tasks.inProgress ?? 0)}
          </p>
          <p className="text-xs text-slate-400">
            Active Tasks ({completedTasks} completed)
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/rewards')}
          className="glass-elevated group rounded-2xl border border-amber-500/25 p-5 text-left transition hover:-translate-y-0.5 hover:border-amber-400/50"
        >
          <div className="flex items-center justify-between">
            <div className="rounded-xl bg-amber-500/15 p-2 text-amber-400">
              <Award className="h-5 w-5" />
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-orange-300">
              <Flame className="h-3 w-3" />
              {overview?.stats.streakCount ?? user?.streak_count ?? 1}d
            </span>
          </div>
          <p className="mt-4 text-2xl font-bold tabular-nums text-amber-300">
            {loadingOverview ? '—' : overview?.stats.creditsBalance ?? user?.credits_balance ?? 0}
            <span className="ml-1 text-xs font-medium">pts</span>
          </p>
          <p className="text-xs text-slate-400">
            Credits Balance ({overview?.stats.unlockedVouchersCount ?? 0} vouchers)
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/reminders')}
          className="glass-elevated group rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-cyan-500/40"
        >
          <div className="flex items-center justify-between">
            <div className="rounded-xl bg-cyan-500/15 p-2 text-cyan-400">
              <Bell className="h-5 w-5" />
            </div>
            <div className="flex items-center gap-1 text-slate-400">
              <Mail className="h-3.5 w-3.5 text-blue-400" />
              <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
            </div>
          </div>
          <p className="mt-4 text-2xl font-bold tabular-nums">
            {loadingOverview ? '—' : overview?.stats.upcomingRemindersCount ?? 0}
          </p>
          <p className="text-xs text-slate-400">
            Multi-Channel Reminders ({overview?.stats.notificationsSentCount ?? 0} dispatched)
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/notes')}
          className="glass-elevated group rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-violet-500/40"
        >
          <div className="flex items-center justify-between">
            <div className="rounded-xl bg-violet-500/15 p-2 text-violet-400">
              <FileText className="h-5 w-5" />
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-500 transition group-hover:text-violet-300" />
          </div>
          <p className="mt-4 text-2xl font-bold tabular-nums">
            {loadingOverview ? '—' : overview?.stats.notesCount ?? 0}
          </p>
          <p className="text-xs text-slate-400">
            Structured Notes ({overview?.stats.conversationsCount ?? 0} chats)
          </p>
        </button>
      </section>

      {/* Productivity Analytics + Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="glass-panel rounded-2xl p-6 lg:col-span-5 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <TrendingUp className="h-4 w-4 text-blue-400" />
              <span>Productivity Velocity</span>
            </h2>
            <span className="font-mono text-sm font-bold text-blue-400 tabular-nums">
              {completionRate}%
            </span>
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-400 mb-1.5">
              <span>Task Completion Rate</span>
              <span className="tabular-nums">
                {completedTasks} / {totalTasks} done
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500 transition-all duration-500"
                style={{ width: `${completionRate}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3">
              <p className="text-rose-300 font-semibold">Urgent Open</p>
              <p className="mt-1 text-xl font-bold tabular-nums">
                {overview?.stats.priorityBreakdown?.urgent ?? 0}
              </p>
              <p className="text-[10px] text-rose-300/75">+75 pts each</p>
            </div>
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
              <p className="text-amber-300 font-semibold">High Priority Open</p>
              <p className="mt-1 text-xl font-bold tabular-nums">
                {overview?.stats.priorityBreakdown?.high ?? 0}
              </p>
              <p className="text-[10px] text-amber-300/75">+45 pts each</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/rewards')}
            className="flex w-full items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
          >
            <span>Browse Redeemable Vouchers</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </section>

        <section className="glass-panel rounded-2xl p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="text-base font-semibold">Recent Activity</h2>
            <button
              type="button"
              onClick={() => navigate('/workspace')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Open AI Workspace →
            </button>
          </div>

          {loadingOverview ? (
            <p className="py-6 text-sm text-slate-400">Loading workspace activity...</p>
          ) : !overview || overview.activity.length === 0 ? (
            <p className="py-6 text-sm text-slate-400">
              No activity yet. Try prompting InteractAI above to create tasks, notes, or reminders.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-white/5">
              {overview.activity.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-200">{item.title}</p>
                    <p className="text-xs text-slate-400">{item.subtitle}</p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-500 tabular-nums">
                    {new Date(item.timestamp).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <FocusTimerModal open={focusOpen} onClose={() => setFocusOpen(false)} />
    </div>
  );
}
