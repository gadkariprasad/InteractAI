/**
 * Pure helpers for text-to-speech. No DOM access so they are easy to test.
 */

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Turn assistant markdown/UI text into something that sounds natural when read aloud. */
export function cleanForSpeech(input: string): string {
  let text = input;

  // Code blocks are noise when spoken
  text = text.replace(/```[\s\S]*?```/g, ' ');
  // Markdown links: keep the label, drop the URL
  text = text.replace(/\[([^\]]+)\]\((?:[^)]+)\)/g, '$1');
  // Bare URLs
  text = text.replace(/https?:\/\/\S+?([.,;:!?)]*)(?=\s|$)/g, ' link$1 ');
  // Inline code / emphasis markers / headings / blockquotes
  text = text.replace(/`([^`]*)`/g, '$1');
  text = text.replace(/\*{1,3}([^*\n]+)\*{1,3}/g, '$1');
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '');
  text = text.replace(/^\s*>\s?/gm, '');
  // List bullets and numbering at line start become short pauses
  text = text.replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, '');

  // ISO dates (2026-12-06) -> "December 6, 2026"
  text = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (match, y: string, m: string, d: string) => {
    const monthIdx = Number(m) - 1;
    const month = MONTHS[monthIdx];
    if (!month || Number(d) < 1 || Number(d) > 31) return match;
    return `${month} ${Number(d)}, ${y}`;
  });

  // Timezone identifiers like (Asia/Kolkata) are not worth reading aloud
  text = text.replace(/\s*\([A-Za-z_]+(?:\/[A-Za-z_+\-0-9]+)+\)/g, '');

  // Symbols that are read badly
  text = text.replace(/\s*(?:→|->|=>)\s*/g, ' to ');
  text = text.replace(/&/g, ' and ');
  text = text.replace(/[_*~^|]/g, ' ');

  // Emoji and pictographs (they are read out as long descriptions or skipped inconsistently)
  text = text.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '');

  // Line breaks become sentence pauses; then collapse whitespace
  text = text.replace(/\s*\n+\s*/g, '. ');
  text = text.replace(/([.!?…:;])\s*\.\s+/g, '$1 ');
  text = text.replace(/\s+/g, ' ').trim();

  return text;
}

/** Cut text at a sentence boundary near maxChars so replies never turn into a monologue. */
export function trimForSpeech(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const slice = text.slice(0, maxChars);
  const lastStop = Math.max(
    slice.lastIndexOf('. '),
    slice.lastIndexOf('! '),
    slice.lastIndexOf('? '),
  );
  if (lastStop > maxChars * 0.5) return slice.slice(0, lastStop + 1).trim();
  const lastSpace = slice.lastIndexOf(' ');
  return `${(lastSpace > 0 ? slice.slice(0, lastSpace) : slice).trim()}…`;
}

/**
 * Split into short chunks on sentence boundaries. Browsers (notably Chrome) can silently stop
 * long utterances after ~15s, and shorter chunks also let us cancel quickly.
 */
export function splitIntoChunks(text: string, maxLen = 170): string[] {
  const sentences = text.match(/[^.!?…]+(?:[.!?…]+|$)\s*/g) ?? [text];
  const chunks: string[] = [];
  let current = '';

  const pushPiece = (piece: string) => {
    const trimmed = piece.trim();
    if (!trimmed) return;
    if (current && (current + ' ' + trimmed).length > maxLen) {
      chunks.push(current);
      current = trimmed;
    } else {
      current = current ? `${current} ${trimmed}` : trimmed;
    }
  };

  for (const sentence of sentences) {
    if (sentence.trim().length <= maxLen) {
      pushPiece(sentence);
      continue;
    }
    // Very long sentence: break on commas/semicolons, then on words
    for (const part of sentence.match(/[^,;:]+[,;:]?\s*/g) ?? [sentence]) {
      if (part.length <= maxLen) {
        pushPiece(part);
        continue;
      }
      let line = '';
      for (const word of part.split(/\s+/)) {
        if (line && (line + ' ' + word).length > maxLen) {
          pushPiece(line);
          line = word;
        } else {
          line = line ? `${line} ${word}` : word;
        }
      }
      pushPiece(line);
    }
  }
  if (current) chunks.push(current);
  return chunks.filter((c) => /[\p{L}\p{N}]/u.test(c));
}

export interface VoiceLike {
  name: string;
  lang: string;
  default?: boolean;
  localService?: boolean;
}

function normLang(lang: string): string {
  return lang.replace('_', '-').toLowerCase();
}

/** Rough speech duration used by watchdog timers (ms). */
export function estimateSpeechMs(text: string, rate: number): number {
  const charsPerSecond = 13 * Math.max(0.5, rate);
  return Math.round((text.length / charsPerSecond) * 1000) + 2500;
}

const QUALITY_HINTS: Array<[RegExp, number]> = [
  [/natural|neural|online/i, 34],
  [/premium|enhanced|siri/i, 26],
  [/google/i, 22],
  [/samantha|daniel|karen|moira|serena|aria|jenny|guy|libby|ryan|sonia|ravi|heera|neerja/i, 10],
  [/compact|espeak|festival|novelty|bad news|bubbles|cellos|whisper|zarvox|trinoids/i, -40],
];

/**
 * Choose the most pleasant voice for a language. Honors an explicit user choice first; otherwise
 * prefers natural/neural voices that match the language. Returns null to let the browser decide.
 */
export function pickBestVoice<T extends VoiceLike>(
  voices: readonly T[],
  preferredName: string,
  lang: string,
): T | null {
  if (voices.length === 0) return null;

  if (preferredName) {
    const exact = voices.find((v) => v.name === preferredName);
    if (exact) return exact;
  }

  const wanted = normLang(lang || 'en-US');
  const wantedPrimary = wanted.split('-')[0] ?? 'en';

  let best: T | null = null;
  let bestScore = -Infinity;

  for (const voice of voices) {
    const vLang = normLang(voice.lang);
    const vPrimary = vLang.split('-')[0];
    if (vPrimary !== wantedPrimary) continue;

    let score = vLang === wanted ? 50 : 20;
    for (const [pattern, weight] of QUALITY_HINTS) {
      if (pattern.test(voice.name)) score += weight;
    }
    if (voice.localService) score += 6;
    if (voice.default) score += 4;

    if (score > bestScore) {
      best = voice;
      bestScore = score;
    }
  }

  return best;
}
