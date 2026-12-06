import { config } from '../../config/env.js';
import type { AiStructuredResponse } from '../../schemas/aiResponse.schema.js';
import type { UserProfile } from '../../schemas/domain.schema.js';
import { loadInteractionSnapshot, updateConversationContext } from '../context/contextManager.js';
import type { DataRepository } from '../storage/repository.types.js';
import { runGeminiOrchestrator } from './geminiOrchestrator.js';
import { runLocalDemoNlp, type AiTurnInput } from './localDemoNlp.js';

export interface InteractParams {
  repo: DataRepository;
  user: UserProfile;
  conversationId: string;
  prompt: string;
  timezone?: string;
  tzOffsetMinutes?: number;
  abortSignal?: AbortSignal;
}

export interface InteractResult {
  conversationId: string;
  userMessageId: string;
  assistantMessageId: string;
  response: AiStructuredResponse;
}

/**
 * Gemini can be slow, rate-limited or briefly unavailable. Rather than failing the whole request
 * (on Netlify a slow function is killed at ~10s and the user just sees a 502), give Gemini a fixed
 * time budget and fall back to the local engine. The response's `engine` field stays honest.
 */
async function runGeminiWithFallback(
  repo: DataRepository,
  input: AiTurnInput,
  snapshot: Awaited<ReturnType<typeof loadInteractionSnapshot>>,
  clientSignal?: AbortSignal,
): Promise<AiStructuredResponse> {
  const controller = new AbortController();
  const onClientAbort = () => controller.abort();
  clientSignal?.addEventListener('abort', onClientAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), config.geminiTimeoutMs);

  try {
    return await runGeminiOrchestrator(repo, input, snapshot, controller.signal);
  } catch (err) {
    if (clientSignal?.aborted) throw err; // the user cancelled – don't silently re-run
    const reason = controller.signal.aborted
      ? `timed out after ${config.geminiTimeoutMs}ms`
      : err instanceof Error
        ? err.message
        : 'unknown error';
    console.warn(`[AI] Gemini unavailable (${reason}); using local engine for this turn.`);
    return runLocalDemoNlp(repo, input, snapshot);
  } finally {
    clearTimeout(timer);
    clientSignal?.removeEventListener('abort', onClientAbort);
  }
}

export async function processAiInteraction(params: InteractParams): Promise<InteractResult> {
  const timezone = params.timezone || params.user.timezone || 'UTC';
  const tzOffsetMinutes = Number.isFinite(params.tzOffsetMinutes)
    ? Number(params.tzOffsetMinutes)
    : 0;

  let conversation = await params.repo.getConversation(params.user.id, params.conversationId);
  if (!conversation) {
    conversation = await params.repo.createConversation(
      params.user.id,
      params.prompt.slice(0, 48),
    );
  }

  const snapshot = await loadInteractionSnapshot(params.repo, params.user.id, conversation.id);

  // Auto-title new conversations from the first user prompt
  if (
    conversation.title === 'New Conversation' &&
    snapshot.recentMessages.length === 0
  ) {
    const cleanTitle = params.prompt.trim().slice(0, 52) + (params.prompt.length > 52 ? '...' : '');
    await params.repo.updateConversation(params.user.id, conversation.id, { title: cleanTitle });
  }

  const userMsg = await params.repo.addMessage(params.user.id, conversation.id, {
    role: 'user',
    content: params.prompt,
  });

  const turnInput: AiTurnInput = {
    prompt: params.prompt,
    timezone,
    tzOffsetMinutes,
    conversationId: conversation.id,
    user: params.user,
  };

  let aiResponse: AiStructuredResponse;
  if (config.geminiConfigured) {
    aiResponse = await runGeminiWithFallback(params.repo, turnInput, snapshot, params.abortSignal);
  } else {
    aiResponse = await runLocalDemoNlp(params.repo, turnInput, snapshot);
  }

  await updateConversationContext(params.repo, params.user.id, conversation.id, {
    lastIntent: aiResponse.intent,
  });

  const assistantMsg = await params.repo.addMessage(params.user.id, conversation.id, {
    role: 'assistant',
    content: aiResponse.message,
    structured_payload: aiResponse,
  });

  return {
    conversationId: conversation.id,
    userMessageId: userMsg.id,
    assistantMessageId: assistantMsg.id,
    response: aiResponse,
  };
}
