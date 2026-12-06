import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  Gift,
  Sparkles,
  Ticket,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../services/apiClient';
import type { RewardsOverview, UnlockedVoucherRecord, VoucherCatalogItem } from '../types/interactai';

export function RewardsPage() {
  const { updateCreditsLocally } = useAuth();
  const { pushToast } = useToast();
  const [overview, setOverview] = useState<RewardsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [newlyUnlocked, setNewlyUnlocked] = useState<UnlockedVoucherRecord | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<RewardsOverview>('/rewards/overview');
      setOverview(data);
      updateCreditsLocally(data.creditsBalance, data.streakCount);
    } catch (err) {
      pushToast({
        title: 'Failed to load rewards',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast, updateCreditsLocally]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function handleRedeem(item: VoucherCatalogItem) {
    setRedeemingId(item.id);
    try {
      const res = await apiRequest<{
        voucher: UnlockedVoucherRecord;
        newBalance: number;
      }>('/rewards/redeem', {
        method: 'POST',
        body: JSON.stringify({ voucherId: item.id }),
      });
      setNewlyUnlocked(res.voucher);
      updateCreditsLocally(res.newBalance);
      pushToast({
        title: `Unlocked "${res.voucher.title}"!`,
        description: `Promo Code: ${res.voucher.promo_code}`,
        variant: 'success',
      });
      await loadOverview();
    } catch (err) {
      pushToast({
        title: 'Could not unlock voucher',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setRedeemingId(null);
    }
  }

  async function handleToggleUsed(v: UnlockedVoucherRecord) {
    try {
      const res = await apiRequest<{ voucher: UnlockedVoucherRecord }>(
        `/rewards/vouchers/${v.id}/used`,
        {
          method: 'PATCH',
          body: JSON.stringify({ used: !v.redeemed_used }),
        },
      );
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              unlockedVouchers: prev.unlockedVouchers.map((item) =>
                item.id === v.id ? res.voucher : item,
              ),
            }
          : prev,
      );
    } catch (err) {
      pushToast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  }

  async function copyCode(voucher: UnlockedVoucherRecord) {
    try {
      await navigator.clipboard.writeText(voucher.promo_code);
      setCopiedId(voucher.id);
      pushToast({ title: `Copied ${voucher.promo_code}`, variant: 'info' });
      window.setTimeout(() => setCopiedId((id) => (id === voucher.id ? null : id)), 2000);
    } catch {
      pushToast({ title: 'Copy failed', variant: 'error' });
    }
  }

  const categories = useMemo(() => {
    const base = ['All'];
    if (!overview) return base;
    return Array.from(new Set([...base, ...overview.catalog.map((c) => c.category)]));
  }, [overview]);

  const filteredCatalog = useMemo(() => {
    if (!overview) return [];
    if (categoryFilter === 'All') return overview.catalog;
    return overview.catalog.filter((c) => c.category === categoryFilter);
  }, [overview, categoryFilter]);

  const nextVoucher = useMemo(() => {
    if (!overview) return null;
    const sorted = [...overview.catalog].sort((a, b) => a.costCredits - b.costCredits);
    return sorted.find((v) => v.costCredits > overview.creditsBalance) ?? sorted[sorted.length - 1] ?? null;
  }, [overview]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            Productivity Rewards Engine
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Credits & Voucher Marketplace
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Earn credits automatically whenever you complete tasks, reminders, or focus sprints — then unlock real rewards.
          </p>
        </div>
      </div>

      {/* Hero Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-orange-500/5 p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              Available Balance
            </span>
            <Zap className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold tabular-nums text-white">
            {loading ? '—' : overview?.creditsBalance ?? 0}
            <span className="ml-1.5 text-sm font-medium text-amber-300">pts</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            +{overview?.potentialPendingCredits ?? 0} pts waiting in pending tasks
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.04 }}
          className="glass-panel rounded-2xl p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">
              Lifetime Earned
            </span>
            <TrendingUp className="h-4 w-4 text-blue-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold tabular-nums">
            {loading ? '—' : overview?.lifetimeCredits ?? 0}
            <span className="ml-1.5 text-sm font-medium text-slate-400">pts</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {overview?.completedTasksCount ?? 0} tasks completed
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="glass-panel rounded-2xl p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-orange-400">
              Active Streak
            </span>
            <Flame className="h-4 w-4 text-orange-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold tabular-nums">
            {loading ? '—' : overview?.streakCount ?? 1}
            <span className="ml-1.5 text-sm font-medium text-slate-400">days</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">Keep completing daily tasks</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="glass-panel rounded-2xl p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-violet-400">
              Unlocked Vouchers
            </span>
            <Ticket className="h-4 w-4 text-violet-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold tabular-nums">
            {loading ? '—' : overview?.unlockedVouchers.length ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-400">Stored in your voucher wallet</p>
        </motion.div>
      </div>

      {/* Next Voucher Progress + Earning Rules */}
      {overview && (
        <div className="grid gap-4 lg:grid-cols-12">
          {nextVoucher && (
            <div className="glass-panel rounded-2xl p-5 lg:col-span-7 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                    Next Unlock Milestone
                  </p>
                  <h2 className="mt-0.5 text-base font-semibold">
                    {nextVoucher.title} ({nextVoucher.valueLabel})
                  </h2>
                </div>
                <span className="rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300 tabular-nums">
                  {overview.creditsBalance} / {nextVoucher.costCredits} pts
                </span>
              </div>
              <div className="mt-4">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-violet-500 transition-all duration-500"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((overview.creditsBalance / nextVoucher.costCredits) * 100),
                      )}%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  {overview.creditsBalance >= nextVoucher.costCredits
                    ? 'You have enough credits to unlock this voucher right now!'
                    : `Earn ${nextVoucher.costCredits - overview.creditsBalance} more credits to unlock ${nextVoucher.brand}.`}
                </p>
              </div>
            </div>
          )}

          <div className="glass-panel rounded-2xl p-5 lg:col-span-5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>How Credits Are Calculated</span>
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 flex justify-between">
                <span className="text-slate-300">Urgent Task</span>
                <span className="font-bold text-rose-300 tabular-nums">+{overview.priorityRates.urgent} pts</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 flex justify-between">
                <span className="text-slate-300">High Task</span>
                <span className="font-bold text-amber-300 tabular-nums">+{overview.priorityRates.high} pts</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 flex justify-between">
                <span className="text-slate-300">Medium Task</span>
                <span className="font-bold text-blue-300 tabular-nums">+{overview.priorityRates.medium} pts</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 flex justify-between">
                <span className="text-slate-300">Focus / Low</span>
                <span className="font-bold text-emerald-300 tabular-nums">+15–45 pts</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Newly Unlocked Banner */}
      {newlyUnlocked && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass-panel rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-500/20 p-3 text-emerald-300">
              <Gift className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Voucher Unlocked Successfully
              </p>
              <h3 className="text-lg font-bold text-white">
                {newlyUnlocked.title} — {newlyUnlocked.value_label}
              </h3>
              <p className="text-xs text-slate-300">
                Promo Code:{' '}
                <code className="rounded bg-black/40 px-2 py-0.5 font-mono font-bold text-emerald-200">
                  {newlyUnlocked.promo_code}
                </code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void copyCode(newlyUnlocked)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            {copiedId === newlyUnlocked.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>{copiedId === newlyUnlocked.id ? 'Copied' : 'Copy Code'}</span>
          </button>
        </motion.div>
      )}

      {/* Voucher Marketplace */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Award className="h-5 w-5 text-amber-400" />
            <span>Redeemable Vouchers</span>
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  categoryFilter === cat
                    ? 'border-amber-500/50 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-slate-400">Loading voucher catalog...</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {filteredCatalog.map((item) => {
              const balance = overview?.creditsBalance ?? 0;
              const canRedeem = balance >= item.costCredits;
              const pct = Math.min(100, Math.round((balance / item.costCredits) * 100));

              return (
                <article
                  key={item.id}
                  className={`glass-elevated flex flex-col justify-between rounded-2xl border bg-gradient-to-br p-5 transition hover:-translate-y-0.5 ${item.accent}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-white/15 bg-black/30 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-200">
                        {item.category}
                      </span>
                      {item.badge && (
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                          {item.badge}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 text-base font-bold text-slate-100">{item.title}</h3>
                    <p className="text-xs font-medium text-blue-300">
                      {item.brand} • {item.valueLabel}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300/90">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-5 space-y-3 border-t border-white/10 pt-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Cost</span>
                      <span className="font-bold text-amber-300 tabular-nums">
                        {item.costCredits} credits
                      </span>
                    </div>

                    {!canRedeem && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/30">
                        <div
                          className="h-full rounded-full bg-amber-400/70"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={!canRedeem || redeemingId === item.id}
                      onClick={() => void handleRedeem(item)}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl py-2 text-xs font-bold transition ${
                        canRedeem
                          ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-lg hover:brightness-110'
                          : 'border border-white/10 bg-black/25 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      <span>
                        {redeemingId === item.id
                          ? 'Unlocking...'
                          : canRedeem
                            ? 'Unlock Voucher'
                            : `Need ${item.costCredits - balance} more pts`}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Unlocked Vouchers Wallet + Credit Ledger */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Wallet */}
        <section className="glass-panel rounded-2xl p-6 lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="text-base font-bold">My Unlocked Vouchers</h2>
            <span className="text-xs text-slate-400">
              {overview?.unlockedVouchers.length ?? 0} total
            </span>
          </div>

          {!overview || overview.unlockedVouchers.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              No vouchers unlocked yet. Complete tasks to earn credits and unlock your first reward!
            </p>
          ) : (
            <ul className="space-y-3">
              {overview.unlockedVouchers.map((v) => (
                <li
                  key={v.id}
                  className="rounded-xl border border-white/10 bg-black/25 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className={`text-sm font-semibold ${v.redeemed_used ? 'line-through text-slate-400' : 'text-slate-100'}`}>
                        {v.title}
                      </p>
                      <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-medium text-violet-300">
                        {v.value_label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{v.brand}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <code className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
                        {v.promo_code}
                      </code>
                      <button
                        type="button"
                        onClick={() => void copyCode(v)}
                        className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10"
                        title="Copy promo code"
                      >
                        {copiedId === v.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleToggleUsed(v)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                      v.redeemed_used
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{v.redeemed_used ? 'Used' : 'Mark Used'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Credit Transactions Ledger */}
        <section className="glass-panel rounded-2xl p-6 lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="text-base font-bold">Credit History Ledger</h2>
            <span className="text-xs text-slate-400">Recent activity</span>
          </div>

          {!overview || overview.transactions.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">No credit transactions yet.</p>
          ) : (
            <ul className="divide-y divide-white/10 max-h-96 overflow-y-auto pr-1">
              {overview.transactions.map((tx) => (
                <li key={tx.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-100">{tx.description}</p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(tx.created_at).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-sm font-bold tabular-nums ${
                      tx.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} pts
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
