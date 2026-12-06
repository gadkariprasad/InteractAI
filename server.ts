import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { config } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { actionsRouter } from './routes/actions.routes.js';
import { aiRouter } from './routes/ai.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { conversationsRouter } from './routes/conversations.routes.js';
import { domainRouter } from './routes/domain.routes.js';
import { rewardsRouter } from './routes/rewards.routes.js';

const isServerless =
  process.env.NETLIFY === 'true' || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);

export function createApp() {
  const app = express();

  // Behind Netlify's proxy the real client IP is in X-Forwarded-For; without this the
  // rate limiter would see every visitor as the same address.
  if (isServerless) {
    app.set('trust proxy', 1);
  }

  const allowedOrigins = [
    ...config.frontendOrigin.split(',').map((o) => o.trim()).filter(Boolean),
    ...(process.env.URL ? [process.env.URL] : []),
    ...(process.env.DEPLOY_PRIME_URL ? [process.env.DEPLOY_PRIME_URL] : []),
  ];

  app.use(helmet());
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  // Normalize Netlify Functions prefix so both /api/* and /.netlify/functions/api/* resolve identically
  app.use((req, _res, next) => {
    if (req.url.startsWith('/.netlify/functions/api')) {
      const rest = req.url.slice('/.netlify/functions/api'.length);
      req.url = `/api${rest.startsWith('/') ? rest : `/${rest}`}`;
    }
    next();
  });

  const limiter = rateLimit({
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitMaxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many requests. Please slow down and try again shortly.',
      code: 'RATE_LIMITED',
    },
  });
  app.use('/api', limiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'InteractAI API',
      mode: config.mode,
      geminiConfigured: config.geminiConfigured,
      supabaseConfigured: config.supabaseConfigured,
      smsConfigured: config.smsConfigured,
      emailConfigured: config.emailConfigured,
      geminiModel: config.geminiConfigured ? config.geminiModel : null,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/actions', actionsRouter);
  app.use('/api/conversations', conversationsRouter);
  app.use('/api/rewards', rewardsRouter);
  app.use('/api', domainRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found', code: 'NOT_FOUND' });
  });

  app.use(errorHandler);
  return app;
}

if (!isServerless) {
  const entryFile = process.argv[1]?.replace(/\\/g, '/').split('/').pop() ?? '';
  const isEntrypoint = Boolean(entryFile) && (import.meta.url ?? '').endsWith(entryFile);

  if (isEntrypoint || process.env.VITEST !== 'true') {
    const app = createApp();
    app.listen(config.port, () => {
      console.log(
        `[InteractAI Backend] Listening on http://localhost:${config.port} | Mode: ${config.mode.toUpperCase()} (Gemini: ${config.geminiConfigured ? 'Live' : 'Demo NLP'}, Supabase: ${config.supabaseConfigured ? 'Live RLS' : 'Demo Store'})`,
      );
    });
  }
}
