import { HttpError } from '../../middleware/errorHandler.js';
import {
  ApprovedActionNameSchema,
  CONSEQUENTIAL_ACTIONS,
  CreateNoteArgsSchema,
  CreateReminderArgsSchema,
  CreateTaskArgsSchema,
  CreateTasksBatchArgsSchema,
  DESTRUCTIVE_ACTIONS,
  DeleteByIdArgsSchema,
  ListTasksArgsSchema,
  RedeemVoucherArgsSchema,
  SearchNotesArgsSchema,
  UpdateNoteArgsSchema,
  UpdateReminderArgsSchema,
  UpdateTaskArgsSchema,
  UpdateUserPreferencesArgsSchema,
  type ApprovedActionName,
} from '../../schemas/aiResponse.schema.js';
import { updateConversationContext } from '../context/contextManager.js';
import {
  awardCreditsForReminderCompletion,
  awardCreditsForTaskCompletion,
  getRewardsOverview,
  redeemVoucherById,
} from '../rewards/rewardsService.js';
import type { DataRepository } from '../storage/repository.types.js';

export interface ExecuteActionRequest {
  actionName: string;
  arguments: Record<string, unknown>;
  confirmed?: boolean;
  conversationId?: string;
}

export interface ExecuteActionResult {
  success: true;
  actionName: ApprovedActionName;
  message: string;
  data: unknown;
  ui?: {
    type:
      | 'summary_card'
      | 'task_list'
      | 'task_card'
      | 'note_card'
      | 'reminder_card'
      | 'rewards_card';
    title: string;
    subtitle?: string;
    data: Record<string, unknown>;
  };
}

