import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config } from '../../config/env.js';
import type {
  ConversationContextState,
  ConversationRecord,
  CreditTransactionRecord,
  MessageRecord,
  NoteRecord,
  NotificationLogRecord,
  Priority,
  ReminderRecord,
  TaskRecord,
  UnlockedVoucherRecord,
  UserProfile,
} from '../../schemas/domain.schema.js';
import type {
  CreateCreditTransactionInput,
  CreateNoteInput,
  CreateNotificationLogInput,
  CreateReminderInput,
  CreateTaskInput,
  CreateUnlockedVoucherInput,
  DataRepository,
  NoteFilter,
  TaskFilter,
  UpdateNoteInput,
  UpdateProfileInput,
  UpdateReminderInput,
  UpdateTaskInput,
} from './repository.types.js';

const PRIORITY_CREDITS: Record<Priority, number> = {
  low: 15,
  medium: 25,
  high: 45,
  urgent: 75,
};

/**
 * Per-request user-scoped Supabase client enforcing Row Level Security (RLS) via the caller's JWT.
 */
export class SupabaseRepository implements DataRepository {
  private clientForToken(accessToken: string): SupabaseClient {
    return createClient(config.supabaseUrl, config.supabaseAnonKey, {
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  constructor(private readonly accessToken: string) {}

  private get db(): SupabaseClient {
    return this.clientForToken(this.accessToken);
  }

  async getProfile(userId: string): Promise<UserProfile | null> {
    const { data, error } = await this.db
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as UserProfile | null;
  }

  async updateProfile(userId: string, patch: UpdateProfileInput): Promise<UserProfile> {
    const existing = await this.getProfile(userId);
    const updatePayload: Record<string, unknown> = {};
    if (patch.full_name !== undefined) updatePayload.full_name = patch.full_name;
    if (patch.avatar_url !== undefined) updatePayload.avatar_url = patch.avatar_url;
    if (patch.timezone !== undefined) updatePayload.timezone = patch.timezone;
    if (patch.theme !== undefined) updatePayload.theme = patch.theme;
    if (patch.credits_balance !== undefined) updatePayload.credits_balance = patch.credits_balance;
    if (patch.lifetime_credits !== undefined) updatePayload.lifetime_credits = patch.lifetime_credits;
    if (patch.streak_count !== undefined) updatePayload.streak_count = patch.streak_count;
    if (patch.last_activity_date !== undefined) updatePayload.last_activity_date = patch.last_activity_date;
    if (patch.voice_preferences) {
      updatePayload.voice_preferences = {
        ...(existing?.voice_preferences ?? {}),
        ...patch.voice_preferences,
      };
    }
    if (patch.ai_preferences) {
      updatePayload.ai_preferences = {
        ...(existing?.ai_preferences ?? {}),
        ...patch.ai_preferences,
      };
    }
    if (patch.notification_preferences) {
      updatePayload.notification_preferences = {
        ...(existing?.notification_preferences ?? {}),
        ...patch.notification_preferences,
      };
    }

    const { data, error } = await this.db
      .from('profiles')
      .update(updatePayload)
      .eq('id', userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as UserProfile;
  }

  async listTasks(userId: string, filter?: TaskFilter): Promise<TaskRecord[]> {
    let query = this.db
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (filter?.status) query = query.eq('status', filter.status);
    if (filter?.priority) query = query.eq('priority', filter.priority);
    if (filter?.search) {
      const safe = filter.search.replace(/[%_]/g, '');
      query = query.or(`title.ilike.%${safe}%,description.ilike.%${safe}%`);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []) as TaskRecord[];
  }

  async getTaskById(userId: string, taskId: string): Promise<TaskRecord | null> {
    const { data, error } = await this.db
      .from('tasks')
      .select('*')
      .eq('id', taskId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as TaskRecord | null;
  }

  async createTask(userId: string, input: CreateTaskInput): Promise<TaskRecord> {
    const priority = input.priority ?? 'medium';
    const { data, error } = await this.db
      .from('tasks')
      .insert({
        user_id: userId,
        title: input.title,
        description: input.description ?? '',
        priority,
        status: input.status ?? 'pending',
        due_date: input.due_date ?? null,
        scheduled_start: input.scheduled_start ?? null,
        scheduled_end: input.scheduled_end ?? null,
        credits_value: input.credits_value ?? PRIORITY_CREDITS[priority],
        credits_awarded: false,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as TaskRecord;
  }

  async createTasksBatch(userId: string, inputs: CreateTaskInput[]): Promise<TaskRecord[]> {
    const rows = inputs.map((input) => {
      const priority = input.priority ?? 'medium';
      return {
        user_id: userId,
        title: input.title,
        description: input.description ?? '',
        priority,
        status: input.status ?? 'pending',
        due_date: input.due_date ?? null,
        scheduled_start: input.scheduled_start ?? null,
        scheduled_end: input.scheduled_end ?? null,
        credits_value: input.credits_value ?? PRIORITY_CREDITS[priority],
        credits_awarded: false,
      };
    });
    const { data, error } = await this.db.from('tasks').insert(rows).select('*');
    if (error) throw new Error(error.message);
    return (data ?? []) as TaskRecord[];
  }

  async updateTask(userId: string, taskId: string, patch: UpdateTaskInput): Promise<TaskRecord | null> {
    const { data, error } = await this.db
      .from('tasks')
      .update(patch)
      .eq('id', taskId)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as TaskRecord | null;
  }

  async deleteTask(userId: string, taskId: string): Promise<boolean> {
    const { data, error } = await this.db
      .from('tasks')
      .delete()
      .eq('id', taskId)
      .eq('user_id', userId)
      .select('id');
    if (error) throw new Error(error.message);
    return Array.isArray(data) && data.length > 0;
  }

  async listNotes(userId: string, filter?: NoteFilter): Promise<NoteRecord[]> {
    let query = this.db
      .from('notes')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (filter?.category && filter.category !== 'All') {
      query = query.eq('category', filter.category);
    }
    if (filter?.query) {
      const safe = filter.query.replace(/[%_]/g, '');
      query = query.or(`title.ilike.%${safe}%,content.ilike.%${safe}%,category.ilike.%${safe}%`);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []) as NoteRecord[];
  }

  async getNoteById(userId: string, noteId: string): Promise<NoteRecord | null> {
    const { data, error } = await this.db
      .from('notes')
      .select('*')
      .eq('id', noteId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as NoteRecord | null;
  }

  async createNote(userId: string, input: CreateNoteInput): Promise<NoteRecord> {
    const { data, error } = await this.db
      .from('notes')
      .insert({
        user_id: userId,
        title: input.title,
        content: input.content,
        category: input.category ?? 'General',
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as NoteRecord;
  }

  async updateNote(userId: string, noteId: string, patch: UpdateNoteInput): Promise<NoteRecord | null> {
    const { data, error } = await this.db
      .from('notes')
      .update(patch)
      .eq('id', noteId)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as NoteRecord | null;
  }

  async deleteNote(userId: string, noteId: string): Promise<boolean> {
    const { data, error } = await this.db
      .from('notes')
      .delete()
      .eq('id', noteId)
      .eq('user_id', userId)
      .select('id');
    if (error) throw new Error(error.message);
    return Array.isArray(data) && data.length > 0;
  }

  async listReminders(userId: string): Promise<ReminderRecord[]> {
    const { data, error } = await this.db
      .from('reminders')
      .select('*')
      .eq('user_id', userId)
      .order('reminder_datetime', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as ReminderRecord[];
  }

  async getReminderById(userId: string, reminderId: string): Promise<ReminderRecord | null> {
    const { data, error } = await this.db
      .from('reminders')
      .select('*')
      .eq('id', reminderId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as ReminderRecord | null;
  }

  async createReminder(userId: string, input: CreateReminderInput): Promise<ReminderRecord> {
    const { data, error } = await this.db
      .from('reminders')
      .insert({
        user_id: userId,
        title: input.title,
        reminder_datetime: input.reminder_datetime,
        status: input.status ?? 'upcoming',
        channels: input.channels ?? ['in_app'],
        recipient_email: input.recipient_email ?? null,
        recipient_phone: input.recipient_phone ?? null,
        delivery_status: 'pending',
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as ReminderRecord;
  }

  async updateReminder(
    userId: string,
    reminderId: string,
    patch: UpdateReminderInput,
  ): Promise<ReminderRecord | null> {
    const { data, error } = await this.db
      .from('reminders')
      .update(patch)
      .eq('id', reminderId)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as ReminderRecord | null;
  }

  async deleteReminder(userId: string, reminderId: string): Promise<boolean> {
    const { data, error } = await this.db
      .from('reminders')
      .delete()
      .eq('id', reminderId)
      .eq('user_id', userId)
      .select('id');
    if (error) throw new Error(error.message);
    return Array.isArray(data) && data.length > 0;
  }

  async listCreditTransactions(userId: string): Promise<CreditTransactionRecord[]> {
    const { data, error } = await this.db
      .from('credit_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as CreditTransactionRecord[];
  }

  async addCreditTransaction(
    userId: string,
    input: CreateCreditTransactionInput,
  ): Promise<CreditTransactionRecord> {
    const { data, error } = await this.db
      .from('credit_transactions')
      .insert({ user_id: userId, ...input })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as CreditTransactionRecord;
  }

  async listUnlockedVouchers(userId: string): Promise<UnlockedVoucherRecord[]> {
    const { data, error } = await this.db
      .from('unlocked_vouchers')
      .select('*')
      .eq('user_id', userId)
      .order('unlocked_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as UnlockedVoucherRecord[];
  }

  async createUnlockedVoucher(
    userId: string,
    input: CreateUnlockedVoucherInput,
  ): Promise<UnlockedVoucherRecord> {
    const { data, error } = await this.db
      .from('unlocked_vouchers')
      .insert({ user_id: userId, ...input })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as UnlockedVoucherRecord;
  }

  async markVoucherUsed(
    userId: string,
    unlockedId: string,
    used: boolean,
  ): Promise<UnlockedVoucherRecord | null> {
    const { data, error } = await this.db
      .from('unlocked_vouchers')
      .update({ redeemed_used: used })
      .eq('id', unlockedId)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as UnlockedVoucherRecord | null;
  }

  async listNotificationLogs(userId: string): Promise<NotificationLogRecord[]> {
    const { data, error } = await this.db
      .from('notification_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as NotificationLogRecord[];
  }

  async addNotificationLog(
    userId: string,
    input: CreateNotificationLogInput,
  ): Promise<NotificationLogRecord> {
    const { data, error } = await this.db
      .from('notification_logs')
      .insert({ user_id: userId, ...input })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as NotificationLogRecord;
  }

  async listConversations(userId: string): Promise<ConversationRecord[]> {
    const { data, error } = await this.db
      .from('conversations')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as ConversationRecord[];
  }

  async getConversation(userId: string, conversationId: string): Promise<ConversationRecord | null> {
    const { data, error } = await this.db
      .from('conversations')
      .select('*')
      .eq('id', conversationId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as ConversationRecord | null;
  }

  async createConversation(userId: string, title = 'New Conversation'): Promise<ConversationRecord> {
    const { data, error } = await this.db
      .from('conversations')
      .insert({
        user_id: userId,
        title: title.trim() || 'New Conversation',
        context_state: {},
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as ConversationRecord;
  }

  async updateConversation(
    userId: string,
    conversationId: string,
    patch: { title?: string; context_state?: ConversationContextState },
  ): Promise<ConversationRecord | null> {
    const { data, error } = await this.db
      .from('conversations')
      .update(patch)
      .eq('id', conversationId)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as ConversationRecord | null;
  }

  async deleteConversation(userId: string, conversationId: string): Promise<boolean> {
    const { data, error } = await this.db
      .from('conversations')
      .delete()
      .eq('id', conversationId)
      .eq('user_id', userId)
      .select('id');
    if (error) throw new Error(error.message);
    return Array.isArray(data) && data.length > 0;
  }

  async listMessages(userId: string, conversationId: string): Promise<MessageRecord[]> {
    const conv = await this.getConversation(userId, conversationId);
    if (!conv) return [];
    const { data, error } = await this.db
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as MessageRecord[];
  }

  async addMessage(
    userId: string,
    conversationId: string,
    msg: { role: MessageRecord['role']; content: string; structured_payload?: unknown },
  ): Promise<MessageRecord> {
    const conv = await this.getConversation(userId, conversationId);
    if (!conv) throw new Error('Conversation not found.');
    const { data, error } = await this.db
      .from('messages')
      .insert({
        conversation_id: conversationId,
        role: msg.role,
        content: msg.content,
        structured_payload: msg.structured_payload ?? null,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    await this.db
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId)
      .eq('user_id', userId);
    return data as MessageRecord;
  }

  async clearMessages(userId: string, conversationId: string): Promise<boolean> {
    const conv = await this.getConversation(userId, conversationId);
    if (!conv) return false;
    const { error } = await this.db
      .from('messages')
      .delete()
      .eq('conversation_id', conversationId);
    if (error) throw new Error(error.message);
    await this.updateConversation(userId, conversationId, { context_state: {} });
    return true;
  }
}
