import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { processAiInteraction } from '../services/ai/aiService.js';
import { sanitizeText } from '../utils/sanitize.js';

export const aiRouter = Router();

const InteractBodySchema = z.object({
  prompt: z.string().min(1).max(4000),
  conversationId: z.string().optional(),
  timezone: z.string().max(80).optional(),
  tzOffsetMinutes: z.number().int().min(-840).max(840).optional(),
});

aiRouter.post('/interact', requireAuth, async (req, res, next) => {
  const abortController = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  try {
    const auth = req.auth!;
    const body = InteractBodySchema.parse(req.body);
    const cleanPrompt = sanitizeText(body.prompt, 4000);
    if (!cleanPrompt) {
      throw new HttpError(400, 'Prompt cannot be empty.');
    }

    const profile = await auth.repo.getProfile(auth.userId);
    if (!profile) {
      throw new HttpError(404, 'User profile not found.');
    }

    let conversationId = body.conversationId;
    if (!conversationId) {
      const created = await auth.repo.createConversation(auth.userId, cleanPrompt.slice(0, 52));
      conversationId = created.id;
    }

    const result = await processAiInteraction({
      repo: auth.repo,
      user: profile,
      conversationId,
      prompt: cleanPrompt,
      timezone: body.timezone ?? profile.timezone,
      tzOffsetMinutes: body.tzOffsetMinutes ?? 0,
      abortSignal: abortController.signal,
    });

    res.json(result);
  } catch (err) {
    if (abortController.signal.aborted) {
      return;
    }
    next(err);
  }
});
