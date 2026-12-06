import { z } from 'zod';
import {
  AiPreferencesSchema,
  NotificationChannelSchema,
  NotificationPreferencesSchema,
  PrioritySchema,
  ReminderStatusSchema,
  TaskStatusSchema,
  ThemeSchema,
  VoicePreferencesSchema,
} from './domain.schema.js';

// ============================================================================
// Approved UI Component Registry Schema
// ============================================================================
export const UiComponentTypeSchema = z.enum([
  'text_card',
  'task_card',
  'task_list',
  'daily_planner',
  'input_form',
  'date_picker',
  'calendar_view',
  'table',
  'confirmation_dialog',
  'progress_indicator',
  'reminder_card',
  'note_card',
  'summary_card',
  'action_buttons',
  'rewards_card',
]);
export type UiComponentType = z.infer<typeof UiComponentTypeSchema>;

export const DynamicUiSchema = z.object({
  type: UiComponentTypeSchema,
  title: z.string().min(1).max(180),
  subtitle: z.string().max(300).optional(),
  data: z.record(z.unknown()),
});
export type DynamicUiPayload = z.infer<typeof DynamicUiSchema>;

// ============================================================================
// Approved Server-Side Action Allowlist & Argument Schemas
// ============================================================================
export const ApprovedActionNameSchema = z.enum([
  'create_task',
  'create_tasks_batch',
  'update_task',
  'delete_task',
  'list_tasks',
  'create_note',
  'update_note',
  'delete_note',
  'search_notes',
  'create_reminder',
  'update_reminder',
  'delete_reminder',
  'update_user_preferences',
  'redeem_voucher',
  'get_rewards_summary',
]);
export type ApprovedActionName = z.infer<typeof ApprovedActionNameSchema>;

export const CreateTaskArgsSchema = z.object({
  title: z.string().trim().min(1).max(240),
  description: z.string().trim().max(2000).optional().default(''),
  priority: PrioritySchema.optional().default('medium'),
  status: TaskStatusSchema.optional().default('pending'),
  due_date: z.string().nullable().optional().default(null),
  scheduled_start: z.string().max(40).nullable().optional().default(null),
  scheduled_end: z.string().max(40).nullable().optional().default(null),
});

export const CreateTasksBatchArgsSchema = z.object({
  tasks: z.array(CreateTaskArgsSchema).min(1).max(25),
});

export const UpdateTaskArgsSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(240).optional(),
  description: z.string().trim().max(2000).optional(),
  priority: PrioritySchema.optional(),
  status: TaskStatusSchema.optional(),
  due_date: z.string().nullable().optional(),
  scheduled_start: z.string().max(40).nullable().optional(),
  scheduled_end: z.string().max(40).nullable().optional(),
});

export const DeleteByIdArgsSchema = z.object({
  id: z.string().min(1),
  title: z.string().optional(),
});

export const ListTasksArgsSchema = z.object({
  status: TaskStatusSchema.optional(),
  priority: PrioritySchema.optional(),
  search: z.string().max(120).optional(),
});

export const CreateNoteArgsSchema = z.object({
  title: z.string().trim().min(1).max(240),
  content: z.string().trim().max(15000).default(''),
  category: z.string().trim().min(1).max(60).optional().default('General'),
});

export const UpdateNoteArgsSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(240).optional(),
  content: z.string().trim().max(15000).optional(),
  category: z.string().trim().min(1).max(60).optional(),
});

export const SearchNotesArgsSchema = z.object({
  query: z.string().trim().max(120).optional().default(''),
  category: z.string().trim().max(60).optional(),
});

export const CreateReminderArgsSchema = z.object({
  title: z.string().trim().min(1).max(240),
  reminder_datetime: z.string().min(4),
  status: ReminderStatusSchema.optional().default('upcoming'),
  channels: z.array(NotificationChannelSchema).min(1).optional().default(['in_app']),
  recipient_email: z.string().trim().email().nullable().optional().default(null),
  recipient_phone: z.string().trim().max(32).nullable().optional().default(null),
});

export const UpdateReminderArgsSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(240).optional(),
  reminder_datetime: z.string().min(4).optional(),
  status: ReminderStatusSchema.optional(),
  channels: z.array(NotificationChannelSchema).min(1).optional(),
  recipient_email: z.string().trim().email().nullable().optional(),
  recipient_phone: z.string().trim().max(32).nullable().optional(),
});

export const UpdateUserPreferencesArgsSchema = z.object({
  full_name: z.string().trim().min(1).max(120).optional(),
  avatar_url: z.string().url().nullable().optional(),
  timezone: z.string().max(80).optional(),
  theme: ThemeSchema.optional(),
  voice_preferences: VoicePreferencesSchema.partial().optional(),
  ai_preferences: AiPreferencesSchema.partial().optional(),
  notification_preferences: NotificationPreferencesSchema.partial().optional(),
});

export const RedeemVoucherArgsSchema = z.object({
  voucherId: z.string().trim().min(1).max(80),
});

export const ActionPayloadSchema = z.object({
  name: ApprovedActionNameSchema,
  arguments: z.record(z.unknown()),
});

export const AiResponseTypeSchema = z.enum([
  'informational',
  'clarification',
  'proposal',
  'completed',
]);

export const AiResponseStatusSchema = z.enum([
  'ready',
  'needs_clarification',
  'requires_confirmation',
  'executed',
  'error',
]);

export const AiStructuredResponseSchema = z.object({
  response_type: AiResponseTypeSchema.default('informational'),
  message: z.string().min(1).max(6000),
  intent: z.string().min(1).max(100),
  status: AiResponseStatusSchema,
  ui: DynamicUiSchema.optional(),
  action: ActionPayloadSchema.optional(),
  requires_confirmation: z.boolean().default(false),
  missing_fields: z.array(z.string()).optional(),
  clarification_questions: z.array(z.string()).optional(),
  suggested_followups: z.array(z.string()).max(6).optional(),
  engine: z.enum(['gemini', 'local_demo_nlp']).optional(),
});

export type AiStructuredResponse = z.infer<typeof AiStructuredResponseSchema>;

export const DESTRUCTIVE_ACTIONS = new Set<ApprovedActionName>([
  'delete_task',
  'delete_note',
  'delete_reminder',
]);

export const CONSEQUENTIAL_ACTIONS = new Set<ApprovedActionName>([
  'create_task',
  'create_tasks_batch',
  'update_task',
  'delete_task',
  'create_note',
  'update_note',
  'delete_note',
  'create_reminder',
  'update_reminder',
  'delete_reminder',
  'update_user_preferences',
  'redeem_voucher',
]);
