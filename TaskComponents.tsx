import { useState } from 'react';
import { CheckCircle2, Circle, Clock, Flag } from 'lucide-react';
import type { ApprovedActionName, Priority, TaskStatus } from '../../types/interactai';

interface TaskItemShape {
  id?: string;
  title: string;
  description?: string;
  priority: Priority;
  status: TaskStatus;
  due_date?: string | null;
  scheduled_start?: string | null;
  scheduled_end?: string | null;
  credits_value?: number;
  credits_awarded?: boolean;
}

const PRIORITY_CREDITS: Record<Priority, number> = {
  low: 15,
  medium: 25,
  high: 45,
  urgent: 75,
};

const PRIORITY_BADGE: Record<Priority, string> = {
  urgent: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  high: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  medium: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  low: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
};

export function TaskCardView({
  title,
  subtitle,
  data,
  requiresConfirmation,
  onExecuteAction,
}: {
  title: string;
  subtitle?: string;
  data: Record<string, unknown>;
  requiresConfirmation?: boolean;
  onExecuteAction: (actionName: ApprovedActionName, args: Record<string, unknown>) => Promise<void>;
}) {
  const raw = (data.task ?? data) as Partial<TaskItemShape>;
  const [taskTitle, setTaskTitle] = useState(raw.title ?? 'New Task');
  const [priority, setPriority] = useState<Priority>((raw.priority as Priority) ?? 'medium');
  const [status, setStatus] = useState<TaskStatus>((raw.status as TaskStatus) ?? 'pending');
  const [saved, setSaved] = useState(Boolean(data.saved || raw.id));
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      if (raw.id) {
        await onExecuteAction('update_task', { id: raw.id, title: taskTitle, priority, status });
      } else {
        await onExecuteAction('create_task', {
          title: taskTitle,
          priority,
          status,
          due_date: raw.due_date ?? null,
        });
      }
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="glass-elevated rounded-2xl border border-white/15 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">{title}</span>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${PRIORITY_BADGE[priority]}`}>
          {priority}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        <input
          type="text"
          value={taskTitle}
          disabled={saved && !raw.id}
          onChange={(e) => setTaskTitle(e.target.value)}
          className="w-full rounded-xl border border-white/10 bg-black/25 px-3.5 py-2 text-sm font-medium text-slate-100 focus:border-blue-500/50 focus:outline-none"
        />
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <Flag className="h-3.5 w-3.5" />
            Priority:
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
              className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-200"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            Status:
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-200"
            >
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>
          </label>
          {raw.due_date && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              {raw.due_date.slice(0, 10)}
            </span>
          )}
        </div>
      </div>

      {(requiresConfirmation || raw.id) && (
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {saving ? 'Saving...' : raw.id ? 'Update Task' : saved ? 'Saved' : 'Confirm & Save Task'}
          </button>
        </div>
      )}
    </div>
  );
}

export function TaskListView({
  title,
  subtitle,
  data,
  onExecuteAction,
}: {
  title: string;
  subtitle?: string;
  data: Record<string, unknown>;
  onExecuteAction: (actionName: ApprovedActionName, args: Record<string, unknown>) => Promise<void>;
}) {
  const initialTasks = (Array.isArray(data.tasks) ? data.tasks : []) as TaskItemShape[];
  const [tasks, setTasks] = useState<TaskItemShape[]>(initialTasks);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function toggleStatus(task: TaskItemShape) {
    if (!task.id) return;
    const nextStatus: TaskStatus = task.status === 'completed' ? 'pending' : 'completed';
    setBusyId(task.id);
    try {
      await onExecuteAction('update_task', { id: task.id, status: nextStatus });
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)),
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="glass-elevated rounded-2xl border border-white/15 p-5">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-100">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>
        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-slate-300">
          {tasks.length} items
        </span>
      </div>

      {tasks.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">No tasks in this view.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {tasks.map((task, index) => (
            <li
              key={task.id ?? index}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 px-3.5 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  disabled={!task.id || busyId === task.id}
                  onClick={() => void toggleStatus(task)}
                  aria-label={`Toggle ${task.title}`}
                  className="text-blue-400 hover:text-blue-300 disabled:opacity-50"
                >
                  {task.status === 'completed' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Circle className="h-4 w-4" />
                  )}
                </button>
                <div className="min-w-0">
                  <p
                    className={`truncate text-sm font-medium ${
                      task.status === 'completed' ? 'line-through text-slate-500' : 'text-slate-100'
                    }`}
                  >
                    {task.title}
                  </p>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    {task.scheduled_start && <span>{task.scheduled_start}</span>}
                    {task.due_date && <span>Due {task.due_date.slice(0, 10)}</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300 tabular-nums">
                  {task.credits_awarded
                    ? `+${task.credits_value ?? PRIORITY_CREDITS[task.priority ?? 'medium']} earned`
                    : `+${task.credits_value ?? PRIORITY_CREDITS[task.priority ?? 'medium']} pts`}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize ${
                    PRIORITY_BADGE[task.priority ?? 'medium']
                  }`}
                >
                  {task.priority ?? 'medium'}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
