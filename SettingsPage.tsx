import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  LogOut,
  Mail,
  Palette,
  Save,
  Smartphone,
  Sparkles,
  User,
  Volume2,
} from 'lucide-react';
import { ModeBadge } from '../components/common/ModeBadge';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { apiRequest } from '../services/apiClient';
import type {
  AiPreferences,
  NotificationChannel,
  NotificationPreferences,
  Theme,
  VoicePreferences,
} from '../types/interactai';

const TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function SettingsPage() {
  const { user, systemStatus, updateProfile, logout } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const tts = useSpeechSynthesis();

  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [timezone, setTimezone] = useState(user?.timezone ?? 'UTC');
  const [theme, setTheme] = useState<Theme>(user?.theme ?? 'cosmic-dark');
  const [voicePrefs, setVoicePrefs] = useState<VoicePreferences>({
    ttsEnabled: true,
    speechRate: 1,
    speechPitch: 1,
    speechVolume: 1,
    voiceName: '',
    sttLang: 'en-US',
    ...user?.voice_preferences,
  });
  const [aiPrefs, setAiPrefs] = useState<AiPreferences>(
    user?.ai_preferences ?? {
      responseStyle: 'balanced',
      confirmNonDestructive: true,
    },
  );
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>({
    phoneNumber: '',
    emailNotifications: true,
    smsNotifications: false,
    defaultChannels: ['in_app', 'email'],
    ...user?.notification_preferences,
  });
  const [testingChannel, setTestingChannel] = useState<'email' | 'sms' | null>(null);
  const [saving, setSaving] = useState(false);

  function toggleDefaultChannel(ch: NotificationChannel) {
    setNotifPrefs((prev) => {
      const exists = prev.defaultChannels.includes(ch);
      const next = exists
        ? prev.defaultChannels.filter((c) => c !== ch)
        : [...prev.defaultChannels, ch];
      return {
        ...prev,
        defaultChannels: next.length > 0 ? next : ['in_app'],
      };
    });
  }

  async function sendTest(channel: 'email' | 'sms') {
    setTestingChannel(channel);
    try {
      const res = await apiRequest<{ log: { status: string; recipient: string; provider: string } }>(
        '/notifications/test',
        {
          method: 'POST',
          body: JSON.stringify({
            channel,
            recipient: channel === 'sms' ? notifPrefs.phoneNumber : user?.email,
          }),
        },
      );
      pushToast({
        title: `Test ${channel.toUpperCase()} ${res.log.status}`,
        description: `Recipient: ${res.log.recipient} (${res.log.provider})`,
        variant: res.log.status === 'failed' ? 'error' : 'success',
      });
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

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        full_name: fullName.trim() || user?.full_name,
        timezone,
        theme,
        voice_preferences: voicePrefs,
        ai_preferences: aiPrefs,
        notification_preferences: notifPrefs,
      });
      pushToast({ title: 'Settings saved', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not save settings',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Settings</h1>
          <p className="text-sm text-slate-400">
            Customize your InteractAI profile, theme, voice engine, and assistant behavior.
          </p>
        </div>
        <ModeBadge systemStatus={systemStatus} />
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Profile */}
        <section className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-blue-400">
            <User className="h-4 w-4" />
            <span>Profile & Timezone</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Email</label>
              <input
                type="email"
                disabled
                value={user?.email ?? ''}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-sm text-slate-400"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-slate-400">
                Local Timezone (used to resolve “tomorrow” & schedules)
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-3.5 py-2 text-sm text-slate-100"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Theme */}
        <section className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-violet-400">
            <Palette className="h-4 w-4" />
            <span>Workspace Theme</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                { id: 'cosmic-dark', label: 'Cosmic Navy (Default)', desc: 'Deep navy & electric accents' },
                { id: 'obsidian', label: 'Midnight Obsidian', desc: 'Ultra-dark high contrast' },
                { id: 'slate-light', label: 'Slate Daylight', desc: 'Crisp light canvas' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                className={`rounded-xl border p-3.5 text-left transition ${
                  theme === opt.id
                    ? 'border-blue-500 bg-blue-500/15'
                    : 'border-white/10 bg-black/20 hover:border-white/25'
                }`}
              >
                <p className="text-sm font-semibold">{opt.label}</p>
                <p className="mt-0.5 text-xs text-slate-400">{opt.desc}</p>
              </button>
            ))}
          </div>
        </section>

        {/* Voice Preferences */}
        <section className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-cyan-400">
              <Volume2 className="h-4 w-4" />
              <span>Voice Preferences</span>
            </div>
            {tts.isSupported && (
              <button
                type="button"
                onClick={() =>
                  tts.isSpeaking
                    ? tts.stop()
                    : tts.speak(
                        'Hi! This is how I will sound. I can read your plans, reminders and answers out loud.',
                        {
                          rate: voicePrefs.speechRate,
                          pitch: voicePrefs.speechPitch,
                          volume: voicePrefs.speechVolume ?? 1,
                          voiceName: voicePrefs.voiceName,
                          lang: voicePrefs.sttLang,
                        },
                      )
                }
                className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20"
              >
                {tts.isSpeaking ? 'Stop' : 'Test Voice'}
              </button>
            )}
          </div>

          {!tts.isSupported && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              This browser does not support spoken replies. Try Chrome, Edge or Safari.
            </p>
          )}
          {tts.error && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              {tts.error}
            </p>
          )}
          {tts.isSupported && tts.voices.length === 0 && (
            <p className="text-xs text-slate-400">
              No system voices were found yet. If Test Voice stays silent, install a text-to-speech
              voice in your operating system settings and reload.
            </p>
          )}

          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={voicePrefs.ttsEnabled}
              onChange={(e) => setVoicePrefs((p) => ({ ...p, ttsEnabled: e.target.checked }))}
              className="h-4 w-4 rounded accent-blue-600"
            />
            <span>Automatically speak AI replies in Workspace</span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Volume ({Math.round((voicePrefs.speechVolume ?? 1) * 100)}%)
              </label>
              <input
                type="range"
                min="0.2"
                max="1"
                step="0.05"
                value={voicePrefs.speechVolume ?? 1}
                onChange={(e) =>
                  setVoicePrefs((p) => ({ ...p, speechVolume: Number(e.target.value) }))
                }
                className="w-full accent-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Speech Rate ({voicePrefs.speechRate.toFixed(1)}x)
              </label>
              <input
                type="range"
                min="0.6"
                max="1.6"
                step="0.1"
                value={voicePrefs.speechRate}
                onChange={(e) =>
                  setVoicePrefs((p) => ({ ...p, speechRate: Number(e.target.value) }))
                }
                className="w-full accent-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Pitch ({voicePrefs.speechPitch.toFixed(1)})
              </label>
              <input
                type="range"
                min="0.6"
                max="1.6"
                step="0.1"
                value={voicePrefs.speechPitch}
                onChange={(e) =>
                  setVoicePrefs((p) => ({ ...p, speechPitch: Number(e.target.value) }))
                }
                className="w-full accent-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Speech Recognition Language</label>
              <select
                value={voicePrefs.sttLang}
                onChange={(e) => setVoicePrefs((p) => ({ ...p, sttLang: e.target.value }))}
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-slate-100"
              >
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="en-IN">English (India)</option>
              </select>
            </div>
            {tts.voices.length > 0 && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-slate-400">AI Voice</label>
                <select
                  value={voicePrefs.voiceName}
                  onChange={(e) => setVoicePrefs((p) => ({ ...p, voiceName: e.target.value }))}
                  className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                >
                  <option value="">Auto — best voice for my language</option>
                  {[...tts.voices]
                    .sort((a, b) => {
                      const prim = voicePrefs.sttLang.split('-')[0] ?? 'en';
                      const aMatch = a.lang.toLowerCase().startsWith(prim) ? 0 : 1;
                      const bMatch = b.lang.toLowerCase().startsWith(prim) ? 0 : 1;
                      return aMatch - bMatch || a.name.localeCompare(b.name);
                    })
                    .map((v) => (
                      <option key={`${v.name}-${v.lang}`} value={v.name}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>
        </section>

        {/* SMS & Email Reminder Delivery */}
        <section className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-blue-400">
              <Bell className="h-4 w-4" />
              <span>SMS & Email Reminder Delivery</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={testingChannel !== null}
                onClick={() => void sendTest('email')}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/10"
              >
                <Mail className="h-3 w-3 text-blue-400" />
                <span>{testingChannel === 'email' ? 'Sending...' : 'Test Email'}</span>
              </button>
              <button
                type="button"
                disabled={testingChannel !== null}
                onClick={() => void sendTest('sms')}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/10"
              >
                <Smartphone className="h-3 w-3 text-emerald-400" />
                <span>{testingChannel === 'sms' ? 'Sending...' : 'Test SMS'}</span>
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                SMS Mobile Number (with country code)
              </label>
              <input
                type="tel"
                value={notifPrefs.phoneNumber}
                onChange={(e) => setNotifPrefs((p) => ({ ...p, phoneNumber: e.target.value }))}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Default Reminder Channels</label>
              <div className="flex flex-wrap gap-2 pt-0.5">
                {(
                  [
                    { id: 'in_app', label: 'In-App' },
                    { id: 'email', label: 'Email' },
                    { id: 'sms', label: 'SMS' },
                  ] as const
                ).map((ch) => {
                  const active = notifPrefs.defaultChannels.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => toggleDefaultChannel(ch.id)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? 'border-blue-500/50 bg-blue-500/20 text-blue-200'
                          : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {ch.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-sm">
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={notifPrefs.emailNotifications}
                onChange={(e) =>
                  setNotifPrefs((p) => ({ ...p, emailNotifications: e.target.checked }))
                }
                className="h-4 w-4 rounded accent-blue-600"
              />
              <span>Enable Email reminder dispatches</span>
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={notifPrefs.smsNotifications}
                onChange={(e) =>
                  setNotifPrefs((p) => ({ ...p, smsNotifications: e.target.checked }))
                }
                className="h-4 w-4 rounded accent-blue-600"
              />
              <span>Enable SMS reminder dispatches</span>
            </label>
          </div>
        </section>

        {/* AI Response Preferences */}
        <section className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
            <Sparkles className="h-4 w-4" />
            <span>AI Intelligence Behavior</span>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Response Detail Level</label>
            <select
              value={aiPrefs.responseStyle}
              onChange={(e) =>
                setAiPrefs((p) => ({
                  ...p,
                  responseStyle: e.target.value as AiPreferences['responseStyle'],
                }))
              }
              className="w-full rounded-xl border border-white/10 bg-slate-900 px-3.5 py-2 text-sm text-slate-100"
            >
              <option value="concise">Concise</option>
              <option value="balanced">Balanced (Recommended)</option>
              <option value="detailed">Detailed</option>
            </select>
          </div>
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={aiPrefs.confirmNonDestructive}
              onChange={(e) =>
                setAiPrefs((p) => ({ ...p, confirmNonDestructive: e.target.checked }))
              }
              className="h-4 w-4 rounded accent-blue-600"
            />
            <span>Require interactive card confirmation before saving proposed plans</span>
          </label>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/20"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 hover:brightness-110 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
