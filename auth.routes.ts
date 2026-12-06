import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { UpdateUserPreferencesArgsSchema } from '../schemas/aiResponse.schema.js';
import { demoRepository } from '../services/storage/index.js';
import { sanitizeText } from '../utils/sanitize.js';

export const authRouter = Router();

authRouter.post('/demo-login', async (_req, res, next) => {
  try {
    if (config.supabaseConfigured) {
      throw new HttpError(
        403,
        'Supabase authentication is active. Please sign in or create an account.',
        'DEMO_AUTH_DISABLED',
      );
    }
    const result = await demoRepository.demoQuickLogin();
    res.json({
      mode: 'demo',
      accessToken: result.token,
      user: result.user,
    });
  } catch (err) {
    next(err);
  }
});

const SignUpSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(128),
  fullName: z.string().min(1).max(120),
  timezone: z.string().max(80).optional(),
});

authRouter.post('/signup', async (req, res, next) => {
  try {
    if (config.supabaseConfigured) {
      throw new HttpError(
        400,
        'Use the Supabase client auth flow when Supabase is configured.',
        'USE_SUPABASE_CLIENT',
      );
    }
    const body = SignUpSchema.parse(req.body);
    const result = await demoRepository.demoSignUp(
      body.email,
      body.password,
      sanitizeText(body.fullName, 120),
      body.timezone ?? 'UTC',
    );
    res.status(201).json({
      mode: 'demo',
      accessToken: result.token,
      user: result.user,
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('already exists')) {
      next(new HttpError(409, err.message, 'EMAIL_EXISTS'));
      return;
    }
    next(err);
  }
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

authRouter.post('/login', async (req, res, next) => {
  try {
    if (config.supabaseConfigured) {
      throw new HttpError(
        400,
        'Use the Supabase client auth flow when Supabase is configured.',
        'USE_SUPABASE_CLIENT',
      );
    }
    const body = LoginSchema.parse(req.body);
    const result = await demoRepository.demoLogin(body.email, body.password);
    res.json({
      mode: 'demo',
      accessToken: result.token,
      user: result.user,
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('Invalid email')) {
      next(new HttpError(401, err.message, 'INVALID_CREDENTIALS'));
      return;
    }
    next(err);
  }
});

const ResetSchema = z.object({
  email: z.string().email(),
  newPassword: z.string().min(6).max(128).optional(),
});

authRouter.post('/reset-password', async (req, res, next) => {
  try {
    if (config.supabaseConfigured) {
      throw new HttpError(400, 'Use Supabase password reset email flow.');
    }
    const body = ResetSchema.parse(req.body);
    if (!body.newPassword) {
      res.json({
        success: true,
        message: 'Demo Mode: Submit a new password to reset this local demo account immediately.',
      });
      return;
    }
    const ok = await demoRepository.demoResetPassword(body.email, body.newPassword);
    if (!ok) {
      throw new HttpError(404, 'No demo account found with that email address.');
    }
    res.json({
      success: true,
      message: 'Demo account password updated. You can now sign in with your new password.',
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, async (req, res, next) => {
  try {
    if (req.auth?.authMode === 'demo') {
      await demoRepository.revokeDemoToken(req.auth.accessToken);
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/profile', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const profile = await auth.repo.getProfile(auth.userId);
    if (!profile) {
      throw new HttpError(404, 'Profile not found.');
    }
    res.json({ profile });
  } catch (err) {
    next(err);
  }
});

authRouter.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const patch = UpdateUserPreferencesArgsSchema.parse(req.body);
    const profile = await auth.repo.updateProfile(auth.userId, {
      ...patch,
      full_name: patch.full_name ? sanitizeText(patch.full_name, 120) : undefined,
    });
    res.json({ profile });
  } catch (err) {
    next(err);
  }
});
