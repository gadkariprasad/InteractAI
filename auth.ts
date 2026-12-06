import { createClient } from '@supabase/supabase-js';
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config/env.js';
import { demoRepository } from '../services/storage/index.js';
import type { DataRepository } from '../services/storage/repository.types.js';
import { SupabaseRepository } from '../services/storage/supabaseRepository.js';

export interface AuthContext {
  userId: string;
  email: string;
  accessToken: string;
  authMode: 'supabase' | 'demo';
  repo: DataRepository;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Authentication required. Empty Bearer token.' });
      return;
    }

    if (config.supabaseConfigured) {
      const supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data.user) {
        res.status(401).json({ error: 'Invalid or expired Supabase session.' });
        return;
      }

      req.auth = {
        userId: data.user.id,
        email: data.user.email ?? '',
        accessToken: token,
        authMode: 'supabase',
        repo: new SupabaseRepository(token),
      };
      next();
      return;
    }

    // Demo Mode (only active when Supabase credentials are not configured)
    if (!token.startsWith('demo_')) {
      res.status(401).json({ error: 'Invalid demo session token.' });
      return;
    }

    const user = await demoRepository.resolveDemoToken(token);
    if (!user) {
      res.status(401).json({ error: 'Demo session expired or not found. Please sign in again.' });
      return;
    }

    req.auth = {
      userId: user.id,
      email: user.email,
      accessToken: token,
      authMode: 'demo',
      repo: demoRepository,
    };
    next();
  } catch (err) {
    next(err);
  }
}
