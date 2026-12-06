import type {
  ConversationContextState,
  ConversationRecord,
  CreditTransactionRecord,
  DeliveryStatus,
  MessageRecord,
  NoteRecord,
  NotificationChannel,
  NotificationLogRecord,
  Priority,
  ReminderRecord,
  ReminderStatus,
  TaskRecord,
  TaskStatus,
  UnlockedVoucherRecord,
  UserProfile,
} from '../../schemas/domain.schema.js';

export interface CreateTaskInput {
  title: string;
  description?: string;
  priority?: Priority;
  status?: TaskStatus;
  due_date?: string | null;
  scheduled_start?: string | null;
  scheduled_end?: string | null;
  credits_value?: number;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  priority?: Priority;
  status?: TaskStatus;
  due_date?: string | null;
  scheduled_start?: string | null;
  scheduled_end?: string | null;
  credits_value?: number;
  credits_awarded?: boolean;
}

export interface TaskFilter {
  status?: TaskStatus;
  priority?: Priority;
  search?: string;
}

export interface CreateNoteInput {
  title: string;
  content: string;
  category?: string;
}

export interface UpdateNoteInput {
  title?: string;
  content?: string;
  category?: string;
}

export interface NoteFilter {
  query?: string;
  category?: string;
}

export interface CreateReminderInput {
  title: string;
  reminder_datetime: string;
  status?: ReminderStatus;
  channels?: NotificationChannel[];
  recipient_email?: string | null;
  recipient_phone?: string | null;
}

export interface UpdateReminderInput {
  title?: string;
  reminder_datetime?: string;
  status?: ReminderStatus;
  channels?: NotificationChannel[];
  recipient_email?: string | null;
  recipient_phone?: string | null;
  dispatched_at?: string | null;
  delivery_status?: DeliveryStatus;
}

export interface UpdateProfileInput {
  full_name?: string;
  avatar_url?: string | null;
  timezone?: string;
  theme?: UserProfile['theme'];
  credits_balance?: number;
  lifetime_credits?: number;
  streak_count?: number;
  last_activity_date?: string | null;
  voice_preferences?: Partial<UserProfile['voice_preferences']>;
  ai_preferences?: Partial<UserProfile['ai_preferences']>;
  notification_preferences?: Partial<UserProfile['notification_preferences']>;
}

export interface CreateCreditTransactionInput {
  amount: number;
  type: 'earn' | 'redeem' | 'bonus';
  source: string;
  description: string;
}

export interface CreateUnlockedVoucherInput {
  voucher_id: string;
  title: string;
  brand: string;
  category: string;
  value_label: string;
  cost_credits: number;
  promo_code: string;
}

export interface CreateNotificationLogInput {
  reminder_id?: string | null;
  channel: NotificationChannel;
  recipient: string;
  subject: string;
  body: string;
  provider: NotificationLogRecord['provider'];
  status: NotificationLogRecord['status'];
  error_message?: string | null;
}

export interface DataRepository {
  getProfile(userId: string): Promise<UserProfile | null>;
  updateProfile(userId: string, patch: UpdateProfileInput): Promise<UserProfile>;

  listTasks(userId: string, filter?: TaskFilter): Promise<TaskRecord[]>;
  getTaskById(userId: string, taskId: string): Promise<TaskRecord | null>;
  createTask(userId: string, input: CreateTaskInput): Promise<TaskRecord>;
  createTasksBatch(userId: string, inputs: CreateTaskInput[]): Promise<TaskRecord[]>;
  updateTask(userId: string, taskId: string, patch: UpdateTaskInput): Promise<TaskRecord | null>;
  deleteTask(userId: string, taskId: string): Promise<boolean>;

  listNotes(userId: string, filter?: NoteFilter): Promise<NoteRecord[]>;
  getNoteById(userId: string, noteId: string): Promise<NoteRecord | null>;
  createNote(userId: string, input: CreateNoteInput): Promise<NoteRecord>;
  updateNote(userId: string, noteId: string, patch: UpdateNoteInput): Promise<NoteRecord | null>;
  deleteNote(userId: string, noteId: string): Promise<boolean>;

  listReminders(userId: string): Promise<ReminderRecord[]>;
  getReminderById(userId: string, reminderId: string): Promise<ReminderRecord | null>;
  createReminder(userId: string, input: CreateReminderInput): Promise<ReminderRecord>;
  updateReminder(
    userId: string,
    reminderId: string,
    patch: UpdateReminderInput,
  ): Promise<ReminderRecord | null>;
  deleteReminder(userId: string, reminderId: string): Promise<boolean>;

  listCreditTransactions(userId: string): Promise<CreditTransactionRecord[]>;
  addCreditTransaction(userId: string, input: CreateCreditTransactionInput): Promise<CreditTransactionRecord>;

  listUnlockedVouchers(userId: string): Promise<UnlockedVoucherRecord[]>;
  createUnlockedVoucher(userId: string, input: CreateUnlockedVoucherInput): Promise<UnlockedVoucherRecord>;
  markVoucherUsed(userId: string, unlockedId: string, used: boolean): Promise<UnlockedVoucherRecord | null>;

  listNotificationLogs(userId: string): Promise<NotificationLogRecord[]>;
  addNotificationLog(userId: string, input: CreateNotificationLogInput): Promise<NotificationLogRecord>;

  listConversations(userId: string): Promise<ConversationRecord[]>;
  getConversation(userId: string, conversationId: string): Promise<ConversationRecord | null>;
  createConversation(userId: string, title?: string): Promise<ConversationRecord>;
  updateConversation(
    userId: string,
    conversationId: string,
    patch: { title?: string; context_state?: ConversationContextState },
  ): Promise<ConversationRecord | null>;
  deleteConversation(userId: string, conversationId: string): Promise<boolean>;

  listMessages(userId: string, conversationId: string): Promise<MessageRecord[]>;
  addMessage(
    userId: string,
    conversationId: string,
    msg: { role: MessageRecord['role']; content: string; structured_payload?: unknown },
  ): Promise<MessageRecord>;
  clearMessages(userId: string, conversationId: string): Promise<boolean>;
}
