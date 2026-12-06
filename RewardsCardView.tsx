import { useState } from 'react';
import { Award, Flame, Gift, Sparkles, Ticket } from 'lucide-react';
import type { ApprovedActionName, VoucherCatalogItem } from '../../types/interactai';

export function RewardsCardView({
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
  const creditsBalance = Number(data.creditsBalance ?? 0);
  const lifetimeCredits = Number(data.lifetimeCredits ?? 0);
  const streakCount = Number(data.streakCount ?? 1);
  const catalog = Array.isArray(data.catalog) ? (data.catalog as VoucherCatalogItem[]) : [];
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleUnlock(voucher: VoucherCatalogItem) {
    setBusyId(voucher.id);
    try {
      await onExecuteAction('redeem_voucher', { voucherId: voucher.id });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="glass-elevated rounded-2xl border border-amber-500/25 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <Award className="h-3.5 w-3.5" />
            <span>{title}</span>
          </div>
          {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-orange-500/35 bg-orange-500/15 px-2.5 py-1 text-xs font-semibold text-orange-300">
            <Flame className="h-3.5 w-3.5" />
            {streakCount}d streak
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
          <p className="text-[11px] uppercase tracking-wider text-amber-300/80">Available Balance</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-amber-300">
            {creditsBalance} <span className="text-xs font-medium">pts</span>
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/25 p-3">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Lifetime Earned</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-100">
            {lifetimeCredits} <span className="text-xs font-medium text-slate-400">pts</span>
          </p>
        </div>
      </div>

      {catalog.length > 0 && (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Gift className="h-3.5 w-3.5 text-violet-400" />
            <span>Quick Voucher Unlocks</span>
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {catalog.slice(0, 4).map((v) => {
              const affordable = creditsBalance >= v.costCredits;
              return (
                <div
                  key={v.id}
                  className="flex flex-col justify-between rounded-xl border border-white/10 bg-black/25 p-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100">{v.title}</span>
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300 tabular-nums">
                        {v.costCredits} pts
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {v.brand} • {v.valueLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!affordable || busyId === v.id}
                    onClick={() => void handleUnlock(v)}
                    className={`mt-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      affordable
                        ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 hover:brightness-110'
                        : 'border border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    <span>
                      {busyId === v.id
                        ? 'Unlocking...'
                        : affordable
                          ? 'Unlock Now'
                          : `Need ${v.costCredits - creditsBalance} pts`}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
        <Sparkles className="h-3.5 w-3.5 text-blue-400 shrink-0" />
        <span>Complete tasks (Low +15, Medium +25, High +45, Urgent +75) to earn more credits.</span>
      </p>
    </div>
  );
}
