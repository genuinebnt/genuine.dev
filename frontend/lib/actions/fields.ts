import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { createListeners } from "../listeners";

/**
 * The form fields on the open page (docs/AGENT-PLAN.md §71.3). A field says what it holds and how to change it, and a value the
 * assistant puts in it is only typed in: the owner sees it marked, can take it back, and presses Save.
 */
export type Control =
  | { kind: "text"; value: string; set: (value: string) => void }
  | { kind: "choice"; value: string; choices: readonly { value: string; label: string }[]; /** Values outside the choices are taken too. */ open?: boolean; set: (value: string) => void }
  | { kind: "switch"; value: boolean; set: (value: boolean) => void }
  /** A password, a key or a token. That it is there is all that is ever said of it: it has no value here to read and no way to set one. */
  | { kind: "secret" };

/** What the assistant put in a field, and what was there before. */
export type Filled = { was: string; /** `was` as a person reads it: a choice by the words on it. */ wasWords: string; now: string };

export type Field = {
  id: string;
  label: string;
  /** What it holds now; null when it is not something words can fill, such as a picture. */
  control: () => Control | null;
  /** Why only the owner sets it, though its value may be read; null when the assistant may type in it. */
  ownersReason: string | null;
};

const fields = new Map<string, Field>();
const filled = new Map<string, Filled>();
const { subscribe, tell } = createListeners();

/** Registers a field; returns the function that takes it back, with its mark, when the field goes. */
export function registerField(field: Field): () => void {
  fields.set(field.id, field);
  return () => {
    if (fields.get(field.id) !== field) return;
    fields.delete(field.id);
    forgetFilled(field.id);
  };
}

export const openFields = (): Field[] => [...fields.values()];

/** What the assistant put in this field, until the owner changes, saves or undoes it. */
export const useFilled = (id: string): Filled | null =>
  useSyncExternalStore(
    subscribe,
    () => filled.get(id) ?? null,
    () => null,
  );

/** How many fields hold what the assistant put there. */
export const useFilledCount = (): number =>
  useSyncExternalStore(
    subscribe,
    () => filled.size,
    () => 0,
  );

export function forgetFilled(id: string) {
  if (filled.delete(id)) tell();
}

/** A control's value as words: a choice by its value, a switch as on or off, a secret not at all. */
export function valueOf(control: Control): string | null {
  if (control.kind === "secret") return null;
  return control.kind === "switch" ? (control.value ? "on" : "off") : control.value;
}

/** A value as a person reads it: a choice by the words on it. */
function wordsOf(control: Control, value: string): string {
  if (control.kind === "switch") return value === "on" ? "On" : "Off";
  if (control.kind === "choice") return control.choices.find((choice) => choice.value === value)?.label ?? value;
  return value;
}

/** Why `value` cannot go in, or the change that puts it in. */
function change(control: Exclude<Control, { kind: "secret" }>, value: string): string | (() => void) {
  switch (control.kind) {
    case "text":
      return () => control.set(value);
    case "switch":
      return value === "on" || value === "off" ? () => control.set(value === "on") : "It is a switch: use on or off.";
    case "choice":
      return control.open || control.choices.some((choice) => choice.value === value)
        ? () => control.set(value)
        : `It is one of ${control.choices.map((choice) => choice.value).join(", ")}.`;
  }
}

const SECRET = "That field holds a password or a key. Only the owner fills it in.";

/** Types `value` into a field, as the assistant. Says what the field holds after, or why it does not. */
export function fillField(id: string, value: string): { ok: true; was: string; now: string } | { ok: false; message: string } {
  const no = (message: string) => ({ ok: false, message }) as const;
  const field = fields.get(id);
  if (!field) return no("There is no such field on this page.");
  const control = field.control();
  if (control?.kind === "secret") return no(SECRET);
  if (!control) return no("That field is not filled in with words. The owner sets it.");
  if (field.ownersReason) return no(field.ownersReason);
  const put = change(control, value);
  if (typeof put === "string") return no(put);
  const was = valueOf(control) ?? "";
  // Now, so that what the form made of it (a trimmed or refused value) is what the assistant is told.
  flushSync(put);
  const after = field.control();
  const now = after ? (valueOf(after) ?? "") : "";
  if (now === was) return value === was ? { ok: true, was, now } : no("The form did not take that value.");
  // Filled twice, it still goes back to what the owner had.
  filled.set(id, { was, wasWords: wordsOf(control, was), ...filled.get(id), now });
  tell();
  return { ok: true, was, now };
}

/** Puts back what a field held before the assistant filled it in. */
export function undoFilled(id: string) {
  const mark = filled.get(id);
  const control = fields.get(id)?.control();
  if (!mark || !control || control.kind === "secret") return;
  const put = change(control, mark.was);
  if (typeof put !== "string") put();
  forgetFilled(id);
}

/** A field as the assistant is told of it. */
export function fieldInWords(field: Field): object {
  const control = field.control();
  const about = { field: field.id, label: field.label };
  if (!control) return { ...about, kind: "other", can_fill: false };
  if (control.kind === "secret") return { ...about, kind: "secret", can_fill: false };
  return {
    ...about,
    kind: control.kind,
    value: valueOf(control),
    ...(control.kind === "choice" ? { choices: control.choices.slice(0, 40).map((choice) => choice.value) } : {}),
    can_fill: field.ownersReason === null,
  };
}
