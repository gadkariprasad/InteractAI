import crypto from 'node:crypto';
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
import { createDemoPersistence, type DemoPersistence } from './demoPersistence.js';

export const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';
export const DEMO_USER_EMAIL = 'demo@interactai.local';

export const PRIORITY_CREDITS: Record<Priority, number> = {
  low: 15,
  medium: 25,
  high: 45,
  urgent: 75,
};

interface DemoAccountRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
}

interface DemoSessionRecord {
  token: string;
  userId: string;
  createdAt: string;
}

interface DemoStoreShape {
  accounts: DemoAccountRecord[];
  sessions: DemoSessionRecord[];
  profiles: UserProfile[];
  tasks: TaskRecord[];
  notes: NoteRecord[];
  reminders: ReminderRecord[];
  creditTransactions: CreditTransactionRecord[];
  unlockedVouchers: UnlockedVoucherRecord[];
  notificationLogs: NotificationLogRecord[];
  conversations: ConversationRecord[];
  messages: MessageRecord[];
}

function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(`interactai_demo:${password}`).digest('hex');
}

function createSeedStore(): DemoStoreShape {
  const now = new Date();
  const isoNow = now.toISOString();
  const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString();
  const todayDate = isoNow.slice(0, 10);

  const demoProfile: UserProfile = {
    id: DEMO_USER_ID,
    full_name: 'Alex Morgan',
    email: DEMO_USER_EMAIL,
    avatar_url: null,
    timezone: 'Asia/Kolkata',
    theme: 'cosmic-dark',
    credits_balance: 140,
    lifetime_credits: 140,
    streak_count: 3,
    last_activity_date: todayDate,
    voice_preferences: {
      ttsEnabled: true,
      speechRate: 1.0,
      speechPitch: 1.0,
      speechVolume: 1.0,
      voiceName: '',
      sttLang: 'en-US',
    },
    ai_preferences: {
      responseStyle: 'balanced',
      confirmNonDestructive: true,
    },
    notification_preferences: {
      phoneNumber: '+91 98765 43210',
      emailNotifications: true,
      smsNotifications: true,
      defaultChannels: ['in_app', 'email', 'sms'],
    },
    created_at: isoNow,
    updated_at: isoNow,
  };

  const convId = '10000000-0000-4000-8000-000000000001';

  return {
    accounts: [
      {
        id: DEMO_USER_ID,
        email: DEMO_USER_EMAIL,
        passwordHash: hashPassword('demo1234'),
        fullName: 'Alex Morgan',
      },
    ],
    sessions: [],
    profiles: [demoProfile],
    tasks: [
      {
        id: '20000000-0000-4000-8000-000000000001',
        user_id: DEMO_USER_ID,
        title: 'Review InteractAI system architecture',
        description: 'Verify dynamic UI registry and action execution safeguards.',
        priority: 'medium',
        status: 'completed',
        due_date: `${todayDate}T10:00:00.000Z`,
        scheduled_start: '09:30',
        scheduled_end: '10:30',
        credits_value: 25,
        credits_awarded: true,
        created_at: isoNow,
        updated_at: isoNow,
      },
      {
        id: '20000000-0000-4000-8000-000000000002',
        user_id: DEMO_USER_ID,
        title: 'Finalize sprint demo checklist',
        description: 'Prepare live voice command walkthrough.',
        priority: 'high',
        status: 'pending',
        due_date: `${todayDate}T17:00:00.000Z`,
        scheduled_start: '16:00',
        scheduled_end: '17:00',
        credits_value: 45,
        credits_awarded: false,
        created_at: isoNow,
        updated_at: isoNow,
      },
    ],
    notes: [
      {
        id: '30000000-0000-4000-8000-000000000001',
        user_id: DEMO_USER_ID,
        title: 'InteractAI Architecture Notes',
        content:
          'InteractAI transforms natural-language intent into structured JSON UI components backed by a strict server-side action allowlist and RLS-protected storage.',
        category: 'Work',
        created_at: isoNow,
        updated_at: isoNow,
      },
      {
        id: '30000000-0000-4000-8000-000000000002',
        user_id: DEMO_USER_ID,
        title: 'Algorithms Study Focus',
        content:
          'Review dynamic programming, Dijkstra shortest path, and amortized analysis for upcoming assignments.',
        category: 'Study',
        created_at: isoNow,
        updated_at: isoNow,
      },
    ],
    reminders: [
      {
        id: '40000000-0000-4000-8000-000000000001',
        user_id: DEMO_USER_ID,
        title: 'Team standup & prototype review',
        reminder_datetime: inTwoHours,
        status: 'upcoming',
        channels: ['in_app', 'email', 'sms'],
        recipient_email: DEMO_USER_EMAIL,
        recipient_phone: '+91 98765 43210',
        dispatched_at: null,
        delivery_status: 'pending',
        created_at: isoNow,
        updated_at: isoNow,
      },
    ],
    creditTransactions: [
      {
        id: '60000000-0000-4000-8000-000000000001',
        user_id: DEMO_USER_ID,
        amount: 50,
        type: 'bonus',
        source: 'welcome_bonus',
        description: 'Welcome onboarding bonus',
        created_at: isoNow,
      },
      {
        id: '60000000-0000-4000-8000-000000000002',
        user_id: DEMO_USER_ID,
        amount: 25,
        type: 'earn',
        source: 'task_completed',
        description: 'Completed "Review InteractAI system architecture" (medium)',
        created_at: isoNow,
      },
      {
        id: '60000000-0000-4000-8000-000000000003',
        user_id: DEMO_USER_ID,
        amount: 65,
        type: 'bonus',
        source: 'streak_milestone',
        description: '3-day productivity streak milestone',
        created_at: isoNow,
      },
    ],
    unlockedVouchers: [],
    notificationLogs: [],
    conversations: [
      {
        id: convId,
        user_id: DEMO_USER_ID,
        title: 'Welcome Workspace',
        context_state: {},
        created_at: isoNow,
        updated_at: isoNow,
      },
    ],
    messages: [
      {
        id: '50000000-0000-4000-8000-000000000001',
        conversation_id: convId,
        role: 'assistant',
        content:
          'Welcome to InteractAI Workspace. Complete tasks to earn reward credits, unlock vouchers, and schedule reminders delivered via In-App, Email, and SMS.',
        structured_payload: {
          response_type: 'informational',
          message:
            'Welcome to InteractAI Workspace. Complete tasks to earn reward credits, unlock vouchers, and schedule reminders delivered via In-App, Email, and SMS.',
          intent: 'welcome',
          status: 'ready',
          requires_confirmation: false,
          engine: 'local_demo_nlp',
          ui: {
            type: 'summary_card',
            title: 'InteractAI Intelligence Ready',
            subtitle: 'Demo Mode (Local Store + Deterministic NLP)',
            data: {
              highlights: [
                'Multi-task planner generation with interactive priority & time editing',
                'Task completion credit engine & unlockable voucher marketplace',
                'Multi-channel reminders via In-App alerts, Email, and SMS dispatch',
              ],
              recommendation:
                'Try saying: "I have to complete my DSA assignment, revise mathematics and prepare for my hackathon presentation tomorrow."',
            },
          },
        },
        created_at: isoNow,
      },
    ],
  };
}

