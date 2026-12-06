import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  CreateNoteArgsSchema,
  CreateReminderArgsSchema,
  CreateTaskArgsSchema,
  UpdateNoteArgsSchema,
  UpdateReminderArgsSchema,
  UpdateTaskArgsSchema,
} from '../schemas/aiResponse.schema.js';
import { PrioritySchema, TaskStatusSchema } from '../schemas/domain.schema.js';
import {
  dispatchReminderNotifications,
  processDueRemindersForUser,
  sendTestChannelNotification,
} from '../services/notifications/notificationService.js';
import {
  awardCreditsForReminderCompletion,
  awardCreditsForTaskCompletion,
  calculateTaskCredits,
} from '../services/rewards/rewardsService.js';
import { sanitizeText } from '../utils/sanitize.js';

export const domainRouter = Router();

// ---- Dashboard Overview ----
domainRouter.get('/dashboard/overview', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const [profile, tasks, notes, reminders, conversations, unlockedVouchers, notificationLogs] =
      await Promise.all([
        auth.repo.getProfile(auth.userId),
        auth.repo.listTasks(auth.userId),
        auth.repo.listNotes(auth.userId),
        auth.repo.listReminders(auth.userId),
        auth.repo.listConversations(auth.userId),
        auth.repo.listUnlockedVouchers(auth.userId),
        auth.repo.listNotificationLogs(auth.userId),
      ]);

    const taskStats = {
      total: tasks.length,
      pending: tasks.filter((t) => t.status === 'pending').length,
      inProgress: tasks.filter((t) => t.status === 'in_progress').length,
      completed: tasks.filter((t) => t.status === 'completed').length,
    };

    const priorityBreakdown = {
      urgent: tasks.filter((t) => t.priority === 'urgent' && t.status !== 'completed').length,
      high: tasks.filter((t) => t.priority === 'high' && t.status !== 'completed').length,
      medium: tasks.filter((t) => t.priority === 'medium' && t.status !== 'completed').length,
      low: tasks.filter((t) => t.priority === 'low' && t.status !== 'completed').length,
    };

    const upcomingReminders = reminders.filter((r) => r.status === 'upcoming').slice(0, 5);

    const activity = [
      ...tasks.slice(0, 4).map((t) => ({
        id: `task-${t.id}`,
        kind: 'task' as const,
        title: t.title,
        subtitle: `${t.priority.toUpperCase()} • ${t.status.replace('_', ' ')} • +${t.credits_value || calculateTaskCredits(t.priority)} pts`,
        timestamp: t.updated_at,
      })),
      ...notes.slice(0, 3).map((n) => ({
        id: `note-${n.id}`,
        kind: 'note' as const,
        title: n.title,
        subtitle: `Note • ${n.category}`,
        timestamp: n.updated_at,
      })),
      ...reminders.slice(0, 3).map((r) => ({
        id: `rem-${r.id}`,
        kind: 'reminder' as const,
        title: r.title,
        subtitle: `Reminder (${(r.channels ?? ['in_app']).join('/')}) • ${r.status}`,
        timestamp: r.reminder_datetime,
      })),
    ]
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 8);

    res.json({
      profile,
      stats: {
        tasks: taskStats,
        priorityBreakdown,
        notesCount: notes.length,
        upcomingRemindersCount: upcomingReminders.length,
        conversationsCount: conversations.length,
        creditsBalance: profile?.credits_balance ?? 0,
        lifetimeCredits: profile?.lifetime_credits ?? 0,
        streakCount: profile?.streak_count ?? 1,
        unlockedVouchersCount: unlockedVouchers.length,
        notificationsSentCount: notificationLogs.length,
      },
      recentTasks: tasks.slice(0, 5),
      upcomingReminders,
      recentNotes: notes.slice(0, 4),
      recentConversations: conversations.slice(0, 5),
      activity,
    });
  } catch (err) {
    next(err);
  }
});

// ---- Tasks CRUD ----
domainRouter.get('/tasks', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const status = req.query.status ? TaskStatusSchema.parse(req.query.status) : undefined;
    const priority = req.query.priority ? PrioritySchema.parse(req.query.priority) : undefined;
    const search = typeof req.query.search === 'string' ? sanitizeText(req.query.search, 120) : undefined;
    const tasks = await auth.repo.listTasks(auth.userId, { status, priority, search });
    res.json({ tasks });
  } catch (err) {
    next(err);
  }
});

domainRouter.post('/tasks', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const body = CreateTaskArgsSchema.parse(req.body);
    const task = await auth.repo.createTask(auth.userId, {
      ...body,
      title: sanitizeText(body.title, 240),
      description: sanitizeText(body.description ?? '', 2000),
    });
    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
});

