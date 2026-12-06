import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  Bell,
  CheckSquare,
  CornerDownLeft,
  FileText,
  History,
  LayoutDashboard,
  Search,
  Settings,
  Sparkles,
  Timer,
} from 'lucide-react';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenFocusTimer: () => void;
}

const COMMANDS = [
  { id: 'dashboard', label: 'Go to Dashboard', hint: 'Overview & analytics', path: '/dashboard', icon: LayoutDashboard },
  { id: 'workspace', label: 'Open AI Workspace', hint: 'Voice & dynamic UI', path: '/workspace', icon: Sparkles },
  { id: 'tasks', label: 'Manage Tasks', hint: 'Earn credits per task', path: '/tasks', icon: CheckSquare },
  { id: 'rewards', label: 'Credits & Voucher Store', hint: 'Unlock rewards', path: '/rewards', icon: Award },
  { id: 'reminders', label: 'Multi-Channel Reminders', hint: 'In-App, Email & SMS', path: '/reminders', icon: Bell },
  { id: 'notes', label: 'My Notes', hint: 'Structured knowledge', path: '/notes', icon: FileText },
  { id: 'history', label: 'Conversation History', hint: 'Past sessions', path: '/history', icon: History },
  { id: 'settings', label: 'Settings & Channels', hint: 'Phone, email & voice', path: '/settings', icon: Settings },
];

export function CommandPalette({ open, onClose, onOpenFocusTimer }: CommandPaletteProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const q = query.trim().toLowerCase();
  const filtered = COMMANDS.filter(
    (c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q),
  );

  function runCommand(path: string) {
    onClose();
    navigate(path);
  }

  function runAsAiPrompt() {
    if (!query.trim()) return;
    const text = query.trim();
    onClose();
    navigate(`/workspace?q=${encodeURIComponent(text)}`);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-20 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel w-full max-w-xl overflow-hidden rounded-2xl border border-blue-500/30 shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
              <Search className="h-4 w-4 text-blue-400 shrink-0" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') onClose();
                  if (e.key === 'Enter' && query.trim() && filtered.length === 0) {
                    runAsAiPrompt();
                  } else if (e.key === 'Enter' && filtered[0] && !q.includes(' ')) {
                    runCommand(filtered[0].path);
                  } else if (e.key === 'Enter' && query.trim()) {
                    runAsAiPrompt();
                  }
                }}
                placeholder="Jump to a page or type any AI command (e.g. 'Remind me at 6 PM via SMS')..."
                className="min-w-0 flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <kbd className="rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
                ESC
              </kbd>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {query.trim() && (
                <button
                  type="button"
                  onClick={runAsAiPrompt}
                  className="flex w-full items-center justify-between rounded-xl border border-blue-500/30 bg-blue-500/15 px-3 py-2.5 text-left text-sm text-blue-200 hover:bg-blue-500/25"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Sparkles className="h-4 w-4 shrink-0 text-blue-400" />
                    <span className="truncate">Ask InteractAI: “{query.trim()}”</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-blue-300 shrink-0">
                    <CornerDownLeft className="h-3 w-3" /> Run
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFocusTimer();
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-slate-200 hover:bg-white/10"
              >
                <span className="flex items-center gap-2.5">
                  <Timer className="h-4 w-4 text-amber-400" />
                  <span>Start Focus Sprint Timer</span>
                </span>
                <span className="text-xs text-amber-300">+Credits</span>
              </button>

              {filtered.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => runCommand(item.path)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-slate-200 hover:bg-white/10"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-slate-400" />
                      <span>{item.label}</span>
                    </span>
                    <span className="text-xs text-slate-500">{item.hint}</span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
