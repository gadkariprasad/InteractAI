import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  cleanForSpeech,
  estimateSpeechMs,
  pickBestVoice,
  splitIntoChunks,
  trimForSpeech,
} from '../utils/speech';

export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  /** 0..1 */
  volume?: number;
  voiceName?: string;
  /** BCP-47 language used to auto-pick a voice when no voiceName is saved. */
  lang?: string;
  /** Long replies are trimmed at a sentence boundary. Default 900. */
  maxChars?: number;
  /** Called when speech finishes or fails (not when cancelled by stop() or a newer speak()). */
  onEnd?: () => void;
}

const isSupportedNow = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/**
 * Browsers only allow speech after the user has interacted with the page, and iOS Safari wants the
 * first utterance to start inside a gesture. We "prime" the engine once on the first interaction so
 * replies that arrive later (after a network request) are still audible.
 */
let primed = false;
let primeListenersInstalled = false;

function primeSpeechEngine(): void {
  if (primed || !isSupportedNow()) return;
  try {
    const synth = window.speechSynthesis;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    synth.speak(u);
    synth.resume();
    primed = true;
  } catch {
    /* ignore – will retry on next gesture */
  }
}

function installPrimeListeners(): void {
  if (primeListenersInstalled || typeof window === 'undefined') return;
  primeListenersInstalled = true;
  const events = ['pointerdown', 'touchend', 'keydown', 'click'] as const;
  const handler = () => {
    primeSpeechEngine();
    if (primed) events.forEach((e) => window.removeEventListener(e, handler, true));
  };
  events.forEach((e) => window.addEventListener(e, handler, true));
}

export function useSpeechSynthesis() {
  const isSupported = isSupportedNow();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Incremented to cancel any in-flight speech session (stop() or a newer speak()).
  const sessionRef = useRef(0);
  // Chrome garbage-collects utterances that are only referenced by the engine, which can drop
  // `onend` events. Keep a strong reference for the lifetime of the session.
  const liveUtterancesRef = useRef<SpeechSynthesisUtterance[]>([]);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    if (!isSupported) return;
    installPrimeListeners();

    const synth = window.speechSynthesis;
    const syncVoices = () => setVoices(synth.getVoices());
    syncVoices();
    synth.addEventListener('voiceschanged', syncVoices);

    // Some browsers never fire `voiceschanged`; poll briefly until voices show up.
    let tries = 0;
    const poll = window.setInterval(() => {
      tries += 1;
      if (synth.getVoices().length > 0 || tries > 12) {
        syncVoices();
        window.clearInterval(poll);
      }
    }, 250);

    return () => {
      synth.removeEventListener('voiceschanged', syncVoices);
      window.clearInterval(poll);
    };
  }, [isSupported]);

  // Stop speaking when the component using the hook unmounts (e.g. navigating away).
  useEffect(() => {
    return () => {
      if (!isSupportedNow()) return;
      sessionRef.current += 1;
      timersRef.current.forEach((t) => window.clearTimeout(t));
      window.speechSynthesis.cancel();
    };
  }, []);

  const stop = useCallback(() => {
    if (!isSupportedNow()) return;
    sessionRef.current += 1;
    clearTimers();
    liveUtterancesRef.current = [];
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, [clearTimers]);

  const speak = useCallback(
    (text: string, opts: SpeakOptions = {}) => {
      if (!isSupportedNow()) return;
      const synth = window.speechSynthesis;

      const spoken = trimForSpeech(cleanForSpeech(text), opts.maxChars ?? 900);
      const chunks = splitIntoChunks(spoken);

      // Cancel whatever is playing and invalidate its callbacks.
      sessionRef.current += 1;
      const session = sessionRef.current;
      clearTimers();
      liveUtterancesRef.current = [];
      synth.cancel();
      setError(null);

      if (chunks.length === 0) {
        setIsSpeaking(false);
        opts.onEnd?.();
        return;
      }

      const rate = Math.min(2, Math.max(0.5, opts.rate ?? 1));
      const pitch = Math.min(2, Math.max(0, opts.pitch ?? 1));
      const volume = Math.min(1, Math.max(0, opts.volume ?? 1));
      const lang = opts.lang ?? navigator.language ?? 'en-US';
      const voice = pickBestVoice(synth.getVoices(), opts.voiceName ?? '', lang);

      const alive = () => session === sessionRef.current;

      // Runs when speech ends on its own *or* fails (the error state is set separately), so callers
      // like hands-free mode keep going. It does not run when stop() or a newer speak() cancels it.
      const finish = () => {
        if (!alive()) return;
        clearTimers();
        liveUtterancesRef.current = [];
        setIsSpeaking(false);
        opts.onEnd?.();
      };

      let index = 0;
      const speakNext = () => {
        if (!alive()) return;
        if (index >= chunks.length) {
          finish();
          return;
        }

        const chunk = chunks[index] as string;
        index += 1;

        const u = new SpeechSynthesisUtterance(chunk);
        u.rate = rate;
        u.pitch = pitch;
        u.volume = volume;
        u.lang = voice?.lang ?? lang;
        if (voice) u.voice = voice;

        let started = false;
        let advanced = false;
        const advance = () => {
          if (advanced || !alive()) return;
          advanced = true;
          clearTimers();
          speakNext();
        };

        u.onstart = () => {
          started = true;
          if (alive()) setIsSpeaking(true);
        };
        u.onend = advance;
        u.onerror = (ev) => {
          if (!alive()) return;
          const code = (ev as SpeechSynthesisErrorEvent).error;
          if (code === 'canceled' || code === 'interrupted') return;
          setError(
            code === 'not-allowed'
              ? 'Your browser blocked audio. Tap anywhere on the page, then press the speaker button again.'
              : `Voice output failed (${code ?? 'unknown'}). Try another voice in Settings.`,
          );
          finish();
        };

        liveUtterancesRef.current.push(u);

        // Watchdog 1: the engine accepted the utterance but never started (muted tab, blocked audio).
        timersRef.current.push(
          window.setTimeout(() => {
            if (!alive() || started) return;
            if (synth.speaking || synth.pending) return; // still warming up
            setError(
              'No sound was produced. Check that your device is not muted, then tap the speaker button to retry.',
            );
            synth.cancel();
            finish();
          }, 4000),
        );

        // Watchdog 2: some voices never fire `onend`; move on after a generous estimate.
        timersRef.current.push(window.setTimeout(advance, estimateSpeechMs(chunk, rate) + 4000));

        synth.speak(u);
      };

      setIsSpeaking(true);
      // Chrome drops a speak() issued in the same tick as cancel(); wait a beat.
      timersRef.current.push(
        window.setTimeout(() => {
          if (!alive()) return;
          synth.resume();
          speakNext();
        }, 60),
      );
    },
    [clearTimers],
  );

  const clearError = useCallback(() => setError(null), []);

  return useMemo(
    () => ({ isSupported, voices, isSpeaking, error, speak, stop, clearError }),
    [isSupported, voices, isSpeaking, error, speak, stop, clearError],
  );
}
