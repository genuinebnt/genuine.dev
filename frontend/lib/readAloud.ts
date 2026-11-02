/**
 * Pure parts of reading a post aloud with the browser's own voices: what gets spoken, how long
 * is left, and how a paragraph is cut into pieces the speech engine copes with.
 */

export const SPEEDS = [0.8, 1, 1.25, 1.5] as const;
export type Speed = (typeof SPEEDS)[number];

/** Said in place of a code block, which a voice cannot usefully read. */
export const CODE_BLOCK_SPOKEN = "Code block omitted.";
/** Inline code is read as this word so the sentence around it still makes sense. */
export const INLINE_CODE_SPOKEN = "code";

/** Characters a voice speaks per minute at 1× (about 150 words). */
const CHARS_PER_MINUTE = 900;
/** Some engines cut an utterance off after about fifteen seconds, so paragraphs are spoken in pieces. */
const MAX_PIECE_CHARS = 220;

/** Whitespace collapsed, so line breaks in the markup never become pauses. */
export function tidySpeech(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** `text` cut at sentence ends into pieces of at most `MAX_PIECE_CHARS`; a single longer sentence is cut at a space. */
export function speechPieces(text: string): string[] {
  const sentences = tidySpeech(text).match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [];
  const pieces: string[] = [];
  const push = (piece: string) => {
    const trimmed = piece.trim();
    if (trimmed) pieces.push(trimmed);
  };
  let current = "";
  for (const sentence of sentences) {
    if (current && current.length + sentence.length > MAX_PIECE_CHARS) {
      push(current);
      current = "";
    }
    current += sentence;
    while (current.length > MAX_PIECE_CHARS) {
      const cut = current.lastIndexOf(" ", MAX_PIECE_CHARS);
      const at = cut > 0 ? cut : MAX_PIECE_CHARS;
      push(current.slice(0, at));
      current = current.slice(at);
    }
  }
  push(current);
  return pieces;
}

/** Minutes of speech left in `remainingChars` at `speed`, never 0 while anything remains. */
export function listenMinutesLeft(remainingChars: number, speed: number): number {
  if (remainingChars <= 0) return 0;
  return Math.max(1, Math.round(remainingChars / (CHARS_PER_MINUTE * speed)));
}
