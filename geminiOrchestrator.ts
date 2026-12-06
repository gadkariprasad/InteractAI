import { GoogleGenAI } from '@google/genai';
import { config } from '../../config/env.js';
import {
  ApprovedActionNameSchema,
  AiStructuredResponseSchema,
  DESTRUCTIVE_ACTIONS,
  type AiStructuredResponse,
} from '../../schemas/aiResponse.schema.js';
import { getLocalDateParts, resolveRelativeDate } from '../../utils/dateResolver.js';
import { executeApprovedAction } from '../actions/actionEngine.js';
import { updateConversationContext, type InteractionSnapshot } from '../context/contextManager.js';
import type { DataRepository } from '../storage/repository.types.js';
import type { AiTurnInput } from './localDemoNlp.js';

const SYSTEM_PROMPT = `You are InteractAI, an intelligent digital interaction engine ("Stop navigating interfaces. Start interacting with intelligence.").
You NEVER emit HTML, JavaScript, or arbitrary code. You ALWAYS respond with a single valid JSON object matching the exact InteractAI response contract.

Approved UI component types ("ui.type"):
- "text_card": { "body": string, "bullets"?: string[] }
- "task_card": { "task": { "id"?: string, "title": string, "description"?: string, "priority": "low"|"medium"|"high"|"urgent", "status": "pending"|"in_progress"|"completed", "due_date"?: string|null, "scheduled_start"?: string|null, "scheduled_end"?: string|null }, "editable"?: boolean, "saved"?: boolean }
- "task_list": { "tasks": [...], "saved"?: boolean }
- "daily_planner": { "date": "YYYY-MM-DD", "timezone": string, "tasks": [{ "title": string, "description"?: string, "priority": "low"|"medium"|"high"|"urgent", "status": "pending", "due_date": ISOString, "scheduled_start": "HH:MM", "scheduled_end": "HH:MM" }] }
- "input_form": { "targetAction": ApprovedActionName, "fields": [{ "name": string, "label": string, "type": "text"|"date"|"time"|"select", "defaultValue"?: string, "options"?: string[], "required"?: boolean }] }
- "date_picker": { "targetAction": ApprovedActionName, "defaultDate": "YYYY-MM-DD", "defaultTime"?: "HH:MM", "title"?: string }
- "calendar_view": { "focusDate": "YYYY-MM-DD", "tasks": [...], "reminders": [...] }
- "table": { "columns": string[], "rows": string[][] }
- "confirmation_dialog": { "severity": "danger"|"warning", "actionLabel": string, "targetTitle": string, "description": string }
- "progress_indicator": { "total": number, "completed": number, "inProgress": number, "pending": number, "tasks": [...] }
- "reminder_card": { "reminder": { "title": string, "reminder_datetime": ISOString, "date"?: "YYYY-MM-DD", "time"?: "HH:MM", "status": "upcoming", "channels"?: ("in_app"|"email"|"sms")[] }, "editable"?: boolean, "saved"?: boolean }
- "note_card": { "note": { "title": string, "content": string, "category": string }, "editable"?: boolean, "saved"?: boolean }
- "summary_card": { "recommendation": string, "highlights": string[], "topTask"?: {...} }
- "rewards_card": { "creditsBalance": number, "lifetimeCredits": number, "streakCount": number, "catalog": [...] }
- "action_buttons": { "buttons": [{ "label": string, "prompt"?: string, "action"?: { "name": ApprovedActionName, "arguments": {...} } }] }

Approved server action names ("action.name"):
- create_task, create_tasks_batch, update_task, delete_task, list_tasks, create_note, update_note, delete_note, search_notes, create_reminder, update_reminder, delete_reminder, update_user_preferences, redeem_voucher, get_rewards_summary

Rules:
1. For general questions (e.g. "Explain artificial intelligence"), use response_type="informational", status="ready", requires_confirmation=false, and ui.type="text_card" (do NOT generate task forms unnecessarily).
2. For multi-task plans or "Plan my day", extract every task, assign sensible time blocks, use response_type="proposal", status="requires_confirmation", requires_confirmation=true, ui.type="daily_planner", and action.name="create_tasks_batch".
3. For reminders missing a specific time, use response_type="clarification", status="needs_clarification", requires_confirmation=false, ui.type="input_form", and ask for the missing time.
4. For destructive actions (delete_*), ALWAYS require confirmation with ui.type="confirmation_dialog" and requires_confirmation=true.
5. For follow-up references like "Make its priority high" or "What should I work on first?", inspect the provided contextState (lastCreatedTaskId, lastReferencedTaskIds) and saved tasks list. Never guess IDs that aren't in the provided context.
6. Return JSON strictly matching:
{
  "response_type": "informational" | "clarification" | "proposal" | "completed",
  "message": string,
  "intent": string,
  "status": "ready" | "needs_clarification" | "requires_confirmation" | "executed" | "error",
  "ui"?: { "type": UiComponentType, "title": string, "subtitle"?: string, "data": object },
  "action"?: { "name": ApprovedActionName, "arguments": object },
  "requires_confirmation": boolean,
  "missing_fields"?: string[],
  "clarification_questions"?: string[],
  "suggested_followups"?: string[]
}`;

