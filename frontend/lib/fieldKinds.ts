import type { HTMLAttributes } from "react";

/**
 * The right keyboard on every field (board 33, M351). A field says what it holds and gets the attributes that make a phone offer the
 * right keys: the URL keyboard with a Go key for an address, no capital or autocorrect in a slug, a search key on a search box.
 * Every `<input>` and `<textarea>` spreads `fieldProps(kind)` or `areaProps(kind)` (a test fails otherwise).
 */
export type FieldKind =
  /** Prose a person writes: a title, a description, a label. */
  | "text"
  /** A person's name. */
  | "name"
  | "email"
  /** A web address or a social link. */
  | "url"
  /** A slug, a tag or a key: lower case, no autocorrect. */
  | "slug"
  /** A whole number. */
  | "number"
  /** A number with a decimal point. */
  | "decimal"
  | "search"
  /** Code, a path, a model name, a repository: exactly what was typed. */
  | "code"
  /** A question or an instruction for the assistant; Enter sends it. */
  | "chat"
  /** A key or a token that is not a password. */
  | "secret"
  | "password"
  /** A trap field for bots that a person never sees. */
  | "honeypot";

/** The attributes a kind sets; spread them on an `<input>` or `<textarea>`. */
export type FieldAttributes = Pick<HTMLAttributes<HTMLElement>, "inputMode" | "enterKeyHint" | "autoCapitalize" | "autoCorrect" | "spellCheck"> & { autoComplete: string; /** The field holds a secret: the assistant is told that it is there and never what it holds. */ "data-secret"?: "" };

const NEVER_CHANGED = { autoComplete: "off", autoCapitalize: "off", autoCorrect: "off", spellCheck: false } as const;

const KINDS: Record<FieldKind, FieldAttributes> = {
  text: { autoComplete: "off", autoCapitalize: "sentences", enterKeyHint: "next" },
  name: { autoComplete: "name", autoCapitalize: "words", enterKeyHint: "next" },
  email: { ...NEVER_CHANGED, autoComplete: "email", inputMode: "email", enterKeyHint: "next" },
  url: { ...NEVER_CHANGED, inputMode: "url", enterKeyHint: "go" },
  slug: { ...NEVER_CHANGED, inputMode: "text", enterKeyHint: "next" },
  number: { ...NEVER_CHANGED, inputMode: "numeric", enterKeyHint: "done" },
  decimal: { ...NEVER_CHANGED, inputMode: "decimal", enterKeyHint: "done" },
  search: { ...NEVER_CHANGED, inputMode: "search", enterKeyHint: "search" },
  code: { ...NEVER_CHANGED, inputMode: "text", enterKeyHint: "done" },
  chat: { autoComplete: "off", autoCapitalize: "sentences", enterKeyHint: "send" },
  secret: { ...NEVER_CHANGED, enterKeyHint: "done", "data-secret": "" },
  password: { ...NEVER_CHANGED, autoComplete: "current-password", enterKeyHint: "done", "data-secret": "" },
  honeypot: { ...NEVER_CHANGED },
};

/** The attributes for a single-line field; `overrides` is for the odd one out (`autoComplete: "new-password"`). */
export function fieldProps(kind: FieldKind, overrides: Partial<FieldAttributes> = {}): FieldAttributes {
  return { ...KINDS[kind], ...overrides };
}

/** The attributes for a multi-line field: Enter starts a new line there, so it keeps its own key unless the kind is a message. */
export function areaProps(kind: FieldKind, overrides: Partial<FieldAttributes> = {}): FieldAttributes {
  const attributes = fieldProps(kind, overrides);
  return kind === "chat" || overrides.enterKeyHint ? attributes : { ...attributes, enterKeyHint: "enter" };
}
