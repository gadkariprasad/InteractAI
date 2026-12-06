import type { AiStructuredResponse } from '../../schemas/aiResponse.schema.js';
import type {
  NotificationChannel,
  Priority,
  TaskRecord,
  UserProfile,
} from '../../schemas/domain.schema.js';
import {
  combineLocalDateAndTime,
  getLocalDateParts,
  parseTimeString,
  resolveRelativeDate,
} from '../../utils/dateResolver.js';
import { executeApprovedAction } from '../actions/actionEngine.js';
import {
  resolveContextualTask,
  updateConversationContext,
  type InteractionSnapshot,
} from '../context/contextManager.js';
import { getRewardsOverview, VOUCHER_CATALOG } from '../rewards/rewardsService.js';
import type { DataRepository } from '../storage/repository.types.js';

export interface AiTurnInput {
  prompt: string;
  timezone: string;
  tzOffsetMinutes: number;
  conversationId: string;
  user: UserProfile;
}

const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const DEFAULT_SLOTS: Array<{ start: string; end: string }> = [
  { start: '09:00', end: '10:30' },
  { start: '11:00', end: '12:30' },
  { start: '14:00', end: '15:30' },
  { start: '16:00', end: '17:30' },
  { start: '18:30', end: '19:30' },
];

function cleanTaskPhrase(raw: string): string {
  let s = raw.trim();
  s = s.replace(
    /^(?:i\s+(?:have\s+to|need\s+to|must|want\s+to|gotta)|we\s+need\s+to|please\s+|add\s+a?\s*task\s+(?:to|for)?\s*|create\s+a?\s*task\s+(?:to|for)?\s*|to\s+)/i,
    '',
  );
  s = s.replace(/\s+(?:today|tomorrow|next week)$/i, '');
  s = s.replace(/[.!?]+$/, '').trim();
  if (!s) return 'Untitled Task';
  // Preserve "my " nicely or normalize leading capital
  s = s.replace(/^my\s+/i, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function inferPriority(text: string): Priority {
  const lower = text.toLowerCase();
  if (/\b(urgent|asap|critical|immediately|emergency)\b/.test(lower)) return 'urgent';
  if (/\b(high|important|hackathon|exam|interview|deadline|assignment|presentation)\b/.test(lower)) {
    return 'high';
  }
  if (/\b(low|optional|whenever|later)\b/.test(lower)) return 'low';
  return 'medium';
}

function splitMultiTasks(prompt: string): string[] {
  let body = prompt.trim();
  body = body.replace(
    /^(?:i\s+(?:have\s+to|need\s+to|must|want\s+to)|plan\s+my\s+day(?:\s+for)?|create\s+a?\s*task\s*list(?:\s+for|\s+with|:)?|add\s+tasks?:?)\s*/i,
    '',
  );
  body = body.replace(/\s+(?:today|tomorrow|next week)[.!?]*$/i, '').trim();

  // Split by commas, semicolons, " and ", " then ", " also "
  const parts = body
    .split(/(?:,|;|\band\b|\bthen\b|\balso\b)/i)
    .map((p) => cleanTaskPhrase(p))
    .filter((p) => p.length > 2 && p !== 'Untitled Task');

  return Array.from(new Set(parts));
}

function buildKnowledgeAnswer(prompt: string): { title: string; answer: string; bullets: string[] } {
  const lower = prompt.toLowerCase();
  if (lower.includes('artificial intelligence') || /\bai\b/.test(lower)) {
    return {
      title: 'Artificial Intelligence — Overview',
      answer:
        'Artificial Intelligence (AI) refers to computer systems designed to perform tasks that typically require human intelligence—such as perception, language understanding, reasoning, planning, and decision-making.',
      bullets: [
        'Narrow AI powers focused tasks like speech recognition, recommendations, and structured workflow assistants.',
        'Machine Learning & Deep Learning enable models to learn patterns from data instead of hard-coded rules.',
        'Large Language Models (LLMs) interpret natural-language intent and produce structured tool calls or explanations.',
        'Human-in-the-loop safeguards validate permissions, schemas, and confirmations before executing real actions.',
      ],
    };
  }

  if (lower.includes('machine learning')) {
    return {
      title: 'Machine Learning Algorithms',
      answer:
        'Machine Learning enables software to improve predictions and decisions from experience without explicit programming for every edge case.',
      bullets: [
        'Supervised Learning: Linear/Logistic Regression, Decision Trees, Random Forests, Gradient Boosting, SVMs.',
        'Unsupervised Learning: K-Means Clustering, PCA (Dimensionality Reduction), Anomaly Detection.',
        'Reinforcement Learning: Agents learning optimal policies through reward signals.',
      ],
    };
  }

  return {
    title: 'InteractAI Assistant Response',
    answer: `Here is a concise explanation for "${prompt}": Break the topic into core principles, practical examples, and verification checks. Notice that InteractAI operates in Demo Mode (Local NLP Engine) until a GEMINI_API_KEY is configured in .env for open-ended generative reasoning.`,
    bullets: [
      'Core concept: Natural-language intent maps cleanly to structured explanations without unnecessary forms.',
      'Tip: Connect GEMINI_API_KEY in backend/.env to unlock full Gemini generative Q&A across any domain.',
    ],
  };
}

function draftNoteContent(topic: string): { title: string; category: string; content: string } {
  const cleanTopic = topic.trim().replace(/[.!?]+$/, '');
  const lower = cleanTopic.toLowerCase();

  if (lower.includes('machine learning')) {
    return {
      title: 'Machine Learning Algorithms Summary',
      category: 'Study',
      content: [
        '# Core Machine Learning Paradigms',
        '',
        '## 1. Supervised Learning (Labelled Data)',
        '- Linear & Logistic Regression: Baseline models for continuous and binary classification.',
        '- Decision Trees & Random Forests: Interpretable non-linear splits and ensemble bagging.',
        '- Gradient Boosting (XGBoost / LightGBM): High accuracy on tabular datasets.',
        '- Support Vector Machines (SVM): Margin maximization with kernel tricks.',
        '',
        '## 2. Unsupervised Learning (Unlabelled Data)',
        '- K-Means & DBSCAN: Customer segmentation and clustering.',
        '- PCA: Dimensionality reduction and variance compression.',
        '',
        '## 3. Evaluation Metrics',
        '- Classification: Precision, Recall, F1-Score, ROC-AUC.',
        '- Regression: RMSE, MAE, R-squared.',
      ].join('\n'),
    };
  }

  if (lower.includes('dsa') || lower.includes('algorithm') || lower.includes('data structure')) {
    return {
      title: `Study Notes: ${cleanTopic}`,
      category: 'Study',
      content: [
        `# ${cleanTopic}`,
        '',
        '- Time & Space Complexity: Analyze Big-O worst and amortized bounds.',
        '- Core Patterns: Sliding Window, Two Pointers, Binary Search, BFS/DFS, Dynamic Programming.',
        '- Practice Checklist: Dry run edge cases (empty input, duplicates, single element).',
      ].join('\n'),
    };
  }

  const titled = cleanTopic.charAt(0).toUpperCase() + cleanTopic.slice(1);
  return {
    title: titled,
    category: lower.includes('meeting') || lower.includes('project') ? 'Work' : 'General',
    content: [
      `# ${titled}`,
      '',
      '## Key Points',
      '- Objective and context summary',
      '- Actionable next steps and open questions',
      '- Supporting references and deadlines',
    ].join('\n'),
  };
}

function extractRequestedChannels(
  prompt: string,
  user: UserProfile,
): NotificationChannel[] {
  const lower = prompt.toLowerCase();
  const explicitlyMentioned: NotificationChannel[] = [];
  if (/\b(sms|text|phone|mobile)\b/.test(lower)) explicitlyMentioned.push('sms');
  if (/\b(email|mail)\b/.test(lower)) explicitlyMentioned.push('email');
  if (/\b(in[- ]app|banner|app)\b/.test(lower)) explicitlyMentioned.push('in_app');

  if (explicitlyMentioned.length > 0) {
    if (!explicitlyMentioned.includes('in_app')) {
      explicitlyMentioned.unshift('in_app');
    }
    return Array.from(new Set(explicitlyMentioned));
  }

  const defaults = user.notification_preferences?.defaultChannels;
  return Array.isArray(defaults) && defaults.length > 0 ? defaults : ['in_app', 'email'];
}

export async function runLocalDemoNlp(
  repo: DataRepository,
  input: AiTurnInput,
  snapshot: InteractionSnapshot,
): Promise<AiStructuredResponse> {
  const prompt = input.prompt.trim();
  const lower = prompt.toLowerCase();
  const datePhrase = /\btomorrow\b/i.test(lower)
    ? 'tomorrow'
    : /\bnext week\b/i.test(lower)
      ? 'next_week'
      : 'today';
  const resolvedDate = resolveRelativeDate(datePhrase, input.timezone);
  const localToday = getLocalDateParts(new Date(), input.timezone);

  // 0. Credits & Voucher Rewards queries
  if (
    /\b(credits?|points?|vouchers?|rewards?|redeem|unlock.*voucher|streak)\b/i.test(lower) &&
    !/\b(create|add)\s+(a\s+)?task\b/i.test(lower)
  ) {
    const overview = await getRewardsOverview(repo, input.user.id);
    const matchingVoucher = VOUCHER_CATALOG.find(
      (v) =>
        lower.includes(v.id) ||
        lower.includes(v.title.toLowerCase()) ||
        v.brand
          .toLowerCase()
          .split('/')
          .some((b) => lower.includes(b.trim())),
    );

    if (matchingVoucher && /\b(redeem|unlock|claim|buy)\b/i.test(lower)) {
      return {
        response_type: 'proposal',
        message: `Ready to unlock **"${matchingVoucher.title}"** (${matchingVoucher.valueLabel}) for **${matchingVoucher.costCredits} credits**? Your current balance is ${overview.creditsBalance} credits.`,
        intent: 'redeem_voucher',
        status: 'requires_confirmation',
        requires_confirmation: true,
        engine: 'local_demo_nlp',
        ui: {
          type: 'confirmation_dialog',
          title: `Unlock ${matchingVoucher.title}`,
          subtitle: `${matchingVoucher.brand} • ${matchingVoucher.costCredits} credits`,
          data: {
            severity: 'warning',
            actionLabel: `Redeem for ${matchingVoucher.costCredits} Credits`,
            targetTitle: matchingVoucher.title,
            description: `${matchingVoucher.description} (Current balance: ${overview.creditsBalance} credits).`,
          },
        },
        action: {
          name: 'redeem_voucher',
          arguments: { voucherId: matchingVoucher.id },
        },
      };
    }

    return {
      response_type: 'informational',
      message: `You have **${overview.creditsBalance} credits** (${overview.lifetimeCredits} lifetime earned, **${overview.streakCount}-day streak**) and **${overview.unlockedVouchers.length} unlocked vouchers**. Complete high or urgent tasks to earn up to +75 credits each!`,
      intent: 'get_rewards_summary',
      status: 'ready',
      requires_confirmation: false,
      engine: 'local_demo_nlp',
      ui: {
        type: 'rewards_card',
        title: 'Credits & Voucher Marketplace',
        subtitle: `${overview.creditsBalance} credits available • ${overview.potentialPendingCredits} pts in pending tasks`,
        data: overview,
      },
      suggested_followups: [
        'What should I work on first?',
        'Summarize my tasks',
      ],
    };
  }

  // 1. Handle follow-up answer to a pending reminder clarification (e.g., user answers "5 PM")
  if (snapshot.contextState.pendingClarification?.intent === 'create_reminder') {
    const timeParsed = parseTimeString(prompt);
    if (timeParsed) {
      const partial = snapshot.contextState.pendingClarification.partialData;
      const title = String(partial.title ?? 'Reminder');
      const targetDate = String(partial.date ?? resolvedDate);
      const channels = Array.isArray(partial.channels)
        ? (partial.channels as NotificationChannel[])
        : extractRequestedChannels(prompt, input.user);
      const time24 = `${String(timeParsed.hours).padStart(2, '0')}:${String(timeParsed.minutes).padStart(2, '0')}`;
      const isoDatetime = combineLocalDateAndTime(targetDate, time24, input.tzOffsetMinutes);
      const chText = channels.map((c) => (c === 'sms' ? 'SMS' : c === 'email' ? 'Email' : 'In-App')).join(' & ');

      await updateConversationContext(repo, input.user.id, input.conversationId, {
        pendingClarification: undefined,
      });

      return {
        response_type: 'proposal',
        message: `Got it! Please confirm this reminder for **${targetDate} at ${time24}** via **${chText}**.`,
        intent: 'create_reminder',
        status: 'requires_confirmation',
        requires_confirmation: true,
        engine: 'local_demo_nlp',
        ui: {
          type: 'reminder_card',
          title: 'Confirm Multi-Channel Reminder',
          subtitle: `${targetDate} • ${time24} (${chText})`,
          data: {
            reminder: {
              title,
              reminder_datetime: isoDatetime,
              date: targetDate,
              time: time24,
              status: 'upcoming',
              channels,
              recipient_email: input.user.email,
              recipient_phone: input.user.notification_preferences?.phoneNumber ?? '',
            },
            editable: true,
          },
        },
        action: {
          name: 'create_reminder',
          arguments: {
            title,
            reminder_datetime: isoDatetime,
            status: 'upcoming',
            channels,
            recipient_email: input.user.email,
            recipient_phone: input.user.notification_preferences?.phoneNumber || null,
          },
        },
      };
    }
  }

  // 2. Contextual recommendation: "What should I work on first?" / "prioritize"
  if (
    /what should i (?:work on|do|start) first|which task first|prioritize my|recommend.*task/i.test(
      lower,
    )
  ) {
    const activeTasks = snapshot.tasks.filter((t) => t.status !== 'completed');
    if (activeTasks.length === 0) {
      return {
        response_type: 'informational',
        message:
          'You currently have no pending tasks! Tell me what you want to accomplish today or tomorrow and I will build a plan for you.',
        intent: 'prioritize_tasks',
        status: 'ready',
        requires_confirmation: false,
        engine: 'local_demo_nlp',
        ui: {
          type: 'summary_card',
          title: 'Workspace Clear',
          data: {
            highlights: ['0 pending tasks in your database.'],
            recommendation: 'Add a task or ask me to plan your day tomorrow.',
          },
        },
      };
    }

    const sorted = [...activeTasks].sort((a, b) => {
      const pDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      if (pDiff !== 0) return pDiff;
      const aDate = a.due_date ?? '9999';
      const bDate = b.due_date ?? '9999';
      return aDate.localeCompare(bDate);
    });
    const top = sorted[0]!;
    const runnersUp = sorted.slice(1, 4);

    return {
      response_type: 'informational',
      message: `Based on your saved tasks, start with **"${top.title}"** (${top.priority.toUpperCase()} priority${top.scheduled_start ? `, scheduled ${top.scheduled_start}` : ''}).`,
      intent: 'prioritize_tasks',
      status: 'ready',
      requires_confirmation: false,
      engine: 'local_demo_nlp',
      ui: {
        type: 'summary_card',
        title: 'Recommended First Task',
        subtitle: `Evaluated ${activeTasks.length} active tasks from database`,
        data: {
          topTask: top,
          recommendation: `Start with "${top.title}" — Priority: ${top.priority.toUpperCase()}${top.due_date ? ` • Due ${top.due_date.slice(0, 10)}` : ''}.`,
          highlights: [
            `#1 Focus: ${top.title} (${top.priority})`,
            ...runnersUp.map((t, idx) => `#${idx + 2} Next: ${t.title} (${t.priority})`),
          ],
        },
      },
      suggested_followups: [
        `Mark "${top.title}" as in progress`,
        'Show all my tasks',
        'Show my calendar',
      ],
    };
  }

  // 3. Follow-up context update: "Make its priority high" / "Set priority to urgent" / "Mark it completed"
  if (
    /\b(make|set|change|update)\b.*\b(priority|status)\b/i.test(lower) ||
    /\bmark\s+(?:it|that|this|the task|".+")\s+(?:as\s+)?(completed|done|in progress|pending)\b/i.test(
      lower,
    )
  ) {
    const priorityMatch = lower.match(/\b(urgent|high|medium|low)\b/);
    const statusMatch = lower.match(/\b(completed|done|in progress|in_progress|pending)\b/);
    const quotedTitle = prompt.match(/"([^"]+)"/)?.[1];
    const targetTask = resolveContextualTask(snapshot, undefined, quotedTitle);

    if (!targetTask) {
      return {
        response_type: 'clarification',
        message: 'I could not find a task to update. Could you tell me the exact task title?',
        intent: 'update_task',
        status: 'needs_clarification',
        requires_confirmation: false,
        missing_fields: ['task_title'],
        engine: 'local_demo_nlp',
      };
    }

    const patch: { priority?: Priority; status?: TaskRecord['status'] } = {};
    if (priorityMatch?.[1]) {
      patch.priority = priorityMatch[1] as Priority;
    }
    if (statusMatch?.[1]) {
      const s = statusMatch[1].replace(/\s+/g, '_');
      patch.status = s === 'done' ? 'completed' : (s as TaskRecord['status']);
    }

    const result = await executeApprovedAction(repo, input.user.id, {
      actionName: 'update_task',
      arguments: { id: targetTask.id, ...patch },
      confirmed: true,
      conversationId: input.conversationId,
    });

    return {
      response_type: 'completed',
      message: result.message,
      intent: 'update_task',
      status: 'executed',
      requires_confirmation: false,
      engine: 'local_demo_nlp',
      ui: result.ui,
      suggested_followups: ['What should I work on first?', 'Show all my tasks'],
    };
  }

  // 4. Delete confirmation flow (destructive action -> ALWAYS require explicit confirmation!)
  if (/\b(delete|remove)\b.*\b(task|note|reminder)\b/i.test(lower) || /\bdelete (?:it|that)\b/i.test(lower)) {
    const targetTask = resolveContextualTask(snapshot);
    if (targetTask) {
      return {
        response_type: 'proposal',
        message: `Are you sure you want to permanently delete task **"${targetTask.title}"**? This action cannot be undone.`,
        intent: 'delete_task',
        status: 'requires_confirmation',
        requires_confirmation: true,
        engine: 'local_demo_nlp',
        ui: {
          type: 'confirmation_dialog',
          title: 'Confirm Destructive Action',
          subtitle: 'Permanent deletion requires explicit approval',
          data: {
            severity: 'danger',
            actionLabel: 'Delete Task',
            targetTitle: targetTask.title,
            description: `Task "${targetTask.title}" (Priority: ${targetTask.priority}) will be permanently removed from your database.`,
          },
        },
        action: {
          name: 'delete_task',
          arguments: { id: targetTask.id, title: targetTask.title },
        },
      };
    }
  }

  // 5. Reminder intent ("Remind me to ... via SMS and email")
  if (/\bremind(?:\s+me)?\b|\bset a reminder\b/i.test(lower)) {
    const timeParsed = parseTimeString(prompt);
    const channels = extractRequestedChannels(prompt, input.user);
    let title = prompt
      .replace(/^(?:please\s+)?(?:remind\s+me\s+(?:to\s+)?|set\s+a?\s*reminder\s+(?:to|for)?\s*)/i, '')
      .replace(
        /\b(?:via|by|over|through|on)\s+(?:sms|text|email|mail|in-app|and|,|\s)+/gi,
        ' ',
      )
      .replace(/\b(?:at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?|today|tomorrow|next week)\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/[.!?]+$/, '')
      .trim();

    if (!title) title = 'Scheduled reminder';
    title = title.charAt(0).toUpperCase() + title.slice(1);
    const chText = channels.map((c) => (c === 'sms' ? 'SMS' : c === 'email' ? 'Email' : 'In-App')).join(', ');

    if (!timeParsed) {
      await updateConversationContext(repo, input.user.id, input.conversationId, {
        pendingClarification: {
          intent: 'create_reminder',
          partialData: { title, date: resolvedDate, channels },
          missingFields: ['time'],
        },
      });

      return {
        response_type: 'clarification',
        message: `I resolved the date to **${resolvedDate}** (${input.timezone}) with **${chText}** delivery. What time should I trigger the reminder for **"${title}"**?`,
        intent: 'create_reminder',
        status: 'needs_clarification',
        requires_confirmation: false,
        missing_fields: ['time'],
        clarification_questions: ['What time should this reminder trigger (e.g., 9:00 AM or 5:30 PM)?'],
        engine: 'local_demo_nlp',
        ui: {
          type: 'input_form',
          title: 'Reminder Time Needed',
          subtitle: `For "${title}" on ${resolvedDate} (${chText})`,
          data: {
            targetAction: 'create_reminder',
            channels,
            fields: [
              { name: 'title', label: 'Reminder Title', type: 'text', defaultValue: title, required: true },
              { name: 'date', label: 'Date', type: 'date', defaultValue: resolvedDate, required: true },
              { name: 'time', label: 'Time', type: 'time', defaultValue: '09:00', required: true },
            ],
          },
        },
      };
    }

    const time24 = `${String(timeParsed.hours).padStart(2, '0')}:${String(timeParsed.minutes).padStart(2, '0')}`;
    const isoDatetime = combineLocalDateAndTime(resolvedDate, time24, input.tzOffsetMinutes);

    return {
      response_type: 'proposal',
      message: `Ready to schedule your reminder **"${title}"** for **${resolvedDate} at ${time24}** via **${chText}**.`,
      intent: 'create_reminder',
      status: 'requires_confirmation',
      requires_confirmation: true,
      engine: 'local_demo_nlp',
      ui: {
        type: 'reminder_card',
        title: 'Confirm Multi-Channel Reminder',
        subtitle: `${resolvedDate} • ${time24} (${chText})`,
        data: {
          reminder: {
            title,
            reminder_datetime: isoDatetime,
            date: resolvedDate,
            time: time24,
            status: 'upcoming',
            channels,
            recipient_email: input.user.email,
            recipient_phone: input.user.notification_preferences?.phoneNumber ?? '',
          },
          editable: true,
        },
      },
      action: {
        name: 'create_reminder',
        arguments: {
          title,
          reminder_datetime: isoDatetime,
          status: 'upcoming',
          channels,
          recipient_email: input.user.email,
          recipient_phone: input.user.notification_preferences?.phoneNumber || null,
        },
      },
    };
  }

  // 6. Multi-task / Daily Planning ("I have to complete my DSA assignment, revise mathematics...", "Plan my day tomorrow")
  const hasMultipleClauses =
    (lower.includes(',') || /\band\b/i.test(lower)) &&
    /\b(have to|need to|must|plan|organize|prepare|complete|revise|study|submit|finish|build|tasks?)\b/i.test(
      lower,
    );
  const isPlanDay = /\b(plan|organize|schedule)\s+(my|the)\s+(day|tomorrow|today|schedule)\b/i.test(lower);

  if (hasMultipleClauses || isPlanDay) {
    let extractedTitles = splitMultiTasks(prompt);

    if (isPlanDay && extractedTitles.length === 0) {
      // Pull existing pending tasks or build sensible structure
      const pending = snapshot.tasks.filter((t) => t.status !== 'completed');
      if (pending.length > 0) {
        extractedTitles = pending.slice(0, 4).map((t) => t.title);
      } else {
        extractedTitles = [
          'Morning deep-work focus block',
          'Review priority tasks & messages',
          'Afternoon project execution sprint',
          'End-of-day wrap-up & tomorrow prep',
        ];
      }
    }

    const plannedTasks = extractedTitles.slice(0, 8).map((title, idx) => {
      const slot = DEFAULT_SLOTS[idx % DEFAULT_SLOTS.length]!;
      return {
        title,
        description: `Planned via InteractAI for ${resolvedDate}`,
        priority: inferPriority(title),
        status: 'pending' as const,
        due_date: combineLocalDateAndTime(resolvedDate, slot.start, input.tzOffsetMinutes),
        scheduled_start: slot.start,
        scheduled_end: slot.end,
      };
    });

    return {
      response_type: 'proposal',
      message: `I identified **${plannedTasks.length} tasks** for **${resolvedDate}** (${input.timezone}). Adjust priorities or time blocks below, then confirm to save them to your workspace.`,
      intent: isPlanDay ? 'plan_day' : 'create_tasks_batch',
      status: 'requires_confirmation',
      requires_confirmation: true,
      engine: 'local_demo_nlp',
      ui: {
        type: 'daily_planner',
        title: `Interactive Daily Planner — ${resolvedDate}`,
        subtitle: 'Edit priorities, titles, or time slots before saving',
        data: {
          date: resolvedDate,
          timezone: input.timezone,
          existingPendingCount: snapshot.tasks.filter((t) => t.status !== 'completed').length,
          tasks: plannedTasks,
        },
      },
      action: {
        name: 'create_tasks_batch',
        arguments: {
          tasks: plannedTasks,
        },
      },
      suggested_followups: [
        'What should I work on first?',
        'Show my calendar',
      ],
    };
  }

  // 7. Single Task Creation ("Create a task to study DSA")
  if (/\b(create|add|new|make)\s+(a\s+)?task\b/i.test(lower)) {
    let title = prompt
      .replace(/^(?:please\s+)?(?:create|add|make)\s+(?:a\s+)?(?:new\s+)?task\s*(?:to|for|:)?\s*/i, '')
      .replace(/\b(?:with\s+(?:low|medium|high|urgent)\s+priority|today|tomorrow)\b/gi, '')
      .replace(/[.!?]+$/, '')
      .trim();
    if (!title) title = 'New Task';
    title = title.charAt(0).toUpperCase() + title.slice(1);
    const priority = inferPriority(prompt);

    const created = await executeApprovedAction(repo, input.user.id, {
      actionName: 'create_task',
      arguments: {
        title,
        priority,
        status: 'pending',
        due_date: /\btomorrow|today|next week\b/i.test(lower)
          ? combineLocalDateAndTime(resolvedDate, '09:00', input.tzOffsetMinutes)
          : null,
      },
      confirmed: true,
      conversationId: input.conversationId,
    });

    return {
      response_type: 'completed',
      message: `Task **"${title}"** created with ${priority} priority.`,
      intent: 'create_task',
      status: 'executed',
      requires_confirmation: false,
      engine: 'local_demo_nlp',
      ui: created.ui,
      suggested_followups: ['Make its priority high', 'What should I work on first?'],
    };
  }

  // 8. List / Summarize Tasks / Progress
  if (/\b(list|show|view|summarize|summary of)\b.*\btasks?\b|\bmy progress\b/i.test(lower)) {
    const tasks = snapshot.tasks;
    const completed = tasks.filter((t) => t.status === 'completed').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
    const pending = tasks.filter((t) => t.status === 'pending').length;

    if (lower.includes('summarize') || lower.includes('summary') || lower.includes('progress')) {
      return {
        response_type: 'informational',
        message: `You have **${tasks.length} total tasks**: ${completed} completed, ${inProgress} in progress, and ${pending} pending.`,
        intent: 'summarize_tasks',
        status: 'ready',
        requires_confirmation: false,
        engine: 'local_demo_nlp',
        ui: {
          type: 'progress_indicator',
          title: 'Task Completion Summary',
          subtitle: `${localToday.isoDate} • ${input.timezone}`,
          data: {
            total: tasks.length,
            completed,
            inProgress,
            pending,
            tasks: tasks.slice(0, 6),
          },
        },
        suggested_followups: ['What should I work on first?', 'Plan my day tomorrow'],
      };
    }

    return {
      response_type: 'informational',
      message: `Here are your ${tasks.length} saved tasks.`,
      intent: 'list_tasks',
      status: 'ready',
      requires_confirmation: false,
      engine: 'local_demo_nlp',
      ui: {
        type: 'task_list',
        title: 'Your Saved Tasks',
        subtitle: `${tasks.length} items`,
        data: { tasks, saved: true },
      },
    };
  }

  // 9. Note Creation / Organize / Search Notes
  if (/\b(create|write|draft|make|take)\s+(a\s+)?note\b/i.test(lower)) {
    const topic =
      prompt
        .replace(/^(?:please\s+)?(?:create|write|draft|make|take)\s+(?:a\s+)?note\s*(?:about|on|for|:)?\s*/i, '')
        .trim() || 'Quick Study Note';
    const draft = draftNoteContent(topic);

    return {
      response_type: 'proposal',
      message: `I drafted an editable note on **"${draft.title}"**. Review or customize it below, then click Save Note.`,
      intent: 'create_note',
      status: 'requires_confirmation',
      requires_confirmation: true,
      engine: 'local_demo_nlp',
      ui: {
        type: 'note_card',
        title: 'Review & Save Note Draft',
        subtitle: `Suggested category: ${draft.category}`,
        data: {
          note: draft,
          editable: true,
        },
      },
      action: {
        name: 'create_note',
        arguments: draft,
      },
    };
  }

  if (/\b(organize|search|find|show|list)\b.*\bnotes?\b/i.test(lower)) {
    const notes = snapshot.notes;
    return {
      response_type: 'informational',
      message: `You have **${notes.length} notes** organized across categories. Here is an overview table:`,
      intent: 'search_notes',
      status: 'ready',
      requires_confirmation: false,
      engine: 'local_demo_nlp',
      ui: {
        type: 'table',
        title: 'Notes Directory',
        subtitle: `${notes.length} saved notes`,
        data: {
          columns: ['Title', 'Category', 'Preview', 'Updated'],
          rows: notes.map((n) => [
            n.title,
            n.category,
            n.content.slice(0, 72) + (n.content.length > 72 ? '...' : ''),
            n.updated_at.slice(0, 10),
          ]),
        },
      },
      suggested_followups: ['Create a note about machine learning algorithms'],
    };
  }

  // 10. Calendar view
  if (/\b(calendar|schedule|week|upcoming)\b/i.test(lower)) {
    return {
      response_type: 'informational',
      message: `Here is your interactive schedule combining saved tasks and upcoming in-app reminders.`,
      intent: 'calendar_view',
      status: 'ready',
      requires_confirmation: false,
      engine: 'local_demo_nlp',
      ui: {
        type: 'calendar_view',
        title: 'Schedule & Calendar Overview',
        subtitle: `Timezone: ${input.timezone}`,
        data: {
          focusDate: localToday.isoDate,
          tasks: snapshot.tasks,
          reminders: snapshot.reminders,
        },
      },
    };
  }

  // 11. General Informational Question (no unnecessary task forms!)
  const knowledge = buildKnowledgeAnswer(prompt);
  return {
    response_type: 'informational',
    message: knowledge.answer,
    intent: 'general_question',
    status: 'ready',
    requires_confirmation: false,
    engine: 'local_demo_nlp',
    ui: {
      type: 'text_card',
      title: knowledge.title,
      data: {
        body: knowledge.answer,
        bullets: knowledge.bullets,
      },
    },
    suggested_followups: [
      'Plan my day tomorrow',
      'Create a note about machine learning algorithms',
      'What should I work on first?',
    ],
  };
}
