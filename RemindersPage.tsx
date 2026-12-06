import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Bell,
  CheckCircle2,
  Edit3,
  Info,
  Mail,
  Plus,
  Send,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../services/apiClient';
import type {
  NotificationChannel,
  NotificationLogRecord,
  ReminderRecord,
} from '../types/interactai';

const CHANNEL_META: Record<NotificationChannel, { label: string; icon: typeof Bell }> = {
  in_app: { label: 'In-App', icon: Bell },
  email: { label: 'Email', icon: Mail },
  sms: { label: 'SMS', icon: Smartphone },
};

const DELIVERY_BADGE: Record<ReminderRecord['delivery_status'], string> = {
  pending: 'border-slate-500/35 bg-slate-500/15 text-slate-300',
  sent: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  simulated: 'border-blue-500/40 bg-blue-500/15 text-blue-300',
  failed: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
};

export function RemindersPage() {
  const { user, systemStatus, refreshRemindersCheck, updateCreditsLocally } = useAuth();
  const { pushToast } = useToast();
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [logs, setLogs] = useState<NotificationLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ReminderRecord | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('09:00');
  const [channels, setChannels] = useState<NotificationChannel[]>(['in_app', 'email', 'sms']);
  const [recipientEmail, setRecipientEmail] = useState(user?.email ?? '');
  const [recipientPhone, setRecipientPhone] = useState(
    user?.notification_preferences?.phoneNumber ?? '',
  );
  const [saving, setSaving] = useState(false);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [testingChannel, setTestingChannel] = useState<'email' | 'sms' | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ReminderRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadReminders = useCallback(async () => {
    setLoading(true);
    try {
      const [remData, logData] = await Promise.all([
        apiRequest<{ reminders: ReminderRecord[] }>('/reminders'),
        apiRequest<{ logs: NotificationLogRecord[] }>('/notifications/logs'),
      ]);
      setReminders(remData.reminders);
      setLogs(logData.logs);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReminders();
  }, [loadReminders]);

  function openCreate() {
    setEditing(null);
    setTitle('');
    setDate(new Date().toISOString().slice(0, 10));
    setTime('09:00');
    setChannels(user?.notification_preferences?.defaultChannels ?? ['in_app', 'email']);
    setRecipientEmail(user?.email ?? '');
    setRecipientPhone(user?.notification_preferences?.phoneNumber ?? '');
    setShowForm(true);
  }

  function openEdit(rem: ReminderRecord) {
    const dt = new Date(rem.reminder_datetime);
    setEditing(rem);
    setTitle(rem.title);
    setDate(dt.toISOString().slice(0, 10));
    setTime(
      `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`,
    );
    setChannels(rem.channels?.length ? rem.channels : ['in_app']);
    setRecipientEmail(rem.recipient_email ?? user?.email ?? '');
    setRecipientPhone(rem.recipient_phone ?? user?.notification_preferences?.phoneNumber ?? '');
    setShowForm(true);
  }

  function toggleChannel(ch: NotificationChannel) {
    setChannels((prev) => {
      if (prev.includes(ch)) {
        const next = prev.filter((c) => c !== ch);
        return next.length > 0 ? next : ['in_app'];
      }
      return [...prev, ch];
    });
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const dt = new Date(`${date}T${time}:00`).toISOString();
      const payload = {
        title: title.trim(),
        reminder_datetime: dt,
        channels,
        recipient_email: recipientEmail.trim() || null,
        recipient_phone: recipientPhone.trim() || null,
      };
      if (editing) {
        await apiRequest(`/reminders/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        pushToast({ title: 'Reminder updated', variant: 'success' });
      } else {
        await apiRequest('/reminders', {
          method: 'POST',
          body: JSON.stringify({ ...payload, status: 'upcoming' }),
        });
        pushToast({
          title: 'Multi-channel reminder scheduled',
          description: `Channels: ${channels.map((c) => CHANNEL_META[c].label).join(', ')}`,
          variant: 'success',
        });
      }
      setShowForm(false);
      await loadReminders();
      await refreshRemindersCheck();
    } catch (err) {
      pushToast({
        title: 'Failed to save reminder',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function dispatchNow(rem: ReminderRecord) {
    setDispatchingId(rem.id);
    try {
      const res = await apiRequest<{
        reminder: ReminderRecord;
        logs: NotificationLogRecord[];
      }>(`/reminders/${rem.id}/dispatch`, { method: 'POST' });

      const fired = res.logs.map((l) => `${l.channel.toUpperCase()} (${l.status})`).join(', ');
      pushToast({
        title: 'Reminder Dispatched',
        description: fired || 'Delivered to configured channels.',
        variant: 'reminder',
      });
      await loadReminders();
    } catch (err) {
      pushToast({
        title: 'Dispatch failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setDispatchingId(null);
    }
  }

  async function sendTest(channel: 'email' | 'sms') {
    setTestingChannel(channel);
    try {
      const res = await apiRequest<{ log: NotificationLogRecord }>('/notifications/test', {
        method: 'POST',
        body: JSON.stringify({
          channel,
          recipient:
            channel === 'email'
              ? recipientEmail.trim() || user?.email
              : recipientPhone.trim() || user?.notification_preferences?.phoneNumber,
        }),
      });
      pushToast({
        title: `Test ${channel.toUpperCase()} ${res.log.status}`,
        description: `To ${res.log.recipient} via ${res.log.provider}`,
        variant: res.log.status === 'failed' ? 'error' : 'success',
      });
      await loadReminders();
    } catch (err) {
      pushToast({
        title: 'Test failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setTestingChannel(null);
    }
  }

  async function markCompleted(rem: ReminderRecord) {
    const res = await apiRequest<{ creditsAwarded?: number; newBalance?: number }>(
      `/reminders/${rem.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status: rem.status === 'completed' ? 'upcoming' : 'completed' }),
      },
    );
    if (typeof res.newBalance === 'number') {
      updateCreditsLocally(res.newBalance);
    }
    if (res.creditsAwarded && res.creditsAwarded > 0) {
      pushToast({ title: `Reminder completed! +${res.creditsAwarded} credits earned`, variant: 'success' });
    }
    await loadReminders();
    await refreshRemindersCheck();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/reminders/${deleteTarget.id}`, { method: 'DELETE' });
      setReminders((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      pushToast({ title: 'Reminder deleted', variant: 'info' });
      setDeleteTarget(null);
      await refreshRemindersCheck();
    } finally {
      setDeleting(false);
    }
  }

  const upcoming = reminders.filter((r) => r.status === 'upcoming');
  const pastOrDone = reminders.filter((r) => r.status !== 'upcoming');

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
            Multi-Channel Notification Engine
          </p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Reminders (In-App, Email & SMS)</h1>
          <p className="mt-1 text-sm text-slate-400">
            Schedule reminders that alert you live in-app and dispatch via Email & SMS when due.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={testingChannel !== null}
            onClick={() => void sendTest('email')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            <Mail className="h-3.5 w-3.5 text-blue-400" />
            <span>{testingChannel === 'email' ? 'Sending...' : 'Test Email'}</span>
          </button>
          <button
            type="button"
            disabled={testingChannel !== null}
            onClick={() => void sendTest('sms')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
            <span>{testingChannel === 'sms' ? 'Sending...' : 'Test SMS'}</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 hover:brightness-110"
          >
            <Plus className="h-4 w-4" />
            <span>New Reminder</span>
          </button>
        </div>
      </div>

      {/* Honest Provider Status Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-blue-500/25 bg-blue-500/10 p-4 text-xs text-blue-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
        <p>
          <strong>Dispatch Mode:</strong>{' '}
          {systemStatus?.smsConfigured || systemStatus?.emailConfigured
            ? `Live external delivery active (${systemStatus.emailConfigured ? 'Email Live' : 'Email Simulated'} • ${systemStatus.smsConfigured ? 'SMS Live' : 'SMS Simulated'}).`
            : 'Running with Built-in SMS & Email Delivery Simulator. All scheduled SMS and Email alerts fire automatically when due and appear in the Delivery Audit Log below. Add Twilio / Resend / SendGrid keys in .env for live carrier/inbox delivery.'}
        </p>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="glass-panel rounded-2xl p-5 border border-blue-500/30 space-y-4">
          <h2 className="text-base font-semibold">
            {editing ? 'Edit Reminder' : 'Schedule Multi-Channel Reminder'}
          </h2>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What should InteractAI remind you about?"
            className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm text-slate-100"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Time</label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Delivery Channels</label>
            <div className="flex flex-wrap gap-2">
              {(['in_app', 'email', 'sms'] as NotificationChannel[]).map((ch) => {
                const Meta = CHANNEL_META[ch];
                const Icon = Meta.icon;
                const active = channels.includes(ch);
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                      active
                        ? 'border-blue-500/50 bg-blue-500/20 text-blue-200'
                        : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{Meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {(channels.includes('email') || channels.includes('sms')) && (
            <div className="grid gap-3 sm:grid-cols-2">
              {channels.includes('email') && (
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Recipient Email</label>
                  <input
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
              )}
              {channels.includes('sms') && (
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Recipient Phone (SMS)</label>
                  <input
                    type="tel"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              {saving ? 'Saving...' : editing ? 'Update Reminder' : 'Schedule Reminder'}
            </button>
          </div>
        </form>
      )}

      {/* Upcoming Reminders */}
      <section className="glass-panel rounded-2xl p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-blue-400">
          Upcoming ({upcoming.length})
        </h2>
        {loading ? (
          <p className="py-6 text-sm text-slate-400">Loading reminders...</p>
        ) : upcoming.length === 0 ? (
          <p className="py-6 text-sm text-slate-400">No upcoming reminders scheduled.</p>
        ) : (
          <ul className="mt-3 divide-y divide-white/10">
            {upcoming.map((rem) => (
              <li key={rem.id} className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                <div className="flex items-start gap-3 min-w-0">
                  <Bell className="mt-1 h-4 w-4 shrink-0 text-blue-400" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-100">{rem.title}</p>
                    <p className="text-xs text-slate-400">
                      {new Date(rem.reminder_datetime).toLocaleString()}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {(rem.channels ?? ['in_app']).map((ch) => {
                        const Icon = CHANNEL_META[ch]?.icon ?? Bell;
                        return (
                          <span
                            key={ch}
                            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-slate-300"
                          >
                            <Icon className="h-3 w-3 text-blue-400" />
                            {CHANNEL_META[ch]?.label ?? ch}
                          </span>
                        );
                      })}
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                          DELIVERY_BADGE[rem.delivery_status ?? 'pending']
                        }`}
                      >
                        {rem.delivery_status ?? 'pending'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={dispatchingId === rem.id}
                    onClick={() => void dispatchNow(rem)}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
                    title="Trigger SMS/Email notification immediately"
                  >
                    <Send className="h-3 w-3" />
                    <span>{dispatchingId === rem.id ? 'Sending...' : 'Send Now'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void markCompleted(rem)}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/15"
                  >
                    Done (+10 pts)
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(rem)}
                    aria-label={`Edit ${rem.title}`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-white/10"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(rem)}
                    aria-label={`Delete ${rem.title}`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* SMS & Email Delivery Audit Log */}
      <section className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-violet-400">
            SMS & Email Delivery Audit Log ({logs.length})
          </h2>
          <span className="text-xs text-slate-400">Most recent dispatches</span>
        </div>
        {logs.length === 0 ? (
          <p className="py-6 text-sm text-slate-400">
            No dispatches recorded yet. Click “Send Now” on any reminder or “Test SMS / Email” above to inspect live delivery logs.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-white/10 max-h-80 overflow-y-auto">
            {logs.map((log) => {
              const Icon = CHANNEL_META[log.channel]?.icon ?? Bell;
              return (
                <li key={log.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 rounded-lg bg-white/5 p-2 text-blue-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold uppercase text-slate-200">
                          {log.channel}
                        </span>
                        <span className="text-xs text-slate-400">→ {log.recipient}</span>
                        <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          {log.provider}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-300">{log.body}</p>
                      {log.error_message && (
                        <p className="mt-0.5 text-[11px] text-rose-300">{log.error_message}</p>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                        log.status === 'sent'
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : log.status === 'simulated'
                            ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                            : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {log.status}
                    </span>
                    <p className="mt-1 text-[10px] text-slate-500">
                      {new Date(log.created_at).toLocaleTimeString()}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {pastOrDone.length > 0 && (
        <section className="glass-panel rounded-2xl p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Completed / Past ({pastOrDone.length})
          </h2>
          <ul className="mt-3 divide-y divide-white/5">
            {pastOrDone.map((rem) => (
              <li key={rem.id} className="flex items-center justify-between gap-4 py-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <div className="min-w-0">
                    <p className="truncate text-sm text-slate-400 line-through">{rem.title}</p>
                    <p className="text-xs text-slate-500">
                      {new Date(rem.reminder_datetime).toLocaleString()}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(rem)}
                  aria-label={`Delete ${rem.title}`}
                  className="rounded-lg p-2 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Reminder?"
        description={`Remove "${deleteTarget?.title}" permanently?`}
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
