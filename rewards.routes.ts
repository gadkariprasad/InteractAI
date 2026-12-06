import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import {
  awardFocusSprintCredits,
  getRewardsOverview,
  redeemVoucherById,
} from '../services/rewards/rewardsService.js';
import { sanitizeText } from '../utils/sanitize.js';

export const rewardsRouter = Router();

rewardsRouter.get('/overview', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const overview = await getRewardsOverview(auth.repo, auth.userId);
    res.json(overview);
  } catch (err) {
    next(err);
  }
});

const RedeemSchema = z.object({
  voucherId: z.string().trim().min(1).max(80),
});

rewardsRouter.post('/redeem', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const body = RedeemSchema.parse(req.body);
    const result = await redeemVoucherById(auth.repo, auth.userId, body.voucherId);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

const FocusCompleteSchema = z.object({
  minutes: z.number().min(1).max(120).default(25),
  taskTitle: z.string().max(240).optional(),
});

rewardsRouter.post('/focus-complete', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const body = FocusCompleteSchema.parse(req.body);
    const cleanTitle = body.taskTitle ? sanitizeText(body.taskTitle, 240) : undefined;
    const result = await awardFocusSprintCredits(auth.repo, auth.userId, body.minutes, cleanTitle);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

const MarkUsedSchema = z.object({
  used: z.boolean(),
});

rewardsRouter.patch('/vouchers/:id/used', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const body = MarkUsedSchema.parse(req.body);
    const updated = await auth.repo.markVoucherUsed(auth.userId, String(req.params.id), body.used);
    if (!updated) {
      res.status(404).json({ error: 'Unlocked voucher not found.' });
      return;
    }
    res.json({ voucher: updated });
  } catch (err) {
    next(err);
  }
});
