import crypto from 'node:crypto';
import { HttpError } from '../../middleware/errorHandler.js';
import type {
  CreditTransactionRecord,
  Priority,
  ReminderRecord,
  TaskRecord,
  UnlockedVoucherRecord,
  UserProfile,
  VoucherCatalogItem,
} from '../../schemas/domain.schema.js';
import type { DataRepository } from '../storage/repository.types.js';

export const PRIORITY_CREDIT_VALUES: Record<Priority, number> = {
  low: 15,
  medium: 25,
  high: 45,
  urgent: 75,
};

export const VOUCHER_CATALOG: VoucherCatalogItem[] = [
  {
    id: 'coffee-brew',
    title: 'Artisan Café Credit',
    brand: 'Blue Tokai / Starbucks',
    category: 'Food & Café',
    valueLabel: '$5 / ₹250 Off',
    description: 'Fuel your next deep-work session with a complimentary handcrafted coffee.',
    costCredits: 75,
    accent: 'from-amber-500/20 to-orange-500/20 border-amber-500/35',
    badge: 'Popular',
  },
  {
    id: 'focus-audio',
    title: 'Focus Soundscapes Pro',
    brand: 'Brain.fm / Calm',
    category: 'Productivity',
    valueLabel: '1 Month Pass',
    description: 'Unlock science-backed binaural beats and distraction-free focus audio.',
    costCredits: 120,
    accent: 'from-cyan-500/20 to-blue-500/20 border-cyan-500/35',
  },
  {
    id: 'plant-forest',
    title: 'Verified Climate Impact',
    brand: 'OneTreePlanted',
    category: 'Impact',
    valueLabel: '5 Trees Planted',
    description: 'Convert your productivity milestones into 5 verified reforestation trees.',
    costCredits: 150,
    accent: 'from-emerald-500/20 to-teal-500/20 border-emerald-500/35',
    badge: 'Eco',
  },
  {
    id: 'cloud-dev',
    title: 'Cloud Compute Credits',
    brand: 'Vercel / DigitalOcean',
    category: 'Developer',
    valueLabel: '$15 Dev Credit',
    description: 'Deploy side projects, serverless APIs, and databases with bonus cloud credits.',
    costCredits: 200,
    accent: 'from-blue-500/20 to-indigo-500/20 border-blue-500/35',
    badge: 'Dev Favorite',
  },
  {
    id: 'ebook-bundle',
    title: 'System Design & AI Pack',
    brand: 'O’Reilly / Pragmatic',
    category: 'Learning',
    valueLabel: '3 Digital Books',
    description: 'Curated e-book bundle on distributed systems, algorithms, and applied AI.',
    costCredits: 250,
    accent: 'from-violet-500/20 to-purple-500/20 border-violet-500/35',
  },
  {
    id: 'food-express',
    title: 'Express Meal Delivery',
    brand: 'Swiggy / Uber Eats',
    category: 'Food & Café',
    valueLabel: '$10 / ₹500 Off',
    description: 'Treat yourself after crushing a high-priority sprint or hackathon deadline.',
    costCredits: 350,
    accent: 'from-rose-500/20 to-amber-500/20 border-rose-500/35',
  },
  {
    id: 'ai-pro-pass',
    title: 'InteractAI Pro Workspace',
    brand: 'InteractAI Labs',
    category: 'Productivity',
    valueLabel: '30-Day Pro Tier',
    description: 'Priority Gemini orchestration, unlimited voice automation, and SMS alerts.',
    costCredits: 450,
    accent: 'from-indigo-500/20 to-fuchsia-500/20 border-indigo-500/35',
    badge: 'Exclusive',
  },
  {
    id: 'mech-kit',
    title: 'Builder Desk & Merch Kit',
    brand: 'Keychron / GitHub Gear',
    category: 'Lifestyle',
    valueLabel: '$25 Gear Voucher',
    description: 'Redeem toward mechanical keyboard accessories, apparel, or desk mats.',
    costCredits: 600,
    accent: 'from-slate-500/20 to-zinc-500/20 border-slate-400/35',
  },
];

export function calculateTaskCredits(priority: Priority): number {
  return PRIORITY_CREDIT_VALUES[priority] ?? 25;
}

function generatePromoCode(brand: string): string {
  const prefix = brand
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase() || 'IAI';
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `IAI-${prefix}-${rand.slice(0, 4)}-${rand.slice(4, 8)}`;
}

async function applyCreditDelta(
  repo: DataRepository,
  userId: string,
  delta: number,
  type: CreditTransactionRecord['type'],
  source: string,
  description: string,
): Promise<{ profile: UserProfile; transaction: CreditTransactionRecord }> {
  const profile = await repo.getProfile(userId);
  if (!profile) {
    throw new HttpError(404, 'User profile not found.');
  }

  const today = new Date().toISOString().slice(0, 10);
  let nextStreak = profile.streak_count ?? 1;

  if (delta > 0 && profile.last_activity_date !== today) {
    if (profile.last_activity_date) {
      const prevMs = new Date(`${profile.last_activity_date}T00:00:00Z`).getTime();
      const todayMs = new Date(`${today}T00:00:00Z`).getTime();
      const diffDays = Math.round((todayMs - prevMs) / 86_400_000);
      nextStreak = diffDays === 1 ? nextStreak + 1 : 1;
    } else {
      nextStreak = 1;
    }
  }

  const nextBalance = Math.max(0, (profile.credits_balance ?? 0) + delta);
  const nextLifetime =
    delta > 0 ? (profile.lifetime_credits ?? 0) + delta : (profile.lifetime_credits ?? 0);

  const updatedProfile = await repo.updateProfile(userId, {
    credits_balance: nextBalance,
    lifetime_credits: nextLifetime,
    streak_count: nextStreak,
    last_activity_date: delta > 0 ? today : profile.last_activity_date,
  });

  const transaction = await repo.addCreditTransaction(userId, {
    amount: delta,
    type,
    source,
    description,
  });

  return { profile: updatedProfile, transaction };
}

