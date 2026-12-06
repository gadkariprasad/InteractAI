import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { executeApprovedAction } from '../services/actions/actionEngine.js';

export const actionsRouter = Router();

const ExecuteActionBodySchema = z.object({
  actionName: z.string().min(1).max(80),
  arguments: z.record(z.unknown()).default({}),
  confirmed: z.boolean().default(false),
  conversationId: z.string().optional(),
  recordMessage: z.boolean().optional().default(true),
});

actionsRouter.post('/execute', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const body = ExecuteActionBodySchema.parse(req.body);

    const result = await executeApprovedAction(auth.repo, auth.userId, {
      actionName: body.actionName,
      arguments: body.arguments,
      confirmed: body.confirmed,
      conversationId: body.conversationId,
    });

    if (body.conversationId && body.recordMessage) {
      const conv = await auth.repo.getConversation(auth.userId, body.conversationId);
      if (conv) {
        await auth.repo.addMessage(auth.userId, body.conversationId, {
          role: 'assistant',
          content: result.message,
          structured_payload: {
            response_type: 'completed',
            message: result.message,
            intent: result.actionName,
            status: 'executed',
            requires_confirmation: false,
            ui: result.ui,
            suggested_followups:
              result.actionName === 'create_tasks_batch' || result.actionName === 'create_task'
                ? ['What should I work on first?', 'Show all my tasks']
                : undefined,
          },
        });
      }
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});
