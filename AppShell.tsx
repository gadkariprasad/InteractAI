import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  Bell,
  BellRing,
  CheckSquare,
  Command,
  FileText,
  Flame,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  Settings,
  Sparkles,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { AiOrb } from '../common/AiOrb';
import { CommandPalette } from '../common/CommandPalette';
import { FocusTimerModal } from '../common/FocusTimerModal';
import { ModeBadge } from '../common/ModeBadge';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/workspace', label: 'AI Workspace', icon: Sparkles },
  { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
  { to: '/rewards', label: 'Rewards & Vouchers', icon: Award },
  { to: '/reminders', label: 'Reminders', icon: Bell },
  { to: '/notes', label: 'My Notes', icon: FileText },
  { to: '/history', label: 'History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, systemStatus, dueReminders, dismissDueReminder, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const initials =
    user?.full_name
      ?.split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase())
      .join('') || 'U';

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  function handleNewConversation() {
    setMobileOpen(false);
    navigate('/workspace?new=1');
  }

  const credits = user?.credits_balance ?? 0;
  const streak = user?.streak_count ?? 1;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-4">
        {/* Brand */}
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <AiOrb size="sm" />
            <div>
              <span className="block text-base font-bold tracking-tight text-slate-100">
                InteractAI
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-widest text-blue-400">
                Intelligence OS
              </span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Credits & Streak Pill */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            navigate('/rewards');
          }}
          className="flex w-full items-center justify-between rounded-xl border border-amber-500/30 bg-gradient-to-r from-amber-500/15 to-orange-500/10 px-3 py-2 text-left transition hover:border-amber-400/50"
        >
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-amber-400" />
            <div>
              <p className="text-xs font-bold tabular-nums text-amber-200">{credits} Credits</p>
              <p className="text-[10px] text-amber-300/75">Unlock vouchers →</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-bold text-orange-300">
            <Flame className="h-3 w-3" />
            {streak}d
          </span>
        </button>

        {/* New Conversation CTA */}
        <button
          type="button"
          onClick={handleNewConversation}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:brightness-110"
        >
          <MessageSquarePlus className="h-4 w-4" />
          <span>New conversation</span>
        </button>

        {/* Navigation Links */}
        <nav className="space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600/20 to-violet-600/15 text-blue-300 border border-blue-500/30'
                      : 'text-slate-400 hover:bg-white/5 hover:text-slate-100 border border-transparent'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.to === '/reminders' && dueReminders.length > 0 && (
                  <span className="rounded-full bg-violet-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {dueReminders.length}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom Tools & Profile */}
      <div className="space-y-3 border-t border-white/10 pt-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10"
            title="Command Palette (Ctrl+K)"
          >
            <Command className="h-3.5 w-3.5 text-blue-400" />
            <span>Ctrl+K</span>
          </button>
          <button
            type="button"
            onClick={() => setFocusOpen(true)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10"
            title="Start Focus Sprint"
          >
            <Timer className="h-3.5 w-3.5 text-amber-400" />
            <span>Focus</span>
          </button>
        </div>

        <div className="px-1">
          <ModeBadge systemStatus={systemStatus} />
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 p-2.5 border border-white/10">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              navigate('/settings');
            }}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-xs font-bold text-white">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-100">{user?.full_name}</p>
              <p className="truncate text-xs text-slate-400">{user?.email}</p>
            </div>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-[var(--bg-surface)]/85 backdrop-blur-xl lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex bg-black/70 backdrop-blur-sm lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="w-72 border-r border-white/10 bg-[var(--bg-surface)]"
              onClick={(e) => e.stopPropagation()}
            >
              {sidebarContent}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="flex items-center justify-between border-b border-white/10 bg-[var(--bg-surface)]/80 px-4 py-3 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-bold tracking-tight">InteractAI</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/rewards')}
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300 tabular-nums"
            >
              <Zap className="h-3 w-3" />
              {credits}
            </button>
            <ModeBadge systemStatus={systemStatus} />
          </div>
        </header>

        {/* Active Multi-Channel Reminder Banner */}
        {dueReminders.length > 0 && (
          <div className="border-b border-violet-500/30 bg-violet-950/40 px-4 py-2.5">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm text-violet-200">
                <BellRing className="h-4 w-4 text-violet-400 animate-pulse" />
                <span className="font-medium">Reminder Due:</span>
                <span>{dueReminders[0]?.title}</span>
                {(dueReminders[0]?.channels?.length ?? 0) > 0 && (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wider text-violet-200">
                    {dueReminders[0]?.channels?.join(' + ')}
                  </span>
                )}
                {dueReminders.length > 1 && (
                  <span className="text-xs text-violet-400">(+{dueReminders.length - 1} more)</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => dueReminders[0] && void dismissDueReminder(dueReminders[0].id)}
                className="rounded-lg bg-violet-600/80 px-3 py-1 text-xs font-semibold text-white hover:bg-violet-500"
              >
                Mark Done (+10 pts)
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 overflow-x-hidden">{children}</main>
      </div>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onOpenFocusTimer={() => setFocusOpen(true)}
      />
      <FocusTimerModal open={focusOpen} onClose={() => setFocusOpen(false)} />
    </div>
  );
}