export async function executeApprovedAction(
  repo: DataRepository,
  userId: string,
  request: ExecuteActionRequest,
): Promise<ExecuteActionResult> {
  const parsedName = ApprovedActionNameSchema.safeParse(request.actionName);
  if (!parsedName.success) {
    throw new HttpError(
      403,
      `Action "${request.actionName}" is not in the approved server allowlist.`,
      'ACTION_NOT_ALLOWED',
    );
  }

  const actionName = parsedName.data;

  if (DESTRUCTIVE_ACTIONS.has(actionName) && request.confirmed !== true) {
    throw new HttpError(
      409,
      `Action "${actionName}" is destructive and requires explicit user confirmation.`,
      'CONFIRMATION_REQUIRED',
    );
  }

  if (CONSEQUENTIAL_ACTIONS.has(actionName) && request.confirmed !== true) {
    throw new HttpError(
      409,
      `Action "${actionName}" modifies stored data and requires explicit confirmation.`,
      'CONFIRMATION_REQUIRED',
    );
  }

  const rawArgs = request.arguments ?? {};

  switch (actionName) {
    case 'create_task': {
      const args = CreateTaskArgsSchema.parse(rawArgs);
      const task = await repo.createTask(userId, args);
      if (request.conversationId) {
        await updateConversationContext(repo, userId, request.conversationId, {
          lastCreatedTaskId: task.id,
          lastReferencedTaskIds: [task.id],
          lastIntent: 'create_task',
          pendingClarification: undefined,
        });
      }
      return {
        success: true,
        actionName,
        message: `Task "${task.title}" created and saved.`,
        data: task,
        ui: {
          type: 'task_card',
          title: 'Task Saved',
          subtitle: 'Verified in database',
          data: { task, saved: true },
        },
      };
    }

    case 'create_tasks_batch': {
      const args = CreateTasksBatchArgsSchema.parse(rawArgs);
      const tasks = await repo.createTasksBatch(userId, args.tasks);
      if (request.conversationId) {
        await updateConversationContext(repo, userId, request.conversationId, {
          lastCreatedTaskId: tasks[0]?.id,
          lastReferencedTaskIds: tasks.map((t) => t.id),
          lastIntent: 'create_tasks_batch',
          pendingClarification: undefined,
        });
      }
      return {
        success: true,
        actionName,
        message: `${tasks.length} tasks saved to your workspace.`,
        data: tasks,
        ui: {
          type: 'task_list',
          title: 'Saved Task Plan',
          subtitle: `${tasks.length} tasks confirmed & persisted`,
          data: { tasks, saved: true, readonly: false },
        },
      };
    }

    case 'update_task': {
      const args = UpdateTaskArgsSchema.parse(rawArgs);
      const { id, ...patch } = args;
      const updated = await repo.updateTask(userId, id, patch);
      if (!updated) {
        throw new HttpError(404, 'Task not found or you do not have permission to edit it.');
      }
      let creditsAwarded = 0;
      let newBalance: number | undefined;
      if (updated.status === 'completed' && !updated.credits_awarded) {
        const reward = await awardCreditsForTaskCompletion(repo, userId, updated);
        creditsAwarded = reward.awarded;
        newBalance = reward.newBalance;
      }
      if (request.conversationId) {
        await updateConversationContext(repo, userId, request.conversationId, {
          lastCreatedTaskId: updated.id,
          lastReferencedTaskIds: [updated.id],
          lastIntent: 'update_task',
        });
      }
      const creditNote =
        creditsAwarded > 0 ? ` +${creditsAwarded} credits earned (balance: ${newBalance})!` : '';
      return {
        success: true,
        actionName,
        message: `Updated "${updated.title}" (priority: ${updated.priority}, status: ${updated.status}).${creditNote}`,
        data: { task: updated, creditsAwarded, newBalance },
        ui: {
          type: 'task_card',
          title: creditsAwarded > 0 ? `Task Completed (+${creditsAwarded} Credits)` : 'Task Updated',
          subtitle: creditsAwarded > 0 ? `New balance: ${newBalance} credits` : 'Saved changes confirmed',
          data: { task: updated, saved: true, creditsAwarded, newBalance },
        },
      };
    }

    case 'delete_task': {
      const args = DeleteByIdArgsSchema.parse(rawArgs);
      const deleted = await repo.deleteTask(userId, args.id);
      if (!deleted) {
        throw new HttpError(404, 'Task not found or already deleted.');
      }
      return {
        success: true,
        actionName,
        message: args.title ? `Deleted task "${args.title}".` : 'Task deleted.',
        data: { deletedId: args.id },
      };
    }

    case 'list_tasks': {
      const args = ListTasksArgsSchema.parse(rawArgs);
      const tasks = await repo.listTasks(userId, args);
      if (request.conversationId && tasks.length > 0) {
        await updateConversationContext(repo, userId, request.conversationId, {
          lastReferencedTaskIds: tasks.map((t) => t.id),
          lastIntent: 'list_tasks',
        });
      }
      return {
        success: true,
        actionName,
        message: `Found ${tasks.length} task${tasks.length === 1 ? '' : 's'}.`,
        data: tasks,
        ui: {
          type: 'task_list',
          title: 'Your Tasks',
          subtitle: `${tasks.length} items retrieved`,
          data: { tasks, saved: true },
        },
      };
    }

    case 'create_note': {
      const args = CreateNoteArgsSchema.parse(rawArgs);
      const note = await repo.createNote(userId, args);
      if (request.conversationId) {
        await updateConversationContext(repo, userId, request.conversationId, {
          lastCreatedNoteId: note.id,
          lastIntent: 'create_note',
        });
      }
      return {
        success: true,
        actionName,
        message: `Note "${note.title}" saved under ${note.category}.`,
        data: note,
        ui: {
          type: 'note_card',
          title: 'Note Saved',
          subtitle: `Category: ${note.category}`,
          data: { note, saved: true },
        },
      };
    }

    case 'update_note': {
      const args = UpdateNoteArgsSchema.parse(rawArgs);
      const { id, ...patch } = args;
      const updated = await repo.updateNote(userId, id, patch);
      if (!updated) {
        throw new HttpError(404, 'Note not found.');
      }
      return {
        success: true,
        actionName,
        message: `Updated note "${updated.title}".`,
        data: updated,
        ui: {
          type: 'note_card',
          title: 'Note Updated',
          subtitle: `Category: ${updated.category}`,
          data: { note: updated, saved: true },
        },
      };
    }

    case 'delete_note': {
      const args = DeleteByIdArgsSchema.parse(rawArgs);
      const deleted = await repo.deleteNote(userId, args.id);
      if (!deleted) {
        throw new HttpError(404, 'Note not found.');
      }
      return {
        success: true,
        actionName,
        message: args.title ? `Deleted note "${args.title}".` : 'Note deleted.',
        data: { deletedId: args.id },
      };
    }

    case 'search_notes': {
      const args = SearchNotesArgsSchema.parse(rawArgs);
      const notes = await repo.listNotes(userId, args);
      return {
        success: true,
        actionName,
        message: `Found ${notes.length} matching note${notes.length === 1 ? '' : 's'}.`,
        data: notes,
      };
    }

    case 'create_reminder': {
      const args = CreateReminderArgsSchema.parse(rawArgs);
      const reminder = await repo.createReminder(userId, args);
      if (request.conversationId) {
        await updateConversationContext(repo, userId, request.conversationId, {
          lastCreatedReminderId: reminder.id,
          lastIntent: 'create_reminder',
          pendingClarification: undefined,
        });
      }
      const chLabels = reminder.channels
        .map((c) => (c === 'sms' ? 'SMS' : c === 'email' ? 'Email' : 'In-App'))
        .join(', ');
      return {
        success: true,
        actionName,
        message: `Reminder "${reminder.title}" scheduled via ${chLabels}.`,
        data: reminder,
        ui: {
          type: 'reminder_card',
          title: 'Reminder Scheduled',
          subtitle: `Delivery channels: ${chLabels}`,
          data: { reminder, saved: true },
        },
      };
    }

    case 'update_reminder': {
      const args = UpdateReminderArgsSchema.parse(rawArgs);
      const { id, ...patch } = args;
      const updated = await repo.updateReminder(userId, id, patch);
      if (!updated) {
        throw new HttpError(404, 'Reminder not found.');
      }
      let creditsAwarded = 0;
      if (updated.status === 'completed') {
        const reward = await awardCreditsForReminderCompletion(repo, userId, updated);
        creditsAwarded = reward.awarded;
      }
      return {
        success: true,
        actionName,
        message:
          creditsAwarded > 0
            ? `Updated reminder "${updated.title}". +${creditsAwarded} credits earned!`
            : `Updated reminder "${updated.title}".`,
        data: updated,
        ui: {
          type: 'reminder_card',
          title: 'Reminder Updated',
          data: { reminder: updated, saved: true },
        },
      };
    }

    case 'delete_reminder': {
      const args = DeleteByIdArgsSchema.parse(rawArgs);
      const deleted = await repo.deleteReminder(userId, args.id);
      if (!deleted) {
        throw new HttpError(404, 'Reminder not found.');
      }
      return {
        success: true,
        actionName,
        message: args.title ? `Deleted reminder "${args.title}".` : 'Reminder deleted.',
        data: { deletedId: args.id },
      };
    }

    case 'update_user_preferences': {
      const args = UpdateUserPreferencesArgsSchema.parse(rawArgs);
      const profile = await repo.updateProfile(userId, args);
      return {
        success: true,
        actionName,
        message: 'Your workspace preferences have been updated.',
        data: profile,
      };
    }

    case 'redeem_voucher': {
      const args = RedeemVoucherArgsSchema.parse(rawArgs);
      const result = await redeemVoucherById(repo, userId, args.voucherId);
      const overview = await getRewardsOverview(repo, userId);
      return {
        success: true,
        actionName,
        message: `Unlocked "${result.voucher.title}"! Promo code: ${result.voucher.promo_code}. Remaining balance: ${result.newBalance} credits.`,
        data: result,
        ui: {
          type: 'rewards_card',
          title: 'Voucher Unlocked!',
          subtitle: `Promo Code: ${result.voucher.promo_code}`,
          data: {
            ...overview,
            highlightedVoucher: result.voucher,
          },
        },
      };
    }

    case 'get_rewards_summary': {
      const overview = await getRewardsOverview(repo, userId);
      return {
        success: true,
        actionName,
        message: `You currently have ${overview.creditsBalance} credits and ${overview.unlockedVouchers.length} unlocked vouchers.`,
        data: overview,
        ui: {
          type: 'rewards_card',
          title: 'Credits & Voucher Rewards',
          subtitle: `Balance: ${overview.creditsBalance} pts • ${overview.streakCount}-day streak`,
          data: overview,
        },
      };
    }
  }
}
