import { motion } from 'framer-motion';
import { Mic, MicOff } from 'lucide-react';

interface VoiceMicButtonProps {
  isListening: boolean;
  isSupported: boolean;
  onClick: () => void;
  disabled?: boolean;
}

export function VoiceMicButton({
  isListening,
  isSupported,
  onClick,
  disabled = false,
}: VoiceMicButtonProps) {
  return (
    <div className="relative inline-flex items-center">
      {isListening && (
        <motion.span
          animate={{ scale: [1, 1.5, 1], opacity: [0.6, 0, 0.6] }}
          transition={{ duration: 1.4, repeat: Infinity }}
          className="absolute inset-0 rounded-xl bg-blue-500/40"
        />
      )}
      <button
        type="button"
        onClick={onClick}
        disabled={disabled || !isSupported}
        aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
        title={
          !isSupported
            ? 'Voice input unavailable in this browser — use text input'
            : isListening
              ? 'Listening... Click to stop'
              : 'Speak command'
        }
        className={`relative flex h-10 w-10 items-center justify-center rounded-xl border transition ${
          !isSupported
            ? 'cursor-not-allowed border-white/10 bg-white/5 text-slate-500'
            : isListening
              ? 'border-blue-400 bg-blue-600 text-white shadow-[0_0_20px_rgba(59,130,246,0.5)]'
              : 'border-white/10 bg-white/5 text-slate-300 hover:border-blue-500/40 hover:bg-blue-500/10 hover:text-blue-300'
        }`}
      >
        {isSupported ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
      </button>
    </div>
  );
}
