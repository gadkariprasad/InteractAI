import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { getSafeErrorMessage } from '../utils/sanitize.js';

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code ?? 'HTTP_ERROR',
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      issues: err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  const message = getSafeErrorMessage(err);
  console.error('[InteractAI API Error]', err);
  res.status(500).json({
    error: message || 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}
