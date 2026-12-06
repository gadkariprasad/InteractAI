import { useState } from 'react';
import { Bell, CheckCircle2, FileText, Mail, Smartphone } from 'lucide-react';
import type { ApprovedActionName, NotificationChannel } from '../../types/interactai';

export function NoteCardView({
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
  const raw = (data.note ?? data) as {
    id?: string;
    title?: string;
    content?: string;
    category?: string;
  };
  const [noteTitle, setNoteTitle] = useState(raw.title ?? 'Untitled Note');
  const [category, setCategory] = useState(raw.category ?? 'General');
  const [content, setContent] = useState(raw.content ?? '');
  const [saved, setSaved] = useState(Boolean(data.saved));
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      await onExecuteAction('create_note', {
        title: noteTitle,
        category,
        content,
      });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="glass-elevated rounded-2xl border border-violet-500/25 p-5">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-400">
            <FileText className="h-3.5 w-3.5" />
            <span>{title}</span>
          </div>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>
        {saved && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> Saved
          </span>
        )}
      </div>

      <div className="mt-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={noteTitle}
            disabled={saved}
            onChange={(e) => setNoteTitle(e.target.value)}
            placeholder="Note title"
            className="sm:col-span-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm font-medium text-slate-100 focus:border-violet-500/50 focus:outline-none"
          />
          <input
            type="text"
            value={category}
            disabled={saved}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category"
            className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm text-slate-200 focus:border-violet-500/50 focus:outline-none"
          />
        </div>
        <textarea
          rows={7}
          value={content}
          disabled={saved}
          onChange={(e) => setContent(e.target.value)}
          className="w-full rounded-xl border border-white/10 bg-black/25 p-3.5 text-sm leading-relaxed text-slate-200 focus:border-violet-500/50 focus:outline-none"
        />
      </div>

      {!saved && requiresConfirmation && (
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            disabled={saving || !noteTitle.trim()}
            onClick={handleSave}
            className="rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            {saving ? 'Saving Note...' : 'Save Note'}
          </button>
        </div>
      )}
    </div>
  );
}

export function ReminderCardView({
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
  const raw = (data.reminder ?? data) as {
    title?: string;
    reminder_datetime?: string;
    date?: string;
    time?: string;
    channels?: NotificationChannel[];
    recipient_email?: string | null;
    recipient_phone?: string | null;
  };

  const fallbackIso = raw.reminder_datetime || new Date(Date.now() + 3600_000).toISOString();
  const [remTitle, setRemTitle] = useState(raw.title ?? 'Reminder');
  const [date, setDate] = useState(raw.date ?? fallbackIso.slice(0, 10));
  const [time, setTime] = useState(raw.time ?? '09:00');
  const [channels, setChannels] = useState<NotificationChannel[]>(
    Array.isArray(raw.channels) && raw.channels.length > 0 ? raw.channels : ['in_app', 'email'],
  );
  const [recipientEmail, setRecipientEmail] = useState(raw.recipient_email ?? '');
  const [recipientPhone, setRecipientPhone] = useState(raw.recipient_phone ?? '');
  const [saved, setSaved] = useState(Boolean(data.saved));
  const [saving, setSaving] = useState(false);

  function toggleChannel(ch: NotificationChannel) {
    if (saved) return;
    setChannels((prev) => {
      if (prev.includes(ch)) {
        const next = prev.filter((c) => c !== ch);
        return next.length > 0 ? next : ['in_app'];
      }
      return [...prev, ch];
    });
  }

  async function handleSave() {
    setSaving(true);
    try {
      const localDt = new Date(`${date}T${time}:00`);
      const iso = Number.isNaN(localDt.getTime()) ? fallbackIso : localDt.toISOString();
      await onExecuteAction('create_reminder', {
        title: remTitle,
        reminder_datetime: iso,
        status: 'upcoming',
        channels,
        recipient_email: recipientEmail.trim() || null,
        recipient_phone: recipientPhone.trim() || null,
      });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="glass-elevated rounded-2xl border border-blue-500/25 p-5">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-400">
            <Bell className="h-3.5 w-3.5" />
            <span>{title}</span>
          </div>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>
        {saved && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> Scheduled
          </span>
        )}
      </div>

      <div className="mt-4 space-y-3">
        <input
          type="text"
          value={remTitle}
          disabled={saved}
          onChange={(e) => setRemTitle(e.target.value)}
          className="w-full rounded-xl border border-white/10 bg-black/25 px-3.5 py-2 text-sm font-medium text-slate-100"
        />
        <div className="grid grid-cols-2 gap-3">
          <input
            type="date"
            value={date}
            disabled={saved}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm text-slate-200"
          />
          <input
            type="time"
            value={time}
            disabled={saved}
            onChange={(e) => setTime(e.target.value)}
            className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm text-slate-200"
          />
        </div>

        {/* Channel Selectors */}
        <div>
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Delivery Channels
          </p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'in_app', label: 'In-App', icon: Bell },
                { id: 'email', label: 'Email', icon: Mail },
                { id: 'sms', label: 'SMS', icon: Smartphone },
              ] as const
            ).map((ch) => {
              const Icon = ch.icon;
              const active = channels.includes(ch.id);
              return (
                <button
                  key={ch.id}
                  type="button"
                  disabled={saved}
                  onClick={() => toggleChannel(ch.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'border-blue-500/50 bg-blue-500/20 text-blue-200'
                      : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{ch.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {(channels.includes('email') || channels.includes('sms')) && !saved && (
          <div className="grid gap-2 sm:grid-cols-2">
            {channels.includes('email') && (
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="Recipient email"
                className="rounded-xl border border-white/10 bg-black/25 px-3 py-1.5 text-xs text-slate-200"
              />
            )}
            {channels.includes('sms') && (
              <input
                type="tel"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                placeholder="SMS phone (e.g. +91 98765 43210)"
                className="rounded-xl border border-white/10 bg-black/25 px-3 py-1.5 text-xs text-slate-200"
              />
            )}
          </div>
        )}
      </div>

      {!saved && requiresConfirmation && (
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            disabled={saving || !remTitle.trim()}
            onClick={handleSave}
            className="rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            {saving ? 'Scheduling...' : 'Confirm Multi-Channel Reminder'}
          </button>
        </div>
      )}
    </div>
  );
}
