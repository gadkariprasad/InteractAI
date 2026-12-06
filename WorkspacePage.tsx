import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bot,
  Eraser,
  Headphones,
  Layers,
  Send,
  Sparkles,
  Square,
  User as UserIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AiOrb } from '../components/common/AiOrb';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { DynamicUiRenderer } from '../components/dynamic-ui/DynamicUiRenderer';
import { VoiceMicButton } from '../components/voice/VoiceMicButton';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { apiRequest } from '../services/apiClient';
import type {
  AiStructuredResponse,
  ApprovedActionName,
  ConversationRecord,
  MessageRecord,
} from '../types/interactai';

const QUICK_CHIPS = [
  'I have to complete my DSA assignment, revise mathematics and prepare for my hackathon presentation tomorrow.',
  'What should I work on first?',
  'Remind me to submit my report tomorrow at 5 PM via SMS and email',
  'How many credits do I have and what vouchers can I unlock?',
  'Create a note about machine learning algorithms',
];

function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function WorkspacePage() {
  const { conversationId: paramConvId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, refreshRemindersCheck, refreshProfile, updateProfile } = useAuth();
  const { pushToast } = useToast();

  const [conversation, setConversation] = useState<ConversationRecord | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [selectedUiMessageId, setSelectedUiMessageId] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  // Voice replies are ON unless the user explicitly turned them off.
  const [autoSpeak, setAutoSpeak] = useState<boolean>(user?.voice_preferences?.ttsEnabled ?? true);
  // Hands-free: after each spoken reply the mic re-opens so the user can just keep talking.
  const [handsFree, setHandsFree] = useState(false);
  const autoSpeakRef = useRef(autoSpeak);
  autoSpeakRef.current = autoSpeak;
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const autoPromptRanRef = useRef<string | null>(null);

  const tts = useSpeechSynthesis();
  const { speak: ttsSpeak, stop: ttsStop } = tts;

  const mic = useSpeechRecognition({
    lang: user?.voice_preferences?.sttLang ?? 'en-US',
    onFinalTranscript: (spokenText) => {
      setInputText(spokenText);
      void sendPrompt(spokenText);
    },
    onError: (code) => {
      if (handsFreeRef.current) {
        setHandsFree(false);
        pushToast({
          title: 'Hands-free paused',
          description:
            code === 'no-speech'
              ? "I didn't hear anything. Tap Hands-free to continue."
              : 'Microphone stopped. Tap Hands-free to continue.',
          variant: 'info',
        });
      }
    },
  });
  const micRef = useRef(mic);
  micRef.current = mic;

  const voiceOptions = useCallback(
    () => ({
      rate: user?.voice_preferences?.speechRate ?? 1,
      pitch: user?.voice_preferences?.speechPitch ?? 1,
      volume: user?.voice_preferences?.speechVolume ?? 1,
      voiceName: user?.voice_preferences?.voiceName || undefined,
      lang: user?.voice_preferences?.sttLang,
    }),
    [user?.voice_preferences],
  );

  /** Speak an assistant reply (if voice replies are on) and re-open the mic in hands-free mode. */
  const speakReply = useCallback(
    (text: string) => {
      const reopenMic = () => {
        if (handsFreeRef.current && micRef.current.isSupported) micRef.current.startListening();
      };
      if (autoSpeakRef.current && tts.isSupported) {
        ttsSpeak(text, { ...voiceOptions(), maxChars: 700, onEnd: reopenMic });
      } else {
        reopenMic();
      }
    },
    [tts.isSupported, ttsSpeak, voiceOptions],
  );

  // Escape silences the assistant immediately.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') ttsStop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ttsStop]);

  function toggleAutoSpeak() {
    const next = !autoSpeak;
    if (!next) {
      ttsStop();
      setHandsFree(false);
    }
    setAutoSpeak(next);
    // Remember the choice across sessions (best effort).
    if (user?.voice_preferences) {
      void updateProfile({ voice_preferences: { ...user.voice_preferences, ttsEnabled: next } }).catch(
        () => undefined,
      );
    }
  }

  function toggleHandsFree() {
    if (handsFree) {
      setHandsFree(false);
      micRef.current.stopListening();
      ttsStop();
      return;
    }
    if (!autoSpeak) setAutoSpeak(true);
    setHandsFree(true);
    ttsStop();
    micRef.current.startListening();
  }

  function handleMicClick() {
    ttsStop(); // barge-in: talking over the assistant silences it
    if (mic.isListening && handsFree) setHandsFree(false);
    mic.toggleListening();
  }

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isGenerating, scrollToBottom]);

  // Load or initialize conversation
  useEffect(() => {
    let active = true;
    async function initConversation() {
      setLoadingHistory(true);
      try {
        const isNew = searchParams.get('new') === '1';
        if (isNew) {
          const created = await apiRequest<{
            conversation: ConversationRecord;
            messages: MessageRecord[];
          }>('/conversations', { method: 'POST', body: JSON.stringify({ title: 'New Conversation' }) });
          if (!active) return;
          setConversation(created.conversation);
          setMessages([]);
          setSelectedUiMessageId(null);
          setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            next.delete('new');
            return next;
          });
          return;
        }

        if (paramConvId) {
          const data = await apiRequest<{
            conversation: ConversationRecord;
            messages: MessageRecord[];
          }>(`/conversations/${paramConvId}`);
          if (!active) return;
          setConversation(data.conversation);
          setMessages(data.messages);
          const lastWithUi = [...data.messages].reverse().find((m) => m.structured_payload?.ui);
          setSelectedUiMessageId(lastWithUi?.id ?? null);
          return;
        }

        const list = await apiRequest<{ conversations: ConversationRecord[] }>('/conversations');
        if (!active) return;
        if (list.conversations[0]) {
          const data = await apiRequest<{
            conversation: ConversationRecord;
            messages: MessageRecord[];
          }>(`/conversations/${list.conversations[0].id}`);
          if (!active) return;
          setConversation(data.conversation);
          setMessages(data.messages);
          const lastWithUi = [...data.messages].reverse().find((m) => m.structured_payload?.ui);
          setSelectedUiMessageId(lastWithUi?.id ?? null);
        } else {
          const created = await apiRequest<{
            conversation: ConversationRecord;
            messages: MessageRecord[];
          }>('/conversations', { method: 'POST', body: JSON.stringify({ title: 'New Conversation' }) });
          if (!active) return;
          setConversation(created.conversation);
          setMessages([]);
        }
      } catch (err) {
        if (active) {
          pushToast({
            title: 'Failed to load workspace',
            description: err instanceof Error ? err.message : 'Unable to reach API.',
            variant: 'error',
          });
        }
      } finally {
        if (active) setLoadingHistory(false);
      }
    }
    void initConversation();
    return () => {
      active = false;
    };
  }, [paramConvId, searchParams.get('new')]);

  const sendPrompt = useCallback(
    async (rawText: string) => {
      const prompt = rawText.trim();
      if (!prompt || isGenerating) return;
      ttsStop();

      let convId = conversation?.id;
      if (!convId) {
        const created = await apiRequest<{ conversation: ConversationRecord }>('/conversations', {
          method: 'POST',
          body: JSON.stringify({ title: prompt.slice(0, 48) }),
        });
        convId = created.conversation.id;
        setConversation(created.conversation);
      }

      const optimisticUserMsg: MessageRecord = {
        id: `temp-${Date.now()}`,
        conversation_id: convId,
        role: 'user',
        content: prompt,
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, optimisticUserMsg]);
      setInputText('');
      setIsGenerating(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const timezone =
          user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        const tzOffsetMinutes = new Date().getTimezoneOffset();

        const res = await apiRequest<{
          conversationId: string;
          userMessageId: string;
          assistantMessageId: string;
          response: AiStructuredResponse;
        }>('/ai/interact', {
          method: 'POST',
          signal: controller.signal,
          body: JSON.stringify({
            prompt,
            conversationId: convId,
            timezone,
            tzOffsetMinutes,
          }),
        });

        const assistantMsg: MessageRecord = {
          id: res.assistantMessageId,
          conversation_id: res.conversationId,
          role: 'assistant',
          content: res.response.message,
          structured_payload: res.response,
          created_at: new Date().toISOString(),
        };

        setMessages((prev) => [
          ...prev.map((m) => (m.id === optimisticUserMsg.id ? { ...m, id: res.userMessageId } : m)),
          assistantMsg,
        ]);

        if (res.response.ui) {
          setSelectedUiMessageId(assistantMsg.id);
        }

        speakReply(res.response.message);
      } catch (err) {
        setHandsFree(false);
        if (err instanceof DOMException && err.name === 'AbortError') {
          pushToast({ title: 'Generation stopped', variant: 'info' });
        } else {
          pushToast({
            title: 'AI interaction error',
            description: err instanceof Error ? err.message : 'Unable to process request.',
            variant: 'error',
          });
        }
      } finally {
        abortRef.current = null;
        setIsGenerating(false);
      }
    },
    [conversation?.id, isGenerating, user, ttsStop, speakReply, pushToast],
  );

  // Trigger query prompt ?q=... when coming from Dashboard
  useEffect(() => {
    const q = searchParams.get('q');
    if (!q || loadingHistory || autoPromptRanRef.current === q) return;
    autoPromptRanRef.current = q;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('q');
      return next;
    });
    void sendPrompt(q);
  }, [loadingHistory, searchParams, sendPrompt, setSearchParams]);

  function handleStopGeneration() {
    abortRef.current?.abort();
    setIsGenerating(false);
  }

  async function handleExecuteAction(
    actionName: ApprovedActionName,
    args: Record<string, unknown>,
  ) {
    try {
      const res = await apiRequest<{
        success: boolean;
        actionName: ApprovedActionName;
        message: string;
        ui?: AiStructuredResponse['ui'];
      }>('/actions/execute', {
        method: 'POST',
        body: JSON.stringify({
          actionName,
          arguments: args,
          confirmed: true,
          conversationId: conversation?.id,
          recordMessage: true,
        }),
      });

      const confirmMsg: MessageRecord = {
        id: `exec-${Date.now()}`,
        conversation_id: conversation?.id ?? '',
        role: 'assistant',
        content: res.message,
        structured_payload: {
          response_type: 'completed',
          message: res.message,
          intent: res.actionName,
          status: 'executed',
          requires_confirmation: false,
          ui: res.ui,
          suggested_followups:
            res.actionName === 'create_tasks_batch' || res.actionName === 'create_task'
              ? ['What should I work on first?', 'Show all my tasks']
              : undefined,
        },
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, confirmMsg]);
      if (autoSpeakRef.current) ttsSpeak(res.message, { ...voiceOptions(), maxChars: 300 });
      if (res.ui) {
        setSelectedUiMessageId(confirmMsg.id);
      }
      if (actionName.includes('reminder')) {
        await refreshRemindersCheck();
      }
      if (
        actionName === 'update_task' ||
        actionName === 'redeem_voucher' ||
        actionName === 'update_reminder'
      ) {
        await refreshProfile().catch(() => undefined);
      }
      pushToast({ title: res.message, variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Action Execution Failed',
        description: err instanceof Error ? err.message : 'Server rejected action.',
        variant: 'error',
      });
      throw err;
    }
  }

  async function handleClearConversation() {
    if (!conversation) return;
    await apiRequest(`/conversations/${conversation.id}/messages`, { method: 'DELETE' });
    setMessages([]);
    setSelectedUiMessageId(null);
    setClearModalOpen(false);
    pushToast({ title: 'Conversation cleared', variant: 'info' });
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendPrompt(inputText);
  }

  const focusedMessage =
    messages.find((m) => m.id === selectedUiMessageId) ??
    [...messages].reverse().find((m) => m.structured_payload?.ui);
  const focusedPayload = focusedMessage?.structured_payload;

  const lastSuggestions =
    [...messages].reverse().find((m) => m.structured_payload?.suggested_followups?.length)
      ?.structured_payload?.suggested_followups ?? [];

  return (
    <div className="flex h-[calc(100vh-3.5rem)] lg:h-screen flex-col">
      {/* Top Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[var(--bg-surface)]/60 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <Sparkles className="h-4 w-4 text-blue-400 shrink-0" />
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-slate-100">
              {conversation?.title || 'AI Interaction Workspace'}
            </h1>
            <p className="text-[11px] text-slate-400">
              Text & voice orchestration • Dynamic component output
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {tts.isSupported && mic.isSupported && (
            <button
              type="button"
              onClick={toggleHandsFree}
              aria-pressed={handsFree}
              title="Hands-free: talk back and forth without pressing anything"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                handsFree
                  ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Headphones className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{handsFree ? 'Hands-free On' : 'Hands-free'}</span>
            </button>
          )}

          {tts.isSupported && (
            <button
              type="button"
              onClick={toggleAutoSpeak}
              aria-pressed={autoSpeak}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                autoSpeak
                  ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
              }`}
            >
              {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{autoSpeak ? 'Voice Replies On' : 'Voice Replies Off'}</span>
            </button>
          )}

          <button
            type="button"
            disabled={messages.length === 0}
            onClick={() => setClearModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-40"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        </div>
      </div>

      {/* Main Split-Pane Workspace */}
      <div className="grid min-h-0 flex-1 lg:grid-cols-12">
        {/* Left: Conversational Thread */}
        <div className="flex min-h-0 flex-col border-white/10 lg:col-span-6 lg:border-r">
          <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4 sm:px-6">
            {loadingHistory ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                Loading conversation...
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center py-8">
                <AiOrb
                  size="md"
                  state={mic.isListening ? 'listening' : tts.isSpeaking ? 'speaking' : 'idle'}
                />
                <h2 className="mt-4 text-base font-semibold text-slate-100">
                  Start interacting with intelligence
                </h2>
                <p className="mt-1 max-w-sm text-xs text-slate-400">
                  Click the microphone or try one of the prompts below to see natural language transform into interactive UI.
                </p>
                <div className="mt-5 flex flex-col gap-2 w-full max-w-md">
                  {QUICK_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void sendPrompt(chip)}
                      className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-left text-xs text-slate-300 transition hover:border-blue-500/40 hover:bg-blue-500/10 hover:text-blue-200"
                    >
                      “{chip}”
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const payload = msg.structured_payload;
                  const hasUi = Boolean(payload?.ui);
                  const isFocused = msg.id === focusedMessage?.id;

                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && (
                        <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white">
                          <Bot className="h-4 w-4" />
                        </div>
                      )}

                      <div
                        className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          isUser
                            ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                            : 'glass-elevated border border-white/10 text-slate-200'
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{renderFormattedText(msg.content)}</p>

                        {!isUser && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            {payload?.intent && (
                              <span className="rounded-md bg-white/5 px-2 py-0.5 font-mono text-[10px] text-blue-300">
                                {payload.intent}
                              </span>
                            )}
                            {hasUi && (
                              <button
                                type="button"
                                onClick={() => setSelectedUiMessageId(msg.id)}
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                                  isFocused
                                    ? 'bg-blue-500/20 text-blue-300'
                                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                                }`}
                              >
                                <Layers className="h-3 w-3" />
                                <span>{isFocused ? 'Active in Panel' : 'Inspect UI'}</span>
                              </button>
                            )}
                            {tts.isSupported && (
                              <button
                                type="button"
                                onClick={() =>
                                  tts.isSpeaking
                                    ? ttsStop()
                                    : ttsSpeak(msg.content, { ...voiceOptions(), maxChars: 2000 })
                                }
                                className="inline-flex items-center gap-1 rounded-md bg-white/5 px-2 py-0.5 hover:bg-white/10"
                                title={tts.isSpeaking ? 'Stop speaking' : 'Read this aloud'}
                                aria-label={tts.isSpeaking ? 'Stop speaking' : 'Read this message aloud'}
                              >
                                <Volume2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        )}

                        {/* Inline dynamic card on small screens (< lg) so mobile users see it immediately */}
                        {!isUser && payload?.ui && (
                          <div className="mt-3 lg:hidden">
                            <DynamicUiRenderer
                              ui={payload.ui}
                              action={payload.action}
                              requiresConfirmation={payload.requires_confirmation}
                              onExecuteAction={handleExecuteAction}
                              onSendPrompt={(p) => void sendPrompt(p)}
                            />
                          </div>
                        )}
                      </div>

                      {isUser && (
                        <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200">
                          <UserIcon className="h-4 w-4" />
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}

            {isGenerating && (
              <div className="flex items-center gap-3">
                <AiOrb size="sm" state="thinking" />
                <div className="glass-elevated flex items-center gap-2 rounded-2xl px-4 py-3 text-xs text-slate-300">
                  <span>Analyzing intent & synthesizing interface</span>
                  <span className="flex gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-blue-400" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-blue-400 [animation-delay:0.15s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400 [animation-delay:0.3s]" />
                  </span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Contextual Follow-Up Chips */}
          {lastSuggestions.length > 0 && !isGenerating && (
            <div className="flex flex-wrap gap-1.5 border-t border-white/5 px-4 py-2 sm:px-6">
              {lastSuggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void sendPrompt(s)}
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] text-slate-300 hover:border-blue-500/40 hover:text-blue-200"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Voice / Text Input Composer */}
          <div className="border-t border-white/10 bg-[var(--bg-surface)]/80 p-3.5 sm:px-6">
            {!mic.isSupported && (
              <p className="mb-2 text-[11px] text-slate-400">
                Web Speech voice recognition is not supported in this browser; text input is active.
              </p>
            )}
            {mic.isListening && (
              <p className="mb-2 text-xs font-medium text-blue-300">
                Listening{mic.transcript ? `: "${mic.transcript}"` : '... Speak your command'}
              </p>
            )}
            {tts.isSpeaking && (
              <div
                role="status"
                className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-200"
              >
                <span className="flex items-center gap-2">
                  <Volume2 className="h-3.5 w-3.5 animate-pulse" />
                  InteractAI is speaking… <span className="hidden text-cyan-300/60 sm:inline">(Esc to stop)</span>
                </span>
                <button
                  type="button"
                  onClick={() => ttsStop()}
                  className="rounded-md bg-cyan-500/20 px-2 py-0.5 font-medium hover:bg-cyan-500/30"
                >
                  Stop
                </button>
              </div>
            )}
            {handsFree && !mic.isListening && !tts.isSpeaking && !isGenerating && (
              <p className="mb-2 text-xs text-cyan-300/80">
                Hands-free is on — I'll listen again after each reply.
              </p>
            )}
            {tts.error && <p className="mb-2 text-xs text-amber-300">{tts.error}</p>}
            {mic.error && <p className="mb-2 text-xs text-amber-300">{mic.error}</p>}

            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <VoiceMicButton
                isListening={mic.isListening}
                isSupported={mic.isSupported}
                disabled={isGenerating}
                onClick={handleMicClick}
              />

              <input
                type="text"
                value={mic.isListening && mic.transcript ? mic.transcript : inputText}
                onChange={(e) => setInputText(e.target.value)}
                disabled={isGenerating}
                placeholder="Ask InteractAI anything or describe tasks to plan..."
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/30 px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500/60 focus:outline-none disabled:opacity-60"
              />

              {isGenerating ? (
                <button
                  type="button"
                  onClick={handleStopGeneration}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 text-xs font-semibold text-white shadow-lg shadow-blue-600/20 hover:brightness-110 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              )}
            </form>
          </div>
        </div>

        {/* Right: Dynamic UI Output Panel (Desktop) */}
        <aside className="hidden lg:flex lg:col-span-6 flex-col min-h-0 bg-black/20 p-6 overflow-y-auto">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Layers className="h-4 w-4 text-blue-400" />
              <span>Dynamic UI Output Panel</span>
            </div>
            {focusedPayload?.engine && (
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] text-slate-400">
                Engine: {focusedPayload.engine === 'gemini' ? 'Google Gemini' : 'Demo NLP'}
              </span>
            )}
          </div>

          {focusedPayload?.ui ? (
            <DynamicUiRenderer
              key={focusedMessage?.id}
              ui={focusedPayload.ui}
              action={focusedPayload.action}
              requiresConfirmation={focusedPayload.requires_confirmation}
              onExecuteAction={handleExecuteAction}
              onSendPrompt={(p) => void sendPrompt(p)}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 p-8 text-center">
              <Sparkles className="h-8 w-8 text-blue-400/60" />
              <p className="mt-3 text-sm font-medium text-slate-300">
                Dynamic components render here
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Ask InteractAI to plan your day, create a note, schedule a reminder, or summarize your tasks to interact with live structured UI.
              </p>
            </div>
          )}
        </aside>
      </div>

      <ConfirmModal
        open={clearModalOpen}
        title="Clear Conversation Messages?"
        description="This removes all messages and resets active follow-up context for this conversation."
        confirmLabel="Clear Messages"
        onConfirm={() => void handleClearConversation()}
        onCancel={() => setClearModalOpen(false)}
      />
    </div>
  );
}
