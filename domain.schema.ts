import { z } from 'zod';

export const PrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);
export type Priority = z.infer<typeof PrioritySchema>;

export const TaskStatusSchema = z.enum(['pending', 'in_progress', 'completed']);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const ReminderStatusSchema = z.enum(['upcoming', 'triggered', 'completed', 'dismissed']);
export type ReminderStatus = z.infer<typeof ReminderStatusSchema>;

export const NotificationChannelSchema = z.enum(['in_app', 'email', 'sms']);
export type NotificationChannel = z.infer<typeof NotificationChannelSchema>;

export const DeliveryStatusSchema = z.enum(['pending', 'sent', 'simulated', 'failed']);
export type DeliveryStatus = z.infer<typeof DeliveryStatusSchema>;

export const ThemeSchema = z.enum(['cosmic-dark', 'obsidian', 'slate-light']);
export type Theme = z.infer<typeof ThemeSchema>;

export const VoicePreferencesSchema = z.object({
  ttsEnabled: z.boolean().default(true),
  speechRate: z.number().min(0.5).max(2).default(1),
  speechPitch: z.number().min(0.5).max(2).default(1),
  speechVolume: z.number().min(0).max(1).default(1),
  voiceName: z.string().max(120).default(''),
  sttLang: z.string().max(20).default('en-US'),
});
export type VoicePreferences = z.infer<typeof VoicePreferencesSchema>;

export const AiPreferencesSchema = z.object({
  responseStyle: z.enum(['concise', 'balanced', 'detailed']).default('balanced'),
  confirmNonDestructive: z.boolean().default(true),
});
export type AiPreferences = z.infer<typeof AiPreferencesSchema>;

export const NotificationPreferencesSchema = z.object({
  phoneNumber: z.string().trim().max(32).default(''),
  emailNotifications: z.boolean().default(true),
  smsNotifications: z.boolean().default(false),
  defaultChannels: z.array(NotificationChannelSchema).min(1).default(['in_app', 'email']),
});
export type NotificationPreferences = z.infer<typeof NotificationPreferencesSchema>;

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

export interface ConversationContextState {
  lastCreatedTaskId?: string;
  lastReferencedTaskIds?: string[];
  lastCreatedNoteId?: string;
  lastCreatedReminderId?: string;
  lastIntent?: string;
  pendingClarification?: {
    intent: string;
    partialData: Record<string, unknown>;
    missingFields: string[];
  };
}

export interface ConversationRecord {
  id: string;
  user_id: string;
  title: string;
  context_state: ConversationContextState;
  created_at: string;
  updated_at: string;
}

export interface MessageRecord {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  structured_payload?: unknown;
  created_at: string;
}