function normalizeStore(raw: Partial<DemoStoreShape>): DemoStoreShape {
  const seed = createSeedStore();
  const profiles = (raw.profiles ?? seed.profiles).map((p) => ({
    ...p,
    credits_balance: typeof p.credits_balance === 'number' ? p.credits_balance : 50,
    lifetime_credits: typeof p.lifetime_credits === 'number' ? p.lifetime_credits : 50,
    streak_count: typeof p.streak_count === 'number' ? p.streak_count : 1,
    last_activity_date: p.last_activity_date ?? null,
    notification_preferences: p.notification_preferences ?? {
      phoneNumber: '',
      emailNotifications: true,
      smsNotifications: false,
      defaultChannels: ['in_app', 'email'],
    },
  }));

  const tasks = (raw.tasks ?? seed.tasks).map((t) => ({
    ...t,
    credits_value: typeof t.credits_value === 'number' ? t.credits_value : PRIORITY_CREDITS[t.priority ?? 'medium'],
    credits_awarded: typeof t.credits_awarded === 'boolean' ? t.credits_awarded : t.status === 'completed',
  }));

  const reminders = (raw.reminders ?? seed.reminders).map((r) => ({
    ...r,
    channels: Array.isArray(r.channels) && r.channels.length > 0 ? r.channels : (['in_app'] as ReminderRecord['channels']),
    recipient_email: r.recipient_email ?? null,
    recipient_phone: r.recipient_phone ?? null,
    dispatched_at: r.dispatched_at ?? null,
    delivery_status: r.delivery_status ?? 'pending',
  }));

  return {
    accounts: raw.accounts ?? seed.accounts,
    sessions: raw.sessions ?? [],
    profiles,
    tasks,
    notes: raw.notes ?? seed.notes,
    reminders,
    creditTransactions: raw.creditTransactions ?? [],
    unlockedVouchers: raw.unlockedVouchers ?? [],
    notificationLogs: raw.notificationLogs ?? [],
    conversations: raw.conversations ?? seed.conversations,
    messages: raw.messages ?? seed.messages,
  };
}

