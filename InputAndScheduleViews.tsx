import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Sparkles,
  Table as TableIcon,
} from 'lucide-react';
import type { ApprovedActionName, ReminderRecord, TaskRecord } from '../../types/interactai';

interface ActionProps {
  onExecuteAction: (actionName: ApprovedActionName, args: Record<string, unknown>) => Promise<void>;
  onSendPrompt: (prompt: string) => void;
}

export function TextCardView({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle?: string;
  data: Record<string, unknown>;
}) {
  const body = typeof data.body === 'string' ? data.body : '';
  const bullets = Array.isArray(data.bullets) ? data.bullets.map(String) : [];

  return (
    <div className="glass-elevated rounded-2xl border border-white/15 p-5">
      <h3 className="text-base font-semibold text-slate-100">{title}</h3>
      {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
      {body && <p className="mt-3 text-sm leading-relaxed text-slate-300">{body}</p>}
      {bullets.length > 0 && (
        <ul className="mt-3 space-y-2 border-t border-white/10 pt-3">
          {bullets.map((b, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SummaryCardView({
  title,
  subtitle,
  data,
  onExecuteAction,
  onSendPrompt,
}: {
  title: string;
  subtitle?: string;
  data: Record<string, unknown>;
} & ActionProps) {
  const recommendation = typeof data.recommendation === 'string' ? data.recommendation : '';
  const highlights = Array.isArray(data.highlights) ? data.highlights.map(String) : [];
  const topTask = data.topTask as TaskRecord | undefined;
  const [busy, setBusy] = useState(false);

  async function startTopTask() {
    if (!topTask?.id) return;
    setBusy(true);
    try {
      await onExecuteAction('update_task', { id: topTask.id, status: 'in_progress' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="glass-elevated rounded-2xl border border-blue-500/25 p-5">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
        <Sparkles className="h-3.5 w-3.5" />
        <span>Intelligence Summary</span>
      </div>
      <h3 className="mt-1 text-lg font-semibold text-slate-100">{title}</h3>
      {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}

      {recommendation && (
        <div className="mt-3 rounded-xl border border-blue-500/25 bg-blue-500/10 p-3.5 text-sm text-blue-100">
          {recommendation}
        </div>
      )}

      {highlights.length > 0 && (
        <ul className="mt-3 space-y-2">
          {highlights.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-sm text-slate-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {topTask?.id && (
          <button
            type="button"
            disabled={busy}
            onClick={startTopTask}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            <span>{busy ? 'Updating...' : `Start "${topTask.title}"`}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onSendPrompt('Show all my tasks')}
          className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
        >
          View All Tasks
        </button>
      </div>
    </div>
  );
}

export function InputFormView({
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
  const fields = Array.isArray(data.fields)
    ? (data.fields as Array<{
        name: string;
        label: string;
        type: string;
        defaultValue?: string;
        options?: string[];
        required?: boolean;
      }>)
    : [];
  const targetAction = (data.targetAction as ApprovedActionName) || 'create_reminder';

  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const f of fields) {
      initial[f.name] = f.defaultValue ?? '';
    }
    return initial;
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (targetAction === 'create_reminder') {
        const dt = new Date(`${values.date || new Date().toISOString().slice(0, 10)}T${values.time || '09:00'}:00`);
        await onExecuteAction('create_reminder', {
          title: values.title || 'Reminder',
          reminder_datetime: dt.toISOString(),
          status: 'upcoming',
          channels: Array.isArray(data.channels) ? data.channels : ['in_app', 'email'],
        });
      } else {
        await onExecuteAction(targetAction, values);
      }
      setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="glass-elevated rounded-2xl border border-blue-500/25 p-5">
      <h3 className="text-base font-semibold text-slate-100">{title}</h3>
      {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}

      <div className="mt-4 space-y-3">
        {fields.map((field) => (
          <div key={field.name}>
            <label className="mb-1 block text-xs font-medium text-slate-300">{field.label}</label>
            {field.type === 'select' && field.options ? (
              <select
                value={values[field.name] ?? ''}
                disabled={submitted}
                onChange={(e) => setValues((p) => ({ ...p, [field.name]: e.target.value }))}
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-slate-100"
              >
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={field.type === 'date' || field.type === 'time' ? field.type : 'text'}
                required={field.required}
                disabled={submitted}
                value={values[field.name] ?? ''}
                onChange={(e) => setValues((p) => ({ ...p, [field.name]: e.target.value }))}
                className="w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm text-slate-100"
              />
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={submitted || submitting}
          className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {submitted ? 'Confirmed & Saved' : submitting ? 'Saving...' : 'Submit & Confirm'}
        </button>
      </div>
    </form>
  );
}

export function DatePickerView({
  title,
  data,
  onExecuteAction,
}: {
  title: string;
  data: Record<string, unknown>;
  onExecuteAction: (actionName: ApprovedActionName, args: Record<string, unknown>) => Promise<void>;
}) {
  const [date, setDate] = useState(
    typeof data.defaultDate === 'string' ? data.defaultDate : new Date().toISOString().slice(0, 10),
  );
  const [time, setTime] = useState(typeof data.defaultTime === 'string' ? data.defaultTime : '09:00');
  const [done, setDone] = useState(false);

  async function applyDate() {
    const actionName = (data.targetAction as ApprovedActionName) || 'create_reminder';
    const dt = new Date(`${date}T${time}:00`).toISOString();
    await onExecuteAction(actionName, {
      title: typeof data.title === 'string' ? data.title : 'Scheduled item',
      reminder_datetime: dt,
      due_date: dt,
    });
    setDone(true);
  }

  return (
    <div className="glass-elevated rounded-2xl border border-white/15 p-5">
      <h3 className="text-base font-semibold text-slate-100">{title}</h3>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <input
          type="date"
          value={date}
          disabled={done}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm text-slate-100"
        />
        <input
          type="time"
          value={time}
          disabled={done}
          onChange={(e) => setTime(e.target.value)}
          className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm text-slate-100"
        />
      </div>
      <div className="mt-4 flex justify-end">
        <button
          type="button"
          disabled={done}
          onClick={applyDate}
          className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {done ? 'Scheduled' : 'Confirm Date & Time'}
        </button>
      </div>
    </div>
  );
}

export function CalendarView({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle?: string;
  data: Record<string, unknown>;
}) {
  const tasks = (Array.isArray(data.tasks) ? data.tasks : []) as TaskRecord[];
  const reminders = (Array.isArray(data.reminders) ? data.reminders : []) as ReminderRecord[];

  const grouped = new Map<string, Array<{ kind: 'Task' | 'Reminder'; label: string; time: string }>>();

  for (const t of tasks) {
    const key = t.due_date ? t.due_date.slice(0, 10) : 'Unscheduled';
    const list = grouped.get(key) ?? [];
    list.push({ kind: 'Task', label: t.title, time: t.scheduled_start ?? 'Anytime' });
    grouped.set(key, list);
  }

  for (const r of reminders) {
    const key = r.reminder_datetime.slice(0, 10);
    const list = grouped.get(key) ?? [];
    list.push({
      kind: 'Reminder',
      label: r.title,
      time: new Date(r.reminder_datetime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    grouped.set(key, list);
  }

  const dates = Array.from(grouped.keys()).sort();

  return (
    <div className="glass-elevated rounded-2xl border border-white/15 p-5">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
        <CalendarDays className="h-3.5 w-3.5" />
        <span>Calendar View</span>
      </div>
      <h3 className="mt-1 text-base font-semibold text-slate-100">{title}</h3>
      {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}

      {dates.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">No dated tasks or reminders yet.</p>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {dates.map((dateKey) => (
            <div key={dateKey} className="rounded-xl border border-white/10 bg-black/25 p-3">
              <p className="text-xs font-semibold text-blue-300">{dateKey}</p>
              <ul className="mt-2 space-y-1.5">
                {grouped.get(dateKey)?.map((entry, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 text-xs text-slate-200">
                    <span className="truncate">{entry.label}</span>
                    <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {entry.kind} • {entry.time}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function TableView({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle?: string;
  data: Record<string, unknown>;
}) {
  const columns = Array.isArray(data.columns) ? data.columns.map(String) : [];
  const rows = Array.isArray(data.rows)
    ? (data.rows as unknown[][]).map((r) => r.map(String))
    : [];

  return (
    <div className="glass-elevated rounded-2xl border border-white/15 p-5 overflow-hidden">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-400">
        <TableIcon className="h-3.5 w-3.5" />
        <span>Structured Table</span>
      </div>
      <h3 className="mt-1 text-base font-semibold text-slate-100">{title}</h3>
      {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-white/10 text-slate-400">
              {columns.map((col, i) => (
                <th key={i} className="pb-2 pr-4 font-semibold">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {rows.map((row, rIdx) => (
              <tr key={rIdx} className="text-slate-200">
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="py-2.5 pr-4">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ConfirmationDialogView({
  title,
  subtitle,
  data,
  action,
  onExecuteAction,
}: {
  title: string;
  subtitle?: string;
  data: Record<string, unknown>;
  action?: { name: ApprovedActionName; arguments: Record<string, unknown> };
  onExecuteAction: (actionName: ApprovedActionName, args: Record<string, unknown>) => Promise<void>;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleConfirm() {
    if (!action) return;
    setBusy(true);
    try {
      await onExecuteAction(action.name, action.arguments);
      setConfirmed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="glass-elevated rounded-2xl border border-rose-500/35 p-5">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-rose-500/15 p-2 text-rose-400">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <h3 className="text-base font-semibold text-slate-100">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
          <p className="mt-2 text-sm text-slate-300">
            {typeof data.description === 'string'
              ? data.description
              : 'Please explicitly confirm before InteractAI executes this operation.'}
          </p>
        </div>
      </div>

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          disabled={confirmed || busy || !action}
          onClick={handleConfirm}
          className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
        >
          {confirmed
            ? 'Action Executed'
            : busy
              ? 'Executing...'
              : typeof data.actionLabel === 'string'
                ? data.actionLabel
                : 'Confirm Action'}
        </button>
      </div>
    </div>
  );
}

export function ProgressIndicatorView({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle?: string;
  data: Record<string, unknown>;
}) {
  const total = Number(data.total ?? 0);
  const completed = Number(data.completed ?? 0);
  const inProgress = Number(data.inProgress ?? 0);
  const pending = Number(data.pending ?? 0);
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="glass-elevated rounded-2xl border border-white/15 p-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-100">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>
        <span className="text-xl font-bold text-blue-400">{pct}%</span>
      </div>

      <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-xl border border-white/10 bg-black/20 p-2.5">
          <p className="text-lg font-bold text-emerald-400">{completed}</p>
          <p className="text-slate-400">Completed</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 p-2.5">
          <p className="text-lg font-bold text-blue-400">{inProgress}</p>
          <p className="text-slate-400">In Progress</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 p-2.5">
          <p className="text-lg font-bold text-amber-400">{pending}</p>
          <p className="text-slate-400">Pending</p>
        </div>
      </div>
    </div>
  );
}

export function ActionButtonsView({
  title,
  data,
  onExecuteAction,
  onSendPrompt,
}: {
  title: string;
  data: Record<string, unknown>;
} & ActionProps) {
  const buttons = Array.isArray(data.buttons)
    ? (data.buttons as Array<{
        label: string;
        prompt?: string;
        action?: { name: ApprovedActionName; arguments: Record<string, unknown> };
      }>)
    : [];

  return (
    <div className="glass-elevated rounded-2xl border border-white/15 p-4">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</p>
      <div className="flex flex-wrap gap-2">
        {buttons.map((btn, i) => (
          <button
            key={i}
            type="button"
            onClick={() => {
              if (btn.action) {
                void onExecuteAction(btn.action.name, btn.action.arguments);
              } else if (btn.prompt) {
                onSendPrompt(btn.prompt);
              }
            }}
            className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-3.5 py-2 text-xs font-medium text-blue-200 hover:bg-blue-500/20"
          >
            {btn.label}
          </button>
        ))}
      </div>
    </div>
  );
}
