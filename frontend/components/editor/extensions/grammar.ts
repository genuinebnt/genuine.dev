import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { adminGrammarAddWord, adminGrammarCheck, adminGrammarSetRule } from "../../../lib/admin/client";
import {
  codepointOffsetsToUtf16,
  extractProseWithMap,
  isPlaceholderArtefact,
  ignoreKey,
  mapTextOffsetToPos,
  sentenceAround,
} from "../../../lib/editor/grammarMap";

export type GrammarOptions = {
  /** How many issues the latest check found, or null while it's off. */
  onIssues: (count: number | null) => void;
};

/**
 * `enabled` is read on every check, so the strip's toggle takes effect without rebuilding the
 * editor; `recheck()` runs a check now, e.g. after the toggle turns checking back on.
 */
export type GrammarStorage = { enabled: boolean; recheck: () => void };

declare module "@tiptap/core" {
  interface Storage {
    grammar: GrammarStorage;
  }
}

const key = new PluginKey<DecorationSet>("grammar");
const DEBOUNCE_MS = 800;
const IGNORED_STORAGE_KEY = "grammar-ignored";

/** Warnings the author dismissed with "Ignore", kept in this browser (see `ignoreKey`). */
function readIgnored(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(IGNORED_STORAGE_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

function rememberIgnored(ignored: Set<string>) {
  try {
    localStorage.setItem(IGNORED_STORAGE_KEY, JSON.stringify([...ignored].slice(-500)));
  } catch {
    // Private mode: the dismissal lasts until the next check, which is acceptable.
  }
}

/**
 * Local grammar and spelling (harper-core, through `/admin/grammar-check`): wavy underlines
 * on prose, with the suggested fix a click away. Callout and aside bodies are prose in the
 * document, so they're checked like any paragraph; code and directive sources are not prose.
 */
export const Grammar = Extension.create<GrammarOptions, GrammarStorage>({
  name: "grammar",

  addOptions() {
    return { onIssues: () => {} };
  },

  addStorage() {
    return { enabled: true, recheck: () => {} };
  },

  addProseMirrorPlugins() {
    const { editor, options, storage } = this;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let request = 0;
    let popover: HTMLDivElement | null = null;

    const closePopover = () => {
      popover?.remove();
      popover = null;
    };

    const openPopover = (target: HTMLElement, from: number, to: number) => {
      closePopover();
      const rect = target.getBoundingClientRect();
      popover = document.createElement("div");
      popover.className = "ed-pop ed-list";
      popover.style.left = `${rect.left}px`;
      popover.style.top = `${rect.bottom + 6}px`;
      popover.style.maxWidth = "300px";
      const message = document.createElement("span");
      message.className = "gh";
      message.style.textTransform = "none";
      message.style.letterSpacing = "0";
      message.textContent = target.dataset.message ?? "";
      popover.appendChild(message);
      const fix = target.dataset.fix;
      const spanText = target.textContent ?? "";
      const addAction = (label: string, run: () => Promise<void> | void) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.onmousedown = (event) => event.preventDefault();
        button.onclick = () => {
          closePopover();
          void Promise.resolve(run()).then(() => storage.recheck());
        };
        popover?.appendChild(button);
      };
      if (fix) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = `Change to “${fix}”`;
        button.onmousedown = (event) => event.preventDefault();
        button.onclick = () => {
          editor.chain().focus().insertContentAt({ from, to }, fix).run();
          closePopover();
        };
        popover.appendChild(button);
      }
      addAction("Ignore", () => {
        const ignored = readIgnored();
        ignored.add(target.dataset.ignoreKey ?? "");
        rememberIgnored(ignored);
      });
      if (target.dataset.kind === "spelling") {
        addAction("Add to dictionary", () => adminGrammarAddWord(spanText.trim()));
      }
      const rule = target.dataset.rule;
      if (rule) addAction("Turn off this rule", () => adminGrammarSetRule(rule, false));
      document.body.appendChild(popover);
    };

    const check = (view: EditorView) => {
      const mine = ++request;
      if (!storage.enabled) {
        view.dispatch(view.state.tr.setMeta(key, DecorationSet.empty));
        options.onIssues(null);
        return;
      }
      const { text, segments, placeholders } = extractProseWithMap(view.state.doc);
      if (!text.trim()) {
        view.dispatch(view.state.tr.setMeta(key, DecorationSet.empty));
        options.onIssues(0);
        return;
      }
      adminGrammarCheck(text)
        .then((issues) => {
          if (mine !== request || view.isDestroyed) return;
          const utf16 = codepointOffsetsToUtf16(text);
          const ignored = readIgnored();
          const decorations: Decoration[] = [];
          for (const issue of issues) {
            const textFrom = utf16[issue.start] ?? issue.start;
            const textTo = utf16[issue.end] ?? issue.end;
            if (isPlaceholderArtefact({ from: textFrom, to: textTo, kind: issue.kind }, placeholders)) continue;
            const key = ignoreKey(issue.rule, text.slice(textFrom, textTo), sentenceAround(text, textFrom));
            if (ignored.has(key)) continue;
            const from = mapTextOffsetToPos(segments, textFrom);
            const to = mapTextOffsetToPos(segments, textTo);
            if (from === null || to === null || to <= from) continue;
            decorations.push(
              Decoration.inline(from, to, {
                class: `grammar-issue grammar-${issue.kind.toLowerCase()}`,
                "data-message": issue.message,
                "data-fix": issue.fix ?? "",
                "data-kind": issue.kind.toLowerCase(),
                "data-rule": issue.rule,
                "data-ignore-key": key,
              }),
            );
          }
          view.dispatch(view.state.tr.setMeta(key, DecorationSet.create(view.state.doc, decorations)));
          options.onIssues(decorations.length);
        })
        // A failed check leaves the last underlines up; the next edit checks again.
        .catch(() => {});
    };

    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, old) {
            const next = tr.getMeta(key) as DecorationSet | undefined;
            if (next) return next;
            return tr.docChanged ? old.map(tr.mapping, tr.doc) : old;
          },
        },
        props: {
          decorations: (state) => key.getState(state),
          handleDOMEvents: {
            mousedown(view, event) {
              const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(".grammar-issue");
              if (!target) {
                closePopover();
                return false;
              }
              const from = view.posAtDOM(target, 0);
              openPopover(target, from, from + (target.textContent?.length ?? 0));
              return false;
            },
          },
        },
        view(view) {
          const schedule = () => {
            closePopover();
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => check(view), DEBOUNCE_MS);
          };
          schedule();
          storage.recheck = () => check(view);
          const onOutside = (event: MouseEvent) => {
            const target = event.target as HTMLElement | null;
            if (!target?.closest(".ed-pop, .grammar-issue")) closePopover();
          };
          document.addEventListener("mousedown", onOutside);
          return {
            update(updated, previous) {
              if (!updated.state.doc.eq(previous.doc)) schedule();
            },
            destroy() {
              if (timer) clearTimeout(timer);
              request += 1;
              closePopover();
              document.removeEventListener("mousedown", onOutside);
            },
          };
        },
      }),
    ];
  },
});
