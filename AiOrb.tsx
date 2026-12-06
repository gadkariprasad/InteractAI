import { motion } from 'framer-motion';

interface AiOrbProps {
  size?: 'sm' | 'md' | 'lg';
  state?: 'idle' | 'listening' | 'thinking' | 'speaking';
}

export function AiOrb({ size = 'lg', state = 'idle' }: AiOrbProps) {
  const dims =
    size === 'sm'
      ? 'h-10 w-10'
      : size === 'md'
        ? 'h-24 w-24'
        : 'h-48 w-48 sm:h-56 sm:w-56';

  const coreDims =
    size === 'sm'
      ? 'h-6 w-6'
      : size === 'md'
        ? 'h-14 w-14'
        : 'h-28 w-28 sm:h-32 sm:w-32';

  const pulseDuration =
    state === 'listening' ? 1.2 : state === 'speaking' ? 0.7 : state === 'thinking' ? 1.6 : 4;
  const active = state === 'listening' || state === 'speaking';

  return (
    <div className={`relative flex items-center justify-center ${dims} select-none`} aria-hidden="true">
      {/* Outer ambient halo */}
      <motion.div
        animate={{
          scale: active ? [1, 1.22, 1] : [1, 1.08, 1],
          opacity: active ? [0.45, 0.85, 0.45] : [0.35, 0.6, 0.35],
        }}
        transition={{ duration: pulseDuration, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute inset-0 rounded-full bg-gradient-to-tr from-blue-600/35 via-indigo-500/30 to-violet-600/35 blur-2xl"
      />

      {/* Orbital ring */}
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: state === 'thinking' ? 5 : 18, repeat: Infinity, ease: 'linear' }}
        className="absolute inset-3 rounded-full border border-blue-400/25 border-t-violet-400/70 border-r-cyan-400/40"
      />

      {/* Counter-rotating inner ring */}
      {size !== 'sm' && (
        <motion.div
          animate={{ rotate: -360 }}
          transition={{ duration: state === 'thinking' ? 4 : 12, repeat: Infinity, ease: 'linear' }}
          className="absolute inset-7 rounded-full border border-violet-400/20 border-b-blue-400/70"
        />
      )}

      {/* Luminous core */}
      <motion.div
        animate={{
          scale: state === 'idle' ? [1, 1.04, 1] : [0.96, 1.08, 0.96],
        }}
        transition={{ duration: pulseDuration, repeat: Infinity, ease: 'easeInOut' }}
        className={`relative ${coreDims} rounded-full bg-gradient-to-br from-cyan-400 via-blue-600 to-violet-600 shadow-[0_0_50px_rgba(59,130,246,0.55)]`}
      >
        <div className="absolute inset-1.5 rounded-full bg-gradient-to-tr from-white/25 via-transparent to-transparent" />
      </motion.div>
    </div>
  );
}