const SHARED_CACHE_TTL_MS = 1500;

export class DemoRepository implements DataRepository {
  private readonly persistence: DemoPersistence;
  private writeQueue: Promise<void> = Promise.resolve();
  private cache: DemoStoreShape | null = null;
  private cacheLoadedAt = 0;

  constructor(baseDir = config.demoDataDir, persistence?: DemoPersistence) {
    this.persistence = persistence ?? createDemoPersistence(baseDir);
  }

  private async ensureLoaded(): Promise<DemoStoreShape> {
    const cacheIsFresh =
      this.cache !== null &&
      (!this.persistence.shared || Date.now() - this.cacheLoadedAt < SHARED_CACHE_TTL_MS);
    if (cacheIsFresh && this.cache) return this.cache;

    const raw = await this.persistence.load();
    let loaded: DemoStoreShape | null = null;
    if (raw) {
      try {
        loaded = normalizeStore(JSON.parse(raw) as Partial<DemoStoreShape>);
      } catch {
        loaded = null;
      }
    }
    if (loaded) {
      this.cache = loaded;
    } else {
      this.cache = createSeedStore();
      await this.persist(this.cache);
    }
    this.cacheLoadedAt = Date.now();
    return this.cache;
  }

  private async persist(store: DemoStoreShape): Promise<void> {
    const payload = JSON.stringify(store, null, 2);
    const run = this.writeQueue.then(() => this.persistence.save(payload));
    this.writeQueue = run.catch(() => undefined);
    await run;
    this.cacheLoadedAt = Date.now();
  }

  // ---- Demo Authentication Operations ----

  async demoQuickLogin(): Promise<{ token: string; user: UserProfile }> {
    const store = await this.ensureLoaded();
    let profile = store.profiles.find((p) => p.id === DEMO_USER_ID);
    if (!profile) {
      const seeded = createSeedStore();
      store.profiles.push(...seeded.profiles);
      profile = seeded.profiles[0]!;
    }
    const token = `demo_${crypto.randomUUID()}`;
    store.sessions.push({ token, userId: profile.id, createdAt: new Date().toISOString() });
    await this.persist(store);
    return { token, user: profile };
  }

