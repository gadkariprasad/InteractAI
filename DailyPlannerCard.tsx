import { useState } from 'react';
import { Calendar, CheckCircle2, Clock, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { ApprovedActionName, Priority } from '../../types/interactai';

export interface PlannedTaskDraft {
  title: string;
  description?: string;
  priority: Priority;
  status: 'pending' | 'in_progress' | 'completed';
  due_date: string | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
}

interface DailyPlannerCardProps {
  title: string;
  subtitle?: string;
  data: Record<string, unknown>;
  requiresConfirmation?: boolean;
  onExecuteAction: (actionName: ApprovedActionName, args: Record<string, unknown>) => Promise<void>;
  disabled?: boolean;
}

const PRIORITY_STYLES: Record<Priority, string> = {
  urgent: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  high: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  medium: 'border-blue-500/40 bg-blue-500/15 text-blue-300',
  low: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
};

export function DailyPlannerCard({
  title,
  subtitle,
  data,
  requiresConfirmation = true,
  onExecuteAction,
  disabled = false,
}: DailyPlannerCardProps) {
  const rawTasks = Array.isArray(data.tasks) ? data.tasks : [];
  const planDate = typeof data.date === 'string' ? data.date : new Date().toISOString().slice(0, 10);

  const [items, setItems] = useState<PlannedTaskDraft[]>(() =>
    rawTasks.map((t) => {
      const obj = (t ?? {}) as Record<string, unknown>;
      return {
        title: String(obj.title ?? 'Untitled task'),
        description: typeof obj.description === 'string' ? obj.description : '',
        priority: (['low', 'medium', 'high', 'urgent'].includes(String(obj.priority))
          ? obj.priority
          : 'medium') as Priority,
        status: 'pending',
        due_date: typeof obj.due_date === 'string' ? obj.due_date : `${planDate}T09:00:00.000Z`,
        scheduled_start: typeof obj.scheduled_start === 'string' ? obj.scheduled_start : '09:00',
        scheduled_end: typeof obj.scheduled_end === 'string' ? obj.scheduled_end : '10:00',
      };
    }),
  );
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(Boolean(data.saved));

  function updateItem(index: number, patch: Partial<PlannedTaskDraft>) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function addItem() {
    setItems((prev) => [
      ...prev,
      {
        title: 'New scheduled task',
        description: `Planned for ${planDate}`,
        priority: 'medium',
        status: 'pending',
        due_date: `${planDate}T17:00:00.000Z`,
        scheduled_start: '17:00',
        scheduled_end: '18:00',
      },
    ]);
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleConfirmPlan() {
    const validItems = items.filter((i) => i.title.trim().length > 0);
    if (validItems.length === 0) return;
    setSubmitting(true);
    try {
      await onExecuteAction('create_tasks_batch', { tasks: validItems });
      setSaved(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="glass-elevated rounded-2xl p-5 shadow-xl border border-blue-500/25">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
            <Calendar className="h-3.5 w-3.5" />
            <span>Dynamic Daily Planner • {planDate}</span>
          </div>
          <h3 className="mt-1 text-lg font-semibold text-slate-100">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>
        {saved ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Plan Saved
          </span>
        ) : (
          <button
            type="button"
            onClick={addItem}
            disabled={disabled || submitting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Slot
          </button>
        )}
      </div>

      <div className="mt-4 space-y-3">
        {items.map((item, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-white/10 bg-black/25 p-3.5 transition hover:border-blue-500/30"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 text-xs text-slate-400 shrink-0">
                <Clock className="h-3.5 w-3.5 text-blue-400" />
                <input
                  type="time"
                  aria-label={`Start time for ${item.title}`}
                  disabled={saved || disabled}
                  value={item.scheduled_start ?? '09:00'}
                  onChange={(e) => updateItem(idx, { scheduled_start: e.target.value })}
                  className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-xs text-slate-200"
                />
                <span>–</span>
                <input
                  type="time"
                  aria-label={`End time for ${item.title}`}
                  disabled={saved || disabled}
                  value={item.scheduled_end ?? '10:00'}
                  onChange={(e) => updateItem(idx, { scheduled_end: e.target.value })}
                  className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-xs text-slate-200"
                />
              </div>

              <input
                type="text"
                aria-label="Task title"
                disabled={saved || disabled}
                value={item.title}
                onChange={(e) => updateItem(idx, { title: e.target.value })}
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm font-medium text-slate-100 focus:border-blue-500/60 focus:outline-none"
              />

              <div className="flex items-center gap-2">
                <select
                  aria-label={`Priority for ${item.title}`}
                  disabled={saved || disabled}
                  value={item.priority}
                  onChange={(e) => updateItem(idx, { priority: e.target.value as Priority })}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold capitalize focus:outline-none ${PRIORITY_STYLES[item.priority]}`}
                >
                  <option value="low" className="bg-slate-900 text-slate-200">
                    Low
                  </option>
                  <option value="medium" className="bg-slate-900 text-slate-200">
                    Medium
                  </option>
                  <option value="high" className="bg-slate-900 text-slate-200">
                    High
                  </option>
                  <option value="urgent" className="bg-slate-900 text-slate-200">
                    Urgent
                  </option>
                </select>

                {!saved && items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    aria-label={`Remove ${item.title}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {!saved && requiresConfirmation && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <p className="text-xs text-slate-400">
            {items.length} task{items.length === 1 ? '' : 's'} queued • Review priorities above before saving
          </p>
          <button
            type="button"
            onClick={handleConfirmPlan}
            disabled={disabled || submitting || items.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:brightness-110 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>{submitting ? 'Saving Plan...' : 'Confirm & Save Plan'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
