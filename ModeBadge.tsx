import { useState } from 'react';
import { BellRing, Cpu, Database, Info, ShieldCheck, X } from 'lucide-react';
import type { SystemStatus } from '../../types/interactai';

export function ModeBadge({ systemStatus }: { systemStatus: SystemStatus | null }) {
  const [open, setOpen] = useState(false);

  const mode = systemStatus?.mode ?? 'demo';
  const badgeColor =
    mode === 'live'
      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
      : mode === 'hybrid'
        ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
        : 'border-blue-500/35 bg-blue-500/10 text-blue-300';

  const label =
    mode === 'live'
      ? 'Live Gemini + Supabase'
      : mode === 'hybrid'
        ? 'Hybrid Mode'
        : 'Demo Mode (Local)';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:brightness-110 ${badgeColor}`}
        title="Inspect active AI and database integration status"
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            mode === 'live' ? 'bg-emerald-400' : mode === 'hybrid' ? 'bg-amber-400' : 'bg-blue-400'
          }`}
        />
        <span>{label}</span>
        <Info className="h-3 w-3 opacity-75" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="glass-panel w-full max-w-md rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-100">System Integration Status</h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <Cpu className="mt-0.5 h-4 w-4 text-blue-400 shrink-0" />
                <div>
                  <p className="font-medium text-slate-100">
                    AI Intelligence:{' '}
                    {systemStatus?.geminiConfigured
                      ? `Google Gemini (${systemStatus.geminiModel})`
                      : 'Demo Mode (Local NLP Engine)'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {systemStatus?.geminiConfigured
                      ? 'Structured JSON responses powered by Gemini API on the backend.'
                      : 'Add GEMINI_API_KEY in .env to switch seamlessly to Google Gemini.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <Database className="mt-0.5 h-4 w-4 text-violet-400 shrink-0" />
                <div>
                  <p className="font-medium text-slate-100">
                    Persistence & Auth:{' '}
                    {systemStatus?.supabaseConfigured
                      ? 'Supabase PostgreSQL + RLS'
                      : 'Local Persistent JSON Store'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {systemStatus?.supabaseConfigured
                      ? 'Authenticated queries enforce PostgreSQL Row Level Security.'
                      : 'Tasks, notes, reminders, and chats persist locally across reloads. Add SUPABASE_URL and keys in .env to switch.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <BellRing className="mt-0.5 h-4 w-4 text-cyan-400 shrink-0" />
                <div>
                  <p className="font-medium text-slate-100">
                    SMS & Email Dispatch:{' '}
                    {systemStatus?.smsConfigured || systemStatus?.emailConfigured
                      ? 'Live External Provider Active'
                      : 'Built-in Delivery Simulator'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {systemStatus?.smsConfigured || systemStatus?.emailConfigured
                      ? 'Due reminders dispatch via configured Twilio / Resend / SendGrid keys.'
                      : 'All SMS & Email dispatches are logged in your Notification Audit Log. Add Twilio or Resend keys in .env for live carrier delivery.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
                <div>
                  <p className="font-medium text-slate-100">Action Execution Guardrails</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Strict server allowlist, Zod validation, and zero arbitrary AI code execution in every mode.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