  async demoSignUp(
    email: string,
    password: string,
    fullName: string,
    timezone = 'UTC',
  ): Promise<{ token: string; user: UserProfile }> {
    const store = await this.ensureLoaded();
    const normalizedEmail = email.trim().toLowerCase();
    if (store.accounts.some((a) => a.email === normalizedEmail)) {
      throw new Error('An account with this email already exists in Demo Mode.');
    }
    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const cleanName = fullName.trim() || normalizedEmail.split('@')[0] || 'User';

    store.accounts.push({
      id: userId,
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      fullName: cleanName,
    });

    const profile: UserProfile = {
      id: userId,
      full_name: cleanName,
      email: normalizedEmail,
      avatar_url: null,
      timezone,
      theme: 'cosmic-dark',
      credits_balance: 50,
      lifetime_credits: 50,
      streak_count: 1,
      last_activity_date: now.slice(0, 10),
      voice_preferences: {
        ttsEnabled: true,
        speechRate: 1.0,
        speechPitch: 1.0,
        speechVolume: 1.0,
        voiceName: '',
        sttLang: 'en-US',
      },
      ai_preferences: {
        responseStyle: 'balanced',
        confirmNonDestructive: true,
      },
      notification_preferences: {
        phoneNumber: '',
        emailNotifications: true,
        smsNotifications: false,
        defaultChannels: ['in_app', 'email'],
      },
      created_at: now,
      updated_at: now,
    };
    store.profiles.push(profile);
    store.creditTransactions.unshift({
      id: crypto.randomUUID(),
      user_id: userId,
      amount: 50,
      type: 'bonus',
      source: 'welcome_bonus',
      description: 'Welcome onboarding bonus',
      created_at: now,
    });

    const token = `demo_${crypto.randomUUID()}`;
    store.sessions.push({ token, userId, createdAt: now });
    await this.persist(store);
    return { token, user: profile };
  }

  async demoLogin(email: string, password: string): Promise<{ token: string; user: UserProfile }> {
    const store = await this.ensureLoaded();
    const normalizedEmail = email.trim().toLowerCase();
    const account = store.accounts.find((a) => a.email === normalizedEmail);
    if (!account || account.passwordHash !== hashPassword(password)) {
      throw new Error('Invalid email or password.');
    }
    const profile = store.profiles.find((p) => p.id === account.id);
    if (!profile) {
      throw new Error('User profile not found.');
    }
    const token = `demo_${crypto.randomUUID()}`;
    store.sessions.push({ token, userId: profile.id, createdAt: new Date().toISOString() });
    await this.persist(store);
    return { token, user: profile };
  }

  async demoResetPassword(email: string, newPassword: string): Promise<boolean> {
    const store = await this.ensureLoaded();
    const normalizedEmail = email.trim().toLowerCase();
    const account = store.accounts.find((a) => a.email === normalizedEmail);
    if (!account) return false;
    account.passwordHash = hashPassword(newPassword);
    await this.persist(store);
    return true;
  }

  async resolveDemoToken(token: string): Promise<UserProfile | null> {
    const store = await this.ensureLoaded();
    const session = store.sessions.find((s) => s.token === token);
    if (!session) return null;
    return store.profiles.find((p) => p.id === session.userId) ?? null;
  }

  async revokeDemoToken(token: string): Promise<void> {
    const store = await this.ensureLoaded();
    store.sessions = store.sessions.filter((s) => s.token !== token);
    await this.persist(store);
  }

  // ---- Profiles ----

  async getProfile(userId: string): Promise<UserProfile | null> {
    const store = await this.ensureLoaded();
    return store.profiles.find((p) => p.id === userId) ?? null;
  }

