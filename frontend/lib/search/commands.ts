/**
 * What the ⌘K palette can do besides find pages. Shortcut actions go through the
 * same runner as their keys (`useRunAction`), so the two can't drift apart.
 */

import { editHref } from "../navigation";
import type { ShortcutAction } from "../shortcuts";
import { isLightTheme, setSessionTheme, THEME_FAMILIES } from "../theme";
import type { Command } from "./palette";

export type CommandContext = {
  signedIn: boolean;
  pathname: string;
  run: (action: ShortcutAction) => void;
  navigate: (href: string) => void;
};

const EDITOR_AI: { id: string; label: string; instruction: string }[] = [
  {
    id: "ai-fix",
    label: "AI: fix grammar and clarity in this document",
    instruction:
      "Fix grammar, spelling, and clarity issues throughout this text. Preserve its structure, meaning, and markdown formatting — only fix actual issues, don't rewrite what's already fine.",
  },
  {
    id: "ai-improve",
    label: "AI: improve this document",
    instruction:
      "Improve the clarity, flow, and engagement of this text while preserving its structure, meaning, and markdown formatting.",
  },
];

function isEditor(pathname: string): boolean {
  return pathname.startsWith("/admin/edit") || pathname === "/admin/new";
}

/** Brings the footer's newsletter form into view, from wherever the reader is. */
function subscribe(navigate: (href: string) => void) {
  const form = document.getElementById("subscribe");
  if (!form) {
    navigate("/#subscribe");
    return;
  }
  form.scrollIntoView({ behavior: "smooth", block: "center" });
  form.querySelector("input")?.focus({ preventScroll: true });
}

/** Switches the theme family, keeping the current light or dark. */
function switchFamily(key: string) {
  const family = THEME_FAMILIES.find((f) => f.key === key);
  if (!family) return;
  setSessionTheme((isLightTheme() ? (family.light ?? family.dark) : (family.dark ?? family.light)) ?? "dark");
}

export function paletteCommands({ signedIn, pathname, run, navigate }: CommandContext): Command[] {
  const go = (id: string, label: string, href: string, keys: string): Command => ({
    id,
    label,
    keys,
    run: () => run({ kind: "go", href }),
  });

  const commands: Command[] = [
    { id: "theme", label: "Toggle theme", sub: "light · dark", keys: "T", run: () => run({ kind: "toggle-mode" }) },
    { id: "zen", label: "Zen mode", sub: "hide everything but the words", keys: "Z", run: () => run({ kind: "toggle-zen" }) },
    { id: "subscribe", label: "Subscribe to the newsletter", sub: "new posts by email", run: () => subscribe(navigate) },
    { id: "shortcuts", label: "Keyboard shortcuts", keys: "?", run: () => run({ kind: "help" }) },
    {
      id: "copy-link",
      label: "Copy link to this page",
      run: () => void navigator.clipboard.writeText(window.location.href),
    },
    go("go-writing", "Go to Writing", "/writing", "G W"),
    go("go-series", "Go to Series", "/series", "G S"),
    go("go-wiki", "Go to Wiki", "/wiki", "G K"),
    go("go-graph", "Go to Graph", "/graph", "G G"),
    go("go-discover", "Go to Discover", "/discover", "G D"),
    go("go-home", "Go home", "/", "G H"),
  ];

  if (signedIn) {
    commands.push({ id: "new-post", label: "New post", keys: "N", run: () => run({ kind: "new-post" }) });
    if (editHref(pathname)) {
      commands.push({ id: "edit", label: "Edit this page", keys: "E", run: () => run({ kind: "edit-page" }) });
    }
    commands.push(go("go-library", "Go to Library", "/admin", "G L"), go("go-analytics", "Go to Analytics", "/admin/settings/analytics", "G A"));
    if (isEditor(pathname)) {
      for (const ai of EDITOR_AI) {
        commands.push({
          id: ai.id,
          label: ai.label,
          run: () => window.dispatchEvent(new CustomEvent("editor-ai-command", { detail: { instruction: ai.instruction } })),
        });
      }
    }
  } else {
    commands.push({ id: "sign-in", label: "Sign in", sub: "the writing desk", run: () => navigate("/admin/login") });
  }

  // Seven families would crowd the list; they appear once a search finds them.
  for (const family of THEME_FAMILIES) {
    commands.push({ id: `family-${family.key}`, label: `Theme: ${family.name}`, typedOnly: true, run: () => switchFamily(family.key) });
  }
  return commands;
}
