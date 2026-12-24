import type { Control } from "./fields";

/** Field types that hold words. The rest (a file, a colour, a tick) are the owner's to set. */
const WORDS = new Set(["text", "email", "url", "number", "search", "tel", "date", "time", "datetime-local"]);

/** `autocomplete` values a browser gives to passwords and one-time codes. */
const PASSWORDS = /(^|\s)(current-password|new-password|one-time-code)(\s|$)/;

function isSecret(input: HTMLInputElement | HTMLTextAreaElement): boolean {
  return input.type === "password" || input.dataset.secret !== undefined || PASSWORDS.test(input.getAttribute("autocomplete") ?? "");
}

/**
 * The browser's own text field inside `root`, as a control. The site's own controls (a switch, a choice) say what they hold; a
 * plain input already does, so it is read as it stands. One secret in a field makes the whole field secret.
 */
export function nativeControl(root: HTMLElement): Control | null {
  const inputs = [...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")];
  if (inputs.some(isSecret)) return { kind: "secret" };
  const open = inputs.filter((input) => (input instanceof HTMLTextAreaElement || WORDS.has(input.type)) && !input.disabled && !input.readOnly);
  // With several, nothing says which one the words are for.
  if (open.length !== 1) return null;
  const [input] = open;
  return {
    kind: "text",
    value: input.value,
    set: (value) => {
      // React hears of a change only when the browser's own setter made it.
      const own = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(own, "value")?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      // Some fields read what was typed only when it is left, such as a date.
      input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    },
  };
}