  async updateProfile(userId: string, patch: UpdateProfileInput): Promise<UserProfile> {
    const store = await this.ensureLoaded();
    const profile = store.profiles.find((p) => p.id === userId);
    if (!profile) {
      throw new Error('Profile not found.');
    }
    if (patch.full_name !== undefined) profile.full_name = patch.full_name;
    if (patch.avatar_url !== undefined) profile.avatar_url = patch.avatar_url;
    if (patch.timezone !== undefined) profile.timezone = patch.timezone;
    if (patch.theme !== undefined) profile.theme = patch.theme;
    if (patch.credits_balance !== undefined) profile.credits_balance = patch.credits_balance;
    if (patch.lifetime_credits !== undefined) profile.lifetime_credits = patch.lifetime_credits;
    if (patch.streak_count !== undefined) profile.streak_count = patch.streak_count;
    if (patch.last_activity_date !== undefined) profile.last_activity_date = patch.last_activity_date;
    if (patch.voice_preferences) {
      profile.voice_preferences = { ...profile.voice_preferences, ...patch.voice_preferences };
    }
    if (patch.ai_preferences) {
      profile.ai_preferences = { ...profile.ai_preferences, ...patch.ai_preferences };
    }
    if (patch.notification_preferences) {
      profile.notification_preferences = {
        ...profile.notification_preferences,
        ...patch.notification_preferences,
      };
    }
    profile.updated_at = new Date().toISOString();
    await this.persist(store);
    return profile;
  }

  // ---- Tasks ----