domainRouter.patch('/tasks/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const id = String(req.params.id);
    const body = UpdateTaskArgsSchema.omit({ id: true }).parse(req.body);
    const updated = await auth.repo.updateTask(auth.userId, id, {
      ...body,
      title: body.title ? sanitizeText(body.title, 240) : undefined,
      description: body.description !== undefined ? sanitizeText(body.description, 2000) : undefined,
    });
    if (!updated) throw new HttpError(404, 'Task not found.');

    let creditsAwarded = 0;
    let newBalance: number | undefined;
    let streakCount: number | undefined;
    if (updated.status === 'completed' && !updated.credits_awarded) {
      const reward = await awardCreditsForTaskCompletion(auth.repo, auth.userId, updated);
      creditsAwarded = reward.awarded;
      newBalance = reward.newBalance;
      streakCount = reward.streakCount;
    }

    res.json({
      task: { ...updated, credits_awarded: updated.credits_awarded || creditsAwarded > 0 },
      creditsAwarded,
      newBalance,
      streakCount,
    });
  } catch (err) {
    next(err);
  }
});

domainRouter.delete('/tasks/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const id = String(req.params.id);
    const deleted = await auth.repo.deleteTask(auth.userId, id);
    if (!deleted) throw new HttpError(404, 'Task not found.');
    res.json({ success: true, deletedId: id });
  } catch (err) {
    next(err);
  }
});

// ---- Notes CRUD ----
domainRouter.get('/notes', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const query = typeof req.query.query === 'string' ? sanitizeText(req.query.query, 120) : undefined;
    const category =
      typeof req.query.category === 'string' ? sanitizeText(req.query.category, 60) : undefined;
    const notes = await auth.repo.listNotes(auth.userId, { query, category });
    res.json({ notes });
  } catch (err) {
    next(err);
  }
});

domainRouter.post('/notes', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const body = CreateNoteArgsSchema.parse(req.body);
    const note = await auth.repo.createNote(auth.userId, {
      title: sanitizeText(body.title, 240),
      content: sanitizeText(body.content, 15000),
      category: sanitizeText(body.category ?? 'General', 60),
    });
    res.status(201).json({ note });
  } catch (err) {
    next(err);
  }
});

domainRouter.patch('/notes/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const id = String(req.params.id);
    const body = UpdateNoteArgsSchema.omit({ id: true }).parse(req.body);
    const updated = await auth.repo.updateNote(auth.userId, id, {
      title: body.title ? sanitizeText(body.title, 240) : undefined,
      content: body.content !== undefined ? sanitizeText(body.content, 15000) : undefined,
      category: body.category ? sanitizeText(body.category, 60) : undefined,
    });
    if (!updated) throw new HttpError(404, 'Note not found.');
    res.json({ note: updated });
  } catch (err) {
    next(err);
  }
});

domainRouter.delete('/notes/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const id = String(req.params.id);
    const deleted = await auth.repo.deleteNote(auth.userId, id);
    if (!deleted) throw new HttpError(404, 'Note not found.');
    res.json({ success: true, deletedId: id });
  } catch (err) {
    next(err);
  }
});

// ---- Reminders CRUD ----
domainRouter.get('/reminders', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const reminders = await auth.repo.listReminders(auth.userId);
    res.json({ reminders });
  } catch (err) {
    next(err);
  }
});

domainRouter.post('/reminders', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const body = CreateReminderArgsSchema.parse(req.body);
    const reminder = await auth.repo.createReminder(auth.userId, {
      ...body,
      title: sanitizeText(body.title, 240),
    });
    res.status(201).json({ reminder });
  } catch (err) {
    next(err);
  }
});

domainRouter.patch('/reminders/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const id = String(req.params.id);
    const body = UpdateReminderArgsSchema.omit({ id: true }).parse(req.body);
    const updated = await auth.repo.updateReminder(auth.userId, id, {
      ...body,
      title: body.title ? sanitizeText(body.title, 240) : undefined,
    });
    if (!updated) throw new HttpError(404, 'Reminder not found.');
    let creditsAwarded = 0;
    let newBalance: number | undefined;
    if (updated.status === 'completed') {
      const reward = await awardCreditsForReminderCompletion(auth.repo, auth.userId, updated);
      creditsAwarded = reward.awarded;
      newBalance = reward.newBalance;
    }
    res.json({ reminder: updated, creditsAwarded, newBalance });
  } catch (err) {
    next(err);
  }
});

domainRouter.post('/reminders/check-due', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const result = await processDueRemindersForUser(auth.repo, auth.userId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

domainRouter.post('/reminders/:id/dispatch', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const reminder = await auth.repo.getReminderById(auth.userId, String(req.params.id));
    if (!reminder) throw new HttpError(404, 'Reminder not found.');
    const profile = await auth.repo.getProfile(auth.userId);
    const result = await dispatchReminderNotifications(auth.repo, auth.userId, reminder, profile);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

domainRouter.get('/notifications/logs', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const logs = await auth.repo.listNotificationLogs(auth.userId);
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

const TestDispatchSchema = z.object({
  channel: z.enum(['email', 'sms']),
  recipient: z.string().max(120).optional(),
});

domainRouter.post('/notifications/test', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const body = TestDispatchSchema.parse(req.body);
    const log = await sendTestChannelNotification(
      auth.repo,
      auth.userId,
      body.channel,
      body.recipient,
    );
    res.status(201).json({ log });
  } catch (err) {
    next(err);
  }
});

domainRouter.delete('/reminders/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const id = String(req.params.id);
    const deleted = await auth.repo.deleteReminder(auth.userId, id);
    if (!deleted) throw new HttpError(404, 'Reminder not found.');
    res.json({ success: true, deletedId: id });
  } catch (err) {
    next(err);
  }
});
