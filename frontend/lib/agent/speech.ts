/**
 * Speaking to the assistant, without a screen in it: a recording is turned into 16 kHz mono WAV (small, and the one format
 * every speech model reads, whatever the browser records in), sent to be written down, and put into the text at the caret.
 */

import { authed } from "../admin/client";
import { twoDigits } from "../dates";

/** The server refuses anything longer (`domain::voice_clip`). */
export const MAX_SECONDS = 180;
const SAMPLE_RATE = 16_000;
const HEADER_BYTES = 44;

/** `samples` (-1 to 1) as a WAV file. */
export function encodeWav(samples: Float32Array, rate = SAMPLE_RATE): ArrayBuffer {
  const dataBytes = samples.length * 2;
  const wav = new DataView(new ArrayBuffer(HEADER_BYTES + dataBytes));
  const word = (at: number, letters: string) => [...letters].forEach((letter, index) => wav.setUint8(at + index, letter.charCodeAt(0)));
  word(0, "RIFF");
  wav.setUint32(4, 36 + dataBytes, true);
  word(8, "WAVEfmt ");
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, rate, true);
  wav.setUint32(28, rate * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  word(36, "data");
  wav.setUint32(40, dataBytes, true);
  samples.forEach((sample, index) => {
    const level = Math.max(-1, Math.min(1, sample));
    wav.setInt16(HEADER_BYTES + index * 2, level * 0x7fff, true);
  });
  return wav.buffer;
}

/** What the browser recorded, as the WAV the server takes, cut at the longest it takes. */
export async function toSpeechWav(recording: Blob): Promise<ArrayBuffer> {
  const reader = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  // Decoding for a context of this rate also resamples to it.
  const decoded = await reader.decodeAudioData(await recording.arrayBuffer());
  const mixer = new OfflineAudioContext(1, Math.max(1, Math.min(decoded.length, MAX_SECONDS * SAMPLE_RATE)), SAMPLE_RATE);
  const source = mixer.createBufferSource();
  source.buffer = decoded;
  source.connect(mixer.destination);
  source.start();
  return encodeWav((await mixer.startRendering()).getChannelData(0));
}

/** The words said in `wav`; empty when there were none. */
export async function writeDown(wav: ArrayBuffer, signal: AbortSignal): Promise<string> {
  const res = await authed("/api/admin/ai/transcribe", { method: "POST", body: wav, headers: { "content-type": "audio/wav" }, signal });
  return ((await res.json()) as { text: string }).text;
}

/** Puts `words` into `text` at `caret`, spaced from what is around them, and says where the caret goes. */
export function insertWords(text: string, caret: number, words: string): { text: string; caret: number } {
  const [before, after] = [text.slice(0, caret), text.slice(caret)];
  const lead = before && !/\s$/.test(before) ? " " : "";
  const trail = after && !/^[\s.,;:!?)]/.test(after) ? " " : "";
  const put = before + lead + words;
  return { text: put + trail + after, caret: put.length };
}

export const NO_LISTENER = "None of your models can listen. Add a Gemini or OpenAI model in Settings → AI, or use the microphone on your phone’s keyboard.";
export const NOTHING_HEARD = "No words were heard. Try again, a little closer to the microphone.";

/** Why the microphone did not open, in words that say what to do. */
export function microphoneProblem(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "The microphone is blocked for this site. Allow it in the browser’s settings for this site, then try again.";
  if (name === "NotFoundError") return "No microphone was found. Connect one, then try again.";
  if (name === "NotReadableError" || name === "AbortError") return "Another app is using the microphone. Close it, then try again.";
  return "The microphone could not be opened. Reload the page and try again.";
}

/** "0:07". */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${twoDigits(Math.floor(seconds % 60))}`;