export async function runGeminiOrchestrator(
  repo: DataRepository,
  input: AiTurnInput,
  snapshot: InteractionSnapshot,
  abortSignal?: AbortSignal,
): Promise<AiStructuredResponse> {
  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
  const now = new Date();
  const localToday = getLocalDateParts(now, input.timezone);
  const localTomorrow = resolveRelativeDate('tomorrow', input.timezone, now);

  const contextPayload = {
    user: {
      name: input.user.full_name,
      timezone: input.timezone,
      tzOffsetMinutes: input.tzOffsetMinutes,
      todayIsoDate: localToday.isoDate,
      tomorrowIsoDate: localTomorrow,
      responseStyle: input.user.ai_preferences.responseStyle,
    },
    conversationContextState: snapshot.contextState,
    recentMessages: snapshot.recentMessages.map((m) => ({
      role: m.role,
      content: m.content,
    })),
    existingTasks: snapshot.tasks.slice(0, 25),
    existingNotes: snapshot.notes.slice(0, 15).map((n) => ({
      id: n.id,
      title: n.title,
      category: n.category,
      preview: n.content.slice(0, 180),
    })),
    existingReminders: snapshot.reminders.slice(0, 15),
    userMessage: input.prompt,
  };

  const response = await ai.models.generateContent({
    model: config.geminiModel,
    contents: [
      {
        role: 'user',
        parts: [{ text: JSON.stringify(contextPayload) }],
      },
    ],
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      temperature: 0.2,
      abortSignal,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new Error('Gemini returned malformed JSON that failed schema parsing.');
  }

  const validated = AiStructuredResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new Error(
      `AI response failed schema validation: ${validated.error.issues.map((i) => i.message).join('; ')}`,
    );
  }

  const structured: AiStructuredResponse = {
    ...validated.data,
    engine: 'gemini',
  };

  // Validate action allowlist if present
  if (structured.action) {
    const allowed = ApprovedActionNameSchema.safeParse(structured.action.name);
    if (!allowed.success) {
      structured.action = undefined;
      structured.requires_confirmation = false;
      structured.status = 'ready';
    } else if (
      structured.response_type === 'completed' &&
      !structured.requires_confirmation &&
      !DESTRUCTIVE_ACTIONS.has(allowed.data) &&
      allowed.data === 'update_task'
    ) {
      // If Gemini requested an immediate safe contextual update (e.g. "Make its priority high"),
      // verify & execute through the Action Execution Engine rather than faking completion!
      const execResult = await executeApprovedAction(repo, input.user.id, {
        actionName: allowed.data,
        arguments: structured.action.arguments,
        confirmed: true,
        conversationId: input.conversationId,
      });
      structured.message = execResult.message;
      structured.ui = execResult.ui;
      structured.status = 'executed';
    } else if (structured.action) {
      // Require confirmation for consequential proposals
      structured.requires_confirmation = true;
      if (structured.status === 'executed') {
        structured.status = 'requires_confirmation';
        structured.response_type = 'proposal';
      }
    }
  }

  // Persist pending clarification if AI asked for missing fields
  if (structured.status === 'needs_clarification' && structured.missing_fields?.length) {
    await updateConversationContext(repo, input.user.id, input.conversationId, {
      pendingClarification: {
        intent: structured.intent,
        partialData: (structured.ui?.data as Record<string, unknown>) ?? {},
        missingFields: structured.missing_fields,
      },
    });
  }

  return structured;
}
