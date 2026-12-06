import type {
  ConversationContextState,
  MessageRecord,
  NoteRecord,
  ReminderRecord,
  TaskRecord,
} from '../../schemas/domain.schema.js';
import type { DataRepository } from '../storage/repository.types.js';

export interface InteractionSnapshot {
  recentMessages: MessageRecord[];
  contextState: ConversationContextState;
  tasks: TaskRecord[];
  notes: NoteRecord[];
  reminders: ReminderRecord[];
}

export async function loadInteractionSnapshot(
  repo: DataRepository,
  userId: string,
  conversationId: string,
): Promise<InteractionSnapshot> {
  const [conversation, messages, tasks, notes, reminders] = await Promise.all([
    repo.getConversation(userId, conversationId),
    repo.listMessages(userId, conversationId),
    repo.listTasks(userId),
    repo.listNotes(userId),
    repo.listReminders(userId),
  ]);

  return {
    recentMessages: messages.slice(-16),
    contextState: conversation?.context_state ?? {},
    tasks,
    notes,
    reminders,
  };
}

export async function updateConversationContext(
  repo: DataRepository,
  userId: string,
  conversationId: string,
  patch: Partial<ConversationContextState>,
): Promise<void> {
  const conv = await repo.getConversation(userId, conversationId);
  if (!conv) return;
  const merged: ConversationContextState = {
    ...conv.context_state,
    ...patch,
  };
  await repo.updateConversation(userId, conversationId, { context_state: merged });
}

export function resolveContextualTask(
  snapshot: InteractionSnapshot,
  explicitId?: string,
  titleHint?: string,
): TaskRecord | null {
  if (explicitId) {
    const exact = snapshot.tasks.find((t) => t.id === explicitId);
    if (exact) return exact;
  }
  if (titleHint) {
    const q = titleHint.toLowerCase();
    const byTitle = snapshot.tasks.find((t) => t.title.toLowerCase().includes(q));
    if (byTitle) return byTitle;
  }
  if (snapshot.contextState.lastCreatedTaskId) {
    const last = snapshot.tasks.find((t) => t.id === snapshot.contextState.lastCreatedTaskId);
    if (last) return last;
  }
  const refIds = snapshot.contextState.lastReferencedTaskIds;
  if (refIds && refIds.length > 0) {
    const firstRef = snapshot.tasks.find((t) => t.id === refIds[0]);
    if (firstRef) return firstRef;
  }
  return snapshot.tasks[0] ?? null;
}