export async function awardCreditsForTaskCompletion(
  repo: DataRepository,
  userId: string,
  task: TaskRecord,
): Promise<{ awarded: number; newBalance: number; streakCount: number }> {
  if (task.credits_awarded) {
    const profile = await repo.getProfile(userId);
    return {
      awarded: 0,
      newBalance: profile?.credits_balance ?? 0,
      streakCount: profile?.streak_count ?? 1,
    };
  }

  const amount = task.credits_value || calculateTaskCredits(task.priority);
  await repo.updateTask(userId, task.id, {
    credits_awarded: true,
    credits_value: amount,
  });

  const { profile } = await applyCreditDelta(
    repo,
    userId,
    amount,
    'earn',
    'task_completed',
    `Completed "${task.title}" (${task.priority} priority)`,
  );

  return {
    awarded: amount,
    newBalance: profile.credits_balance,
    streakCount: profile.streak_count,
  };
}

export async function awardCreditsForReminderCompletion(
  repo: DataRepository,
  userId: string,
  reminder: ReminderRecord,
): Promise<{ awarded: number; newBalance: number }> {
  const existingTx = await repo.listCreditTransactions(userId);
  const alreadyAwarded = existingTx.some(
    (tx) => tx.source === `reminder:${reminder.id}`,
  );
  if (alreadyAwarded) {
    const profile = await repo.getProfile(userId);
    return { awarded: 0, newBalance: profile?.credits_balance ?? 0 };
  }

  const amount = 10;
  const { profile } = await applyCreditDelta(
    repo,
    userId,
    amount,
    'earn',
    `reminder:${reminder.id}`,
    `Completed reminder "${reminder.title}"`,
  );
  return { awarded: amount, newBalance: profile.credits_balance };
}

export async function awardFocusSprintCredits(
  repo: DataRepository,
  userId: string,
  minutes: number,
  taskTitle?: string,
): Promise<{ awarded: number; newBalance: number; transaction: CreditTransactionRecord }> {
  const clampedMinutes = Math.min(120, Math.max(1, Math.round(minutes)));
  const amount = Math.max(15, clampedMinutes);
  const label = taskTitle ? `Focus Sprint (${clampedMinutes}m) on "${taskTitle}"` : `Focus Sprint (${clampedMinutes}m)`;
  const { profile, transaction } = await applyCreditDelta(
    repo,
    userId,
    amount,
    'bonus',
    'focus_sprint',
    label,
  );
  return { awarded: amount, newBalance: profile.credits_balance, transaction };
}

export async function redeemVoucherById(
  repo: DataRepository,
  userId: string,
  voucherId: string,
): Promise<{
  voucher: UnlockedVoucherRecord;
  newBalance: number;
  transaction: CreditTransactionRecord;
}> {
  const item = VOUCHER_CATALOG.find((v) => v.id === voucherId);
  if (!item) {
    throw new HttpError(404, 'Selected voucher was not found in the catalog.', 'VOUCHER_NOT_FOUND');
  }

  const profile = await repo.getProfile(userId);
  if (!profile) {
    throw new HttpError(404, 'User profile not found.');
  }

  const currentBalance = profile.credits_balance ?? 0;
  if (currentBalance < item.costCredits) {
    throw new HttpError(
      400,
      `You need ${item.costCredits - currentBalance} more credits to unlock "${item.title}".`,
      'INSUFFICIENT_CREDITS',
    );
  }

  const promoCode = generatePromoCode(item.brand);
  const { profile: updatedProfile, transaction } = await applyCreditDelta(
    repo,
    userId,
    -item.costCredits,
    'redeem',
    `voucher:${item.id}`,
    `Unlocked ${item.title} (${item.valueLabel})`,
  );

  const voucher = await repo.createUnlockedVoucher(userId, {
    voucher_id: item.id,
    title: item.title,
    brand: item.brand,
    category: item.category,
    value_label: item.valueLabel,
    cost_credits: item.costCredits,
    promo_code: promoCode,
  });

  return {
    voucher,
    newBalance: updatedProfile.credits_balance,
    transaction,
  };
}

export async function getRewardsOverview(repo: DataRepository, userId: string) {
  const [profile, transactions, unlockedVouchers, tasks] = await Promise.all([
    repo.getProfile(userId),
    repo.listCreditTransactions(userId),
    repo.listUnlockedVouchers(userId),
    repo.listTasks(userId),
  ]);

  if (!profile) {
    throw new HttpError(404, 'User profile not found.');
  }

  const completedTasks = tasks.filter((t) => t.status === 'completed').length;
  const potentialPendingCredits = tasks
    .filter((t) => t.status !== 'completed' && !t.credits_awarded)
    .reduce((sum, t) => sum + (t.credits_value || calculateTaskCredits(t.priority)), 0);

  return {
    creditsBalance: profile.credits_balance ?? 0,
    lifetimeCredits: profile.lifetime_credits ?? 0,
    streakCount: profile.streak_count ?? 1,
    completedTasksCount: completedTasks,
    potentialPendingCredits,
    priorityRates: PRIORITY_CREDIT_VALUES,
    catalog: VOUCHER_CATALOG,
    unlockedVouchers,
    transactions: transactions.slice(0, 30),
  };
}
