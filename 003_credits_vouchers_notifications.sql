-- ============================================================================
-- InteractAI Migration 003: Credits, Voucher Rewards & Multi-Channel Reminders
-- ============================================================================

-- 1. Extend Profiles with Credits, Streak, and Notification Preferences
alter table public.profiles
  add column if not exists credits_balance integer not null default 50,
  add column if not exists lifetime_credits integer not null default 50,
  add column if not exists streak_count integer not null default 1,
  add column if not exists last_activity_date text,
  add column if not exists notification_preferences jsonb not null default '{"phoneNumber": "", "emailNotifications": true, "smsNotifications": false, "defaultChannels": ["in_app", "email"]}'::jsonb;

-- 2. Extend Tasks with Credit Value & Reward Tracking
alter table public.tasks
  add column if not exists credits_value integer not null default 25,
  add column if not exists credits_awarded boolean not null default false;

-- 3. Extend Reminders with SMS / Email Delivery Channels & Status
alter table public.reminders
  add column if not exists channels jsonb not null default '["in_app"]'::jsonb,
  add column if not exists recipient_email text,
  add column if not exists recipient_phone text,
  add column if not exists dispatched_at timestamptz,
  add column if not exists delivery_status text not null default 'pending'
    check (delivery_status in ('pending', 'sent', 'simulated', 'failed'));

-- 4. Credit Transactions Ledger
create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null,
  type text not null check (type in ('earn', 'redeem', 'bonus')),
  source text not null,
  description text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_credit_tx_user_created
  on public.credit_transactions(user_id, created_at desc);

alter table public.credit_transactions enable row level security;

create policy "Users can view own credit transactions"
  on public.credit_transactions for select
  using (auth.uid() = user_id);

create policy "Users can create own credit transactions"
  on public.credit_transactions for insert
  with check (auth.uid() = user_id);

-- 5. Unlocked Vouchers
create table if not exists public.unlocked_vouchers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  voucher_id text not null,
  title text not null,
  brand text not null,
  category text not null,
  value_label text not null,
  cost_credits integer not null,
  promo_code text not null,
  redeemed_used boolean not null default false,
  unlocked_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_unlocked_vouchers_user
  on public.unlocked_vouchers(user_id, unlocked_at desc);

alter table public.unlocked_vouchers enable row level security;

create policy "Users can view own unlocked vouchers"
  on public.unlocked_vouchers for select
  using (auth.uid() = user_id);

create policy "Users can create own unlocked vouchers"
  on public.unlocked_vouchers for insert
  with check (auth.uid() = user_id);

create policy "Users can update own unlocked vouchers"
  on public.unlocked_vouchers for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 6. Notification Delivery Logs (Email & SMS audit trail)
create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reminder_id uuid references public.reminders(id) on delete set null,
  channel text not null check (channel in ('in_app', 'email', 'sms')),
  recipient text not null,
  subject text not null default '',
  body text not null,
  provider text not null,
  status text not null check (status in ('sent', 'simulated', 'failed')),
  error_message text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_notification_logs_user
  on public.notification_logs(user_id, created_at desc);

alter table public.notification_logs enable row level security;

create policy "Users can view own notification logs"
  on public.notification_logs for select
  using (auth.uid() = user_id);

create policy "Users can create own notification logs"
  on public.notification_logs for insert
  with check (auth.uid() = user_id);
