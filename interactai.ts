export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'pending' | 'in_progress' | 'completed';
export type ReminderStatus = 'upcoming' | 'triggered' | 'completed' | 'dismissed';
export type NotificationChannel = 'in_app' | 'email' | 'sms';
export type DeliveryStatus = 'pending' | 'sent' | 'simulated' | 'failed';
export type Theme = 'cosmic-dark' | 'obsidian' | 'slate-light';

export interface VoicePreferences {
  ttsEnabled: boolean;
  speechRate: number;
  speechPitch: number;
  /** 0..1 – older profiles may not have it; treat missing as 1. */
  speechVolume?: number;
  voiceName: string;
  sttLang: string;
}

export interface AiPreferences {
  responseStyle: 'concise' | 'balanced' | 'detailed';
  confirmNonDestructive: boolean;
}

export interface NotificationPreferences {
  phoneNumber: string;
  emailNotifications: boolean;
  smsNotifications: boolean;
  defaultChannels: NotificationChannel[];
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  timezone: string;
  theme: Theme;
  credits_balance: number;
  lifetime_credits: number;
  streak_count: number;
  last_activity_date: string | null;
  voice_preferences: VoicePreferences;
  ai_preferences: AiPreferences;
  notification_preferences: NotificationPreferences;
  created_at: string;
  updated_at: string;
}

export interface TaskRecord {
  id: string;
  user_id: string;
  title: string;
  description: string;
  priority: Priority;
  status: TaskStatus;
  due_date: string | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
  credits_value: number;
  credits_awarded: boolean;
  created_at: string;
  updated_at: string;
}

export interface NoteRecord {
  id: string;
  user_id: string;
  title: string;
  content: string;
  category: string;
  created_at: string;
  updated_at: string;
}

export interface ReminderRecord {
  id: string;
  user_id: string;
  title: string;
  reminder_datetime: string;
  status: ReminderStatus;
  channels: NotificationChannel[];
  recipient_email: string | null;
  recipient_phone: string | null;
  dispatched_at: string | null;
  delivery_status: DeliveryStatus;
  created_at: string;
  updated_at: string;
}

export interface CreditTransactionRecord {
  id: string;
  user_id: string;
  amount: number;
  type: 'earn' | 'redeem' | 'bonus';
  source: string;
  description: string;
  created_at: string;
}

export interface VoucherCatalogItem {
  id: string;
  title: string;
  brand: string;
  category: 'Food & Café' | 'Developer' | 'Productivity' | 'Learning' | 'Impact' | 'Lifestyle';
  valueLabel: string;
  description: string;
  costCredits: number;
  accent: string;
  badge?: string;
}

export interface UnlockedVoucherRecord {
  id: string;
  user_id: string;
  voucher_id: string;
  title: string;
  brand: string;
  category: string;
  value_label: string;
  cost_credits: number;
  promo_code: string;
  redeemed_used: boolean;
  unlocked_at: string;
}

export interface NotificationLogRecord {
  id: string;
  user_id: string;
  reminder_id: string | null;
  channel: NotificationChannel;
  recipient: string;
  subject: string;
  body: string;
  provider: 'twilio' | 'resend' | 'sendgrid' | 'webhook' | 'demo_simulator' | 'in_app';
  status: 'sent' | 'simulated' | 'failed';
  error_message: string | null;
  created_at: string;
}

export interface RewardsOverview {
  creditsBalance: number;
  lifetimeCredits: number;
  streakCount: number;
  completedTasksCount: number;
  potentialPendingCredits: number;
  priorityRates: Record<Priority, number>;
  catalog: VoucherCatalogItem[];
  unlockedVouchers: UnlockedVoucherRecord[];
  transactions: CreditTransactionRecord[];
}

export interface ConversationRecord {
  id: string;
  user_id: string;
  title: string;
  context_state: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export type UiComponentType =
  | 'text_card'
  | 'task_card'
  | 'task_list'
  | 'daily_planner'
  | 'input_form'
  | 'date_picker'
  | 'calendar_view'
  | 'table'
  | 'confirmation_dialog'
  | 'progress_indicator'
  | 'reminder_card'
  | 'note_card'
  | 'summary_card'
  | 'action_buttons'
  | 'rewards_card';

export type ApprovedActionName =
  | 'create_task'
  | 'create_tasks_batch'
  | 'update_task'
  | 'delete_task'
  | 'list_tasks'
  | 'create_note'
  | 'update_note'
  | 'delete_note'
  | 'search_notes'
  | 'create_reminder'
  | 'update_reminder'
  | 'delete_reminder'
  | 'update_user_preferences'
  | 'redeem_voucher'
  | 'get_rewards_summary';

export interface DynamicUiPayload {
  type: UiComponentType;
  title: string;
  subtitle?: string;
  data: Record<string, unknown>;
}

export interface AiActionPayload {
  name: ApprovedActionName;
  arguments: Record<string, unknown>;
}

export interface AiStructuredResponse {
  response_type: 'informational' | 'clarification' | 'proposal' | 'completed';
  message: string;
  intent: string;
  status: 'ready' | 'needs_clarification' | 'requires_confirmation' | 'executed' | 'error';
  ui?: DynamicUiPayload;
  action?: AiActionPayload;
  requires_confirmation: boolean;
  missing_fields?: string[];
  clarification_questions?: string[];
  suggested_followups?: string[];
  engine?: 'gemini' | 'local_demo_nlp';
}

export interface MessageRecord {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  structured_payload?: AiStructuredResponse;
  created_at: string;
}

export interface SystemStatus {
  status: string;
  mode: 'live' | 'hybrid' | 'demo';
  geminiConfigured: boolean;
  supabaseConfigured: boolean;
  smsConfigured?: boolean;
  emailConfigured?: boolean;
  geminiModel: string | null;
}

export interface DashboardOverview {
  profile: UserProfile;
  stats: {
    tasks: {
      total: number;
      pending: number;
      inProgress: number;
      completed: number;
    };
    priorityBreakdown: {
      urgent: number;
      high: number;
      medium: number;
      low: number;
    };
    notesCount: number;
    upcomingRemindersCount: number;
    conversationsCount: number;
    creditsBalance: number;
    lifetimeCredits: number;
    streakCount: number;
    unlockedVouchersCount: number;
    notificationsSentCount: number;
  };
  recentTasks: TaskRecord[];
  upcomingReminders: ReminderRecord[];
  recentNotes: NoteRecord[];
  recentConversations: ConversationRecord[];
  activity: Array<{
    id: string;
    kind: 'task' | 'note' | 'reminder';
    title: string;
    subtitle: string;
    timestamp: string;
  }>;
}
