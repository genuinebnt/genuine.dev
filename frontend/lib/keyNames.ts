import { useSyncExternalStore } from "react";

const NAMES: Record<string, string> = { "⌘": "Ctrl", "⌥": "Alt", "⇧": "Shift" };
/** The order Windows and Linux write them in, whatever the order here. */
const ORDER = ["⌘", "⌥", "⇧"];

/** Whether this computer's keyboard has the signs ⌘ ⌥ ⇧ on it. */
export const hasMacKeys = (platform = navigator.platform): boolean => /Mac|iPhone|iPad|iPod/.test(platform);

/**
 * Keys are written down once, with the signs of a Mac keyboard ("⌘⇧P"), wherever they are declared. This writes them, and any words
 * around them, as the other keyboards name them: "Ctrl+Shift+P".
 */
export function writtenKeys(text: string, mac = hasMacKeys()): string {
  if (mac) return text;
  return text.replace(/[⌘⌥⇧]+(?=(\S?))/g, (signs, next: string) => {
    const names = ORDER.filter((sign) => signs.includes(sign)).map((sign) => NAMES[sign]);
    return names.join("+") + (next ? "+" : "");
  });
}

const neverChanges = () => () => {};

/** `writtenKeys` for this reader's keyboard. The server cannot know it and writes the signs, so the first paint does too. */
export function useWrittenKeys(): (text: string) => string {
  const mac = useSyncExternalStore(neverChanges, hasMacKeys, () => true);
  return (text) => writtenKeys(text, mac);
}
