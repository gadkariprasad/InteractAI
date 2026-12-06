import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Award, CheckCircle2, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/apiClient';
import type { TaskRecord } from '../../types/interactai';

interface FocusTimerModalProps {
  open: boolean;
  onClose: () => void;
}

const PRESETS = [
  { label: '1m Quick Demo', minutes: 1, credits: 15 },
  { label: '15m Sprint', minutes: 15, credits: 15 },
  { label: '25m Deep Work', minutes: 25, credits: 25 },
  { label: '45m Marathon', minutes: 45, credits: 45 },
];

export function FocusTimerModal({ open, onClose }: FocusTimerModalProps) {
  const { updateCreditsLocally } = useAuth();
  const { pushToast } = useToast();

  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [presetIdx, setPresetIdx] = useState(2);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [claiming, setClaiming] = useState(false);

  const preset = PRESETS[presetIdx]!;
  const totalSeconds = preset.minutes * 60;

  useEffect(() => {
    if (!open) return;
    apiRequest<{ tasks: TaskRecord[] }>('/tasks')
      .then((res) => {
        const active = res.tasks.filter((t) => t.status !== 'completed');
        setTasks(active);
        if (active[0] && !selectedTaskId) {
          setSelectedTaskId(active[0].id);
        }
      })
      .catch(() => undefined);
  }, [open, selectedTaskId]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setRunning(false);
          setCompleted(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  function selectPreset(index: number) {
    if (running) return;
    setPresetIdx(index);
    setSecondsLeft(PRESETS[index]!.minutes * 60);
    setCompleted(false);
  }

  function handleReset() {
    setRunning(false);
    setCompleted(false);
    setSecondsLeft(totalSeconds);
  }

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId),
    [tasks, selectedTaskId],
  );

  async function claimFocusCredits() {
    setClaiming(true);
    try {
      const res = await apiRequest<{ awarded: number; newBalance: number }>(
        '/rewards/focus-complete',
        {
          method: 'POST',
          body: JSON.stringify({
            minutes: preset.minutes,
            taskTitle: selectedTask?.title,
          }),
        },
      );
      updateCreditsLocally(res.newBalance);
      pushToast({
        title: `Focus Sprint Complete! +${res.awarded} credits earned`,
        description: `New balance: ${res.newBalance} credits`,
        variant: 'success',
      });
      handleReset();
      onClose();
    } catch (err) {
      pushToast({
        title: 'Could not claim focus credits',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setClaiming(false);
    }
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const progressPct = Math.round(((totalSeconds - secondsLeft) / totalSeconds) * 100);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel w-full max-w-md rounded-3xl border border-blue-500/30 p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-blue-500/15 p-2 text-blue-400">
                  <Timer className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-100">Focus Sprint Timer</h2>
                  <p className="text-xs text-slate-400">
                    Finish a distraction-free sprint to earn bonus credits
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Duration Presets */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRESETS.map((p, idx) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={running}
                  onClick={() => selectPreset(idx)}
                  className={`rounded-xl border px-2 py-2 text-center transition ${
                    presetIdx === idx
                      ? 'border-blue-500 bg-blue-500/20 text-blue-200'
                      : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                  } disabled:opacity-60`}
                >
                  <p className="text-xs font-semibold">{p.minutes}m</p>
                  <p className="text-[10px] text-amber-300">+{p.credits} pts</p>
                </button>
              ))}
            </div>

            {/* Task Selector */}
            <div>
              <label className="mb-1 block text-xs text-slate-400">Focus Target (Optional)</label>
              <select
                value={selectedTaskId}
                disabled={running}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-xs text-slate-100"
              >
                <option value="">General Deep Work Session</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.priority})
                  </option>
                ))}
              </select>
            </div>

            {/* Countdown Display */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/30 py-6">
              <span className="font-mono text-5xl font-extrabold tracking-tight tabular-nums text-white">
                {mins}:{secs}
              </span>
              <div className="mt-4 h-1.5 w-4/5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="mt-2.5 text-xs text-slate-400">
                Reward on completion:{' '}
                <span className="font-semibold text-amber-300">+{preset.credits} credits</span>
              </p>
            </div>

            {/* Controls */}
            {completed ? (
              <button
                type="button"
                disabled={claiming}
                onClick={() => void claimFocusCredits()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-3 text-sm font-bold text-slate-950 shadow-lg hover:brightness-110"
              >
                <Award className="h-4 w-4" />
                <span>{claiming ? 'Claiming...' : `Claim +${preset.credits} Credits`}</span>
              </button>
            ) : (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setRunning((r) => !r)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 py-2.5 text-sm font-semibold text-white hover:brightness-110"
                >
                  {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{running ? 'Pause' : 'Start Focus Sprint'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Reset timer"
                  className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-slate-300 hover:bg-white/10"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            )}

            {completed && (
              <p className="flex items-center justify-center gap-1.5 text-xs text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Sprint finished! Claim your credits above.
              </p>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