  async listTasks(userId: string, filter?: TaskFilter): Promise<TaskRecord[]> {
    const store = await this.ensureLoaded();
    return store.tasks
      .filter((t) => {
        if (t.user_id !== userId) return false;
        if (filter?.status && t.status !== filter.status) return false;
        if (filter?.priority && t.priority !== filter.priority) return false;
        if (filter?.search) {
          const q = filter.search.toLowerCase();
          if (!t.title.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async getTaskById(userId: string, taskId: string): Promise<TaskRecord | null> {
    const store = await this.ensureLoaded();
    return store.tasks.find((t) => t.id === taskId && t.user_id === userId) ?? null;
  }

  async createTask(userId: string, input: CreateTaskInput): Promise<TaskRecord> {
    const store = await this.ensureLoaded();
    const now = new Date().toISOString();
    const priority = input.priority ?? 'medium';
    const task: TaskRecord = {
      id: crypto.randomUUID(),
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
      created_at: now,
      updated_at: now,
    };
    store.tasks.unshift(task);
    await this.persist(store);
    return task;
  }

  async createTasksBatch(userId: string, inputs: CreateTaskInput[]): Promise<TaskRecord[]> {
    const store = await this.ensureLoaded();
    const now = new Date().toISOString();
    const created: TaskRecord[] = inputs.map((input) => {
      const priority = input.priority ?? 'medium';
      return {
        id: crypto.randomUUID(),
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
        created_at: now,
        updated_at: now,
      };
    });
    store.tasks.unshift(...created);
    await this.persist(store);
    return created;
  }

  async updateTask(userId: string, taskId: string, patch: UpdateTaskInput): Promise<TaskRecord | null> {
    const store = await this.ensureLoaded();
    const task = store.tasks.find((t) => t.id === taskId && t.user_id === userId);
    if (!task) return null;
    if (patch.title !== undefined) task.title = patch.title;
    if (patch.description !== undefined) task.description = patch.description;
    if (patch.priority !== undefined) {
      task.priority = patch.priority;
      if (!task.credits_awarded) {
        task.credits_value = PRIORITY_CREDITS[patch.priority];
      }
    }
    if (patch.status !== undefined) task.status = patch.status;
    if (patch.due_date !== undefined) task.due_date = patch.due_date;
    if (patch.scheduled_start !== undefined) task.scheduled_start = patch.scheduled_start;
    if (patch.scheduled_end !== undefined) task.scheduled_end = patch.scheduled_end;
    if (patch.credits_value !== undefined) task.credits_value = patch.credits_value;
    if (patch.credits_awarded !== undefined) task.credits_awarded = patch.credits_awarded;
    task.updated_at = new Date().toISOString();
    await this.persist(store);
    return task;
  }

  async deleteTask(userId: string, taskId: string): Promise<boolean> {
    const store = await this.ensureLoaded();
    const before = store.tasks.length;
    store.tasks = store.tasks.filter((t) => !(t.id === taskId && t.user_id === userId));
    if (store.tasks.length === before) return false;
    await this.persist(store);
    return true;
  }

  // ---- Notes ----

  async listNotes(userId: string, filter?: NoteFilter): Promise<NoteRecord[]> {
    const store = await this.ensureLoaded();
    return store.notes
      .filter((n) => {
        if (n.user_id !== userId) return false;
        if (filter?.category && filter.category !== 'All' && n.category.toLowerCase() !== filter.category.toLowerCase()) {
          return false;
        }
        if (filter?.query) {
          const q = filter.query.toLowerCase();
          if (
            !n.title.toLowerCase().includes(q) &&
            !n.content.toLowerCase().includes(q) &&
            !n.category.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  async getNoteById(userId: string, noteId: string): Promise<NoteRecord | null> {
    const store = await this.ensureLoaded();
    return store.notes.find((n) => n.id === noteId && n.user_id === userId) ?? null;
  }

  async createNote(userId: string, input: CreateNoteInput): Promise<NoteRecord> {
    const store = await this.ensureLoaded();
    const now = new Date().toISOString();
    const note: NoteRecord = {
      id: crypto.randomUUID(),
      user_id: userId,
      title: input.title,
      content: input.content,
      category: input.category ?? 'General',
      created_at: now,
      updated_at: now,
    };
    store.notes.unshift(note);
    await this.persist(store);
    return note;
  }

  async updateNote(userId: string, noteId: string, patch: UpdateNoteInput): Promise<NoteRecord | null> {
    const store = await this.ensureLoaded();
    const note = store.notes.find((n) => n.id === noteId && n.user_id === userId);
    if (!note) return null;
    if (patch.title !== undefined) note.title = patch.title;
    if (patch.content !== undefined) note.content = patch.content;
    if (patch.category !== undefined) note.category = patch.category;
    note.updated_at = new Date().toISOString();
    await this.persist(store);
    return note;
  }

  async deleteNote(userId: string, noteId: string): Promise<boolean> {
    const store = await this.ensureLoaded();
    const before = store.notes.length;
    store.notes = store.notes.filter((n) => !(n.id === noteId && n.user_id === userId));
    if (store.notes.length === before) return false;
    await this.persist(store);
    return true;
  }

  // ---- Reminders ----

  async listReminders(userId: string): Promise<ReminderRecord[]> {
    const store = await this.ensureLoaded();
    return store.reminders
      .filter((r) => r.user_id === userId)
      .sort((a, b) => a.reminder_datetime.localeCompare(b.reminder_datetime));
  }

  async listAllUpcomingDueReminders(nowIso: string): Promise<ReminderRecord[]> {
    const store = await this.ensureLoaded();
    return store.reminders.filter(
      (r) => r.status === 'upcoming' && !r.dispatched_at && r.reminder_datetime <= nowIso,
    );
  }

  async getReminderById(userId: string, reminderId: string): Promise<ReminderRecord | null> {
    const store = await this.ensureLoaded();
    return store.reminders.find((r) => r.id === reminderId && r.user_id === userId) ?? null;
  }

  async createReminder(userId: string, input: CreateReminderInput): Promise<ReminderRecord> {
    const store = await this.ensureLoaded();
    const now = new Date().toISOString();
    const profile = store.profiles.find((p) => p.id === userId);
    const defaultChannels = profile?.notification_preferences?.defaultChannels ?? ['in_app'];
    const reminder: ReminderRecord = {
      id: crypto.randomUUID(),
      user_id: userId,
      title: input.title,
      reminder_datetime: input.reminder_datetime,
      status: input.status ?? 'upcoming',
      channels: input.channels && input.channels.length > 0 ? input.channels : defaultChannels,
      recipient_email: input.recipient_email ?? profile?.email ?? null,
      recipient_phone: input.recipient_phone ?? (profile?.notification_preferences?.phoneNumber || null),
      dispatched_at: null,
      delivery_status: 'pending',
      created_at: now,
      updated_at: now,
    };
    store.reminders.push(reminder);
    await this.persist(store);
    return reminder;
  }

  async updateReminder(
    userId: string,
    reminderId: string,
    patch: UpdateReminderInput,
  ): Promise<ReminderRecord | null> {
    const store = await this.ensureLoaded();
    const reminder = store.reminders.find((r) => r.id === reminderId && r.user_id === userId);
    if (!reminder) return null;
    if (patch.title !== undefined) reminder.title = patch.title;
    if (patch.reminder_datetime !== undefined) reminder.reminder_datetime = patch.reminder_datetime;
    if (patch.status !== undefined) reminder.status = patch.status;
    if (patch.channels !== undefined) reminder.channels = patch.channels;
    if (patch.recipient_email !== undefined) reminder.recipient_email = patch.recipient_email;
    if (patch.recipient_phone !== undefined) reminder.recipient_phone = patch.recipient_phone;
    if (patch.dispatched_at !== undefined) reminder.dispatched_at = patch.dispatched_at;
    if (patch.delivery_status !== undefined) reminder.delivery_status = patch.delivery_status;
    reminder.updated_at = new Date().toISOString();
    await this.persist(store);
    return reminder;
  }

  async deleteReminder(userId: string, reminderId: string): Promise<boolean> {
    const store = await this.ensureLoaded();
    const before = store.reminders.length;
    store.reminders = store.reminders.filter((r) => !(r.id === reminderId && r.user_id === userId));
    if (store.reminders.length === before) return false;
    await this.persist(store);
    return true;
  }

  // ---- Credits & Vouchers ----

  async listCreditTransactions(userId: string): Promise<CreditTransactionRecord[]> {
    const store = await this.ensureLoaded();
    return store.creditTransactions
      .filter((tx) => tx.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async addCreditTransaction(
    userId: string,
    input: CreateCreditTransactionInput,
  ): Promise<CreditTransactionRecord> {
    const store = await this.ensureLoaded();
    const tx: CreditTransactionRecord = {
      id: crypto.randomUUID(),
      user_id: userId,
      amount: input.amount,
      type: input.type,
      source: input.source,
      description: input.description,
      created_at: new Date().toISOString(),
    };
    store.creditTransactions.unshift(tx);
    await this.persist(store);
    return tx;
  }

  async listUnlockedVouchers(userId: string): Promise<UnlockedVoucherRecord[]> {
    const store = await this.ensureLoaded();
    return store.unlockedVouchers
      .filter((v) => v.user_id === userId)
      .sort((a, b) => b.unlocked_at.localeCompare(a.unlocked_at));
  }

  async createUnlockedVoucher(
    userId: string,
    input: CreateUnlockedVoucherInput,
  ): Promise<UnlockedVoucherRecord> {
    const store = await this.ensureLoaded();
    const record: UnlockedVoucherRecord = {
      id: crypto.randomUUID(),
      user_id: userId,
      voucher_id: input.voucher_id,
      title: input.title,
      brand: input.brand,
      category: input.category,
      value_label: input.value_label,
      cost_credits: input.cost_credits,
      promo_code: input.promo_code,
      redeemed_used: false,
      unlocked_at: new Date().toISOString(),
    };
    store.unlockedVouchers.unshift(record);
    await this.persist(store);
    return record;
  }

  async markVoucherUsed(
    userId: string,
    unlockedId: string,
    used: boolean,
  ): Promise<UnlockedVoucherRecord | null> {
    const store = await this.ensureLoaded();
    const item = store.unlockedVouchers.find((v) => v.id === unlockedId && v.user_id === userId);
    if (!item) return null;
    item.redeemed_used = used;
    await this.persist(store);
    return item;
  }

  // ---- Notification Delivery Logs ----

  async listNotificationLogs(userId: string): Promise<NotificationLogRecord[]> {
    const store = await this.ensureLoaded();
    return store.notificationLogs
      .filter((l) => l.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async addNotificationLog(
    userId: string,
    input: CreateNotificationLogInput,
  ): Promise<NotificationLogRecord> {
    const store = await this.ensureLoaded();
    const log: NotificationLogRecord = {
      id: crypto.randomUUID(),
      user_id: userId,
      reminder_id: input.reminder_id ?? null,
      channel: input.channel,
      recipient: input.recipient,
      subject: input.subject,
      body: input.body,
      provider: input.provider,
      status: input.status,
      error_message: input.error_message ?? null,
      created_at: new Date().toISOString(),
    };
    store.notificationLogs.unshift(log);
    await this.persist(store);
    return log;
  }

  // ---- Conversations & Messages ----

  async listConversations(userId: string): Promise<ConversationRecord[]> {
    const store = await this.ensureLoaded();
    return store.conversations
      .filter((c) => c.user_id === userId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  async getConversation(userId: string, conversationId: string): Promise<ConversationRecord | null> {
    const store = await this.ensureLoaded();
    return store.conversations.find((c) => c.id === conversationId && c.user_id === userId) ?? null;
  }

  async createConversation(userId: string, title = 'New Conversation'): Promise<ConversationRecord> {
    const store = await this.ensureLoaded();
    const now = new Date().toISOString();
    const conv: ConversationRecord = {
      id: crypto.randomUUID(),
      user_id: userId,
      title: title.trim() || 'New Conversation',
      context_state: {},
      created_at: now,
      updated_at: now,
    };
    store.conversations.unshift(conv);
    await this.persist(store);
    return conv;
  }

  async updateConversation(
    userId: string,
    conversationId: string,
    patch: { title?: string; context_state?: ConversationContextState },
  ): Promise<ConversationRecord | null> {
    const store = await this.ensureLoaded();
    const conv = store.conversations.find((c) => c.id === conversationId && c.user_id === userId);
    if (!conv) return null;
    if (patch.title !== undefined) conv.title = patch.title;
    if (patch.context_state !== undefined) conv.context_state = patch.context_state;
    conv.updated_at = new Date().toISOString();
    await this.persist(store);
    return conv;
  }

  async deleteConversation(userId: string, conversationId: string): Promise<boolean> {
    const store = await this.ensureLoaded();
    const conv = store.conversations.find((c) => c.id === conversationId && c.user_id === userId);
    if (!conv) return false;
    store.conversations = store.conversations.filter((c) => c.id !== conversationId);
    store.messages = store.messages.filter((m) => m.conversation_id !== conversationId);
    await this.persist(store);
    return true;
  }

  async listMessages(userId: string, conversationId: string): Promise<MessageRecord[]> {
    const store = await this.ensureLoaded();
    const conv = store.conversations.find((c) => c.id === conversationId && c.user_id === userId);
    if (!conv) return [];
    return store.messages
      .filter((m) => m.conversation_id === conversationId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  async addMessage(
    userId: string,
    conversationId: string,
    msg: { role: MessageRecord['role']; content: string; structured_payload?: unknown },
  ): Promise<MessageRecord> {
    const store = await this.ensureLoaded();
    const conv = store.conversations.find((c) => c.id === conversationId && c.user_id === userId);
    if (!conv) {
      throw new Error('Conversation not found.');
    }
    const now = new Date().toISOString();
    const record: MessageRecord = {
      id: crypto.randomUUID(),
      conversation_id: conversationId,
      role: msg.role,
      content: msg.content,
      structured_payload: msg.structured_payload,
      created_at: now,
    };
    store.messages.push(record);
    conv.updated_at = now;
    await this.persist(store);
    return record;
  }

  async clearMessages(userId: string, conversationId: string): Promise<boolean> {
    const store = await this.ensureLoaded();
    const conv = store.conversations.find((c) => c.id === conversationId && c.user_id === userId);
    if (!conv) return false;
    store.messages = store.messages.filter((m) => m.conversation_id !== conversationId);
    conv.context_state = {};
    conv.updated_at = new Date().toISOString();
    await this.persist(store);
    return true;
  }
}
