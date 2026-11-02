// Reading the post aloud with the browser's own speech, so nothing is sent anywhere.

/** Browsers cut long utterances off, so speech is queued in sentence-sized pieces. */
const MAX_CHUNK = 220;

export function chunkForSpeech(text: string): string[] {
  const sentences = text.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]*\s*/g) ?? [];
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (current && current.length + sentence.length > MAX_CHUNK) {
      chunks.push(current.trim());
      current = "";
    }
    current += sentence;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.flatMap((chunk) => (chunk.length > MAX_CHUNK * 2 ? chunk.match(new RegExp(`.{1,${MAX_CHUNK}}(\\s|$)`, "g")) ?? [chunk] : [chunk]));
}

export const canListen = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Speaks `text` and calls `onEnd` when it finishes or is stopped. */
export function listen(text: string, onEnd: () => void) {
  const chunks = chunkForSpeech(text);
  const synth = window.speechSynthesis;
  synth.cancel();
  if (chunks.length === 0) return onEnd();
  chunks.forEach((chunk, index) => {
    const utterance = new SpeechSynthesisUtterance(chunk);
    if (index === chunks.length - 1) utterance.onend = onEnd;
    utterance.onerror = onEnd;
    synth.speak(utterance);
  });
}

export function stopListening() {
  if (canListen()) window.speechSynthesis.cancel();
}
