import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { sanitizeText } from '../utils/sanitize.js';

export const conversationsRouter = Router();

conversationsRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const conversations = await auth.repo.listConversations(auth.userId);
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const body = z.object({ title: z.string().max(200).optional() }).parse(req.body ?? {});
    const conversation = await auth.repo.createConversation(
      auth.userId,
      body.title ? sanitizeText(body.title, 200) : 'New Conversation',
    );
    res.status(201).json({ conversation, messages: [] });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const id = String(req.params.id);
    const conversation = await auth.repo.getConversation(auth.userId, id);
    if (!conversation) throw new HttpError(404, 'Conversation not found.');
    const messages = await auth.repo.listMessages(auth.userId, id);
    res.json({ conversation, messages });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const id = String(req.params.id);
    const body = z.object({ title: z.string().min(1).max(200) }).parse(req.body);
    const updated = await auth.repo.updateConversation(auth.userId, id, {
      title: sanitizeText(body.title, 200),
    });
    if (!updated) throw new HttpError(404, 'Conversation not found.');
    res.json({ conversation: updated });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const id = String(req.params.id);
    const deleted = await auth.repo.deleteConversation(auth.userId, id);
    if (!deleted) throw new HttpError(404, 'Conversation not found.');
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.delete('/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const id = String(req.params.id);
    const cleared = await auth.repo.clearMessages(auth.userId, id);
    if (!cleared) throw new HttpError(404, 'Conversation not found.');
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});
