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
import { findStyleIssues, type StyleKind } from "../../../lib/editor/styleChecks";
import { disabledStyleRules, setStyleRule } from "../../../lib/editor/styleSettings";

export type GrammarOptions = {
  /** How many issues the latest check found, or null while it's off. */
  onIssues: (count: number | null) => void;
  /** How many style issues of each kind the latest check found, or null while checking is off. */
  onStyle: (counts: Partial<Record<StyleKind, number>> | null) => void;
};

/**
 * `enabled` is read on every check, so the strip's toggle takes effect without rebuilding the
 * editor; `recheck()` runs a check now, e.g. after the toggle turns checking back on.
 */
export type GrammarStorage = {
  enabled: boolean;
  recheck: () => void;
  /** Asks the assistant to rewrite a sentence that a style rule flagged and only a model can fix; the workspace sets it once the composer exists. */
  fixSentence: (range: { from: number; to: number }, message: string) => void;
  /** Applies every flagged fix of one style rule at once (the Checks tab's "Fix all"). */
  fixAllStyle: (kind: StyleKind) => void;
  /** Scrolls to and selects the first underline of a style rule (the Checks tab's "Review"). */
  revealStyle: (kind: StyleKind) => void;
};

declare module "@tiptap/core" {
  interface Storage {
    grammar: GrammarStorage;
  }
}

const key = new PluginKey<DecorationSet>("grammar");
const styleKey = new PluginKey<DecorationSet>("style");
const DEBOUNCE_MS = 800;
/** The style rules run in the browser, so they answer sooner than the grammar request does. */
const STYLE_DEBOUNCE_MS = 350;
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
    return { onIssues: () => {}, onStyle: () => {} };
  },

  addStorage() {
    return { enabled: true, recheck: () => {}, fixSentence: () => {}, fixAllStyle: () => {}, revealStyle: () => {} };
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
      const isStyle = target.dataset.source === "style";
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
      const sentenceFrom = Number(target.dataset.sentenceFrom);
      const sentenceTo = Number(target.dataset.sentenceTo);
      if (isStyle && target.dataset.hasFix !== "1" && sentenceTo > sentenceFrom) {
        addAction("Rewrite the sentence", () => storage.fixSentence({ from: sentenceFrom, to: sentenceTo }, target.dataset.message ?? ""));
      }
      if ((isStyle && target.dataset.hasFix === "1") || (!isStyle && fix)) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = isStyle ? "Fix it" : `Change to “${fix}”`;
        button.onmousedown = (event) => event.preventDefault();
        button.onclick = () => {
          // An empty fix deletes the words (a padding word); `insertContentAt` with no content would do nothing.
          if (fix) editor.chain().focus().insertContentAt({ from, to }, fix).run();
          else editor.chain().focus().deleteRange({ from, to }).run();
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
      if (rule && isStyle) addAction("Turn off this rule", () => setStyleRule(rule as StyleKind, false));
      else if (rule) addAction("Turn off this rule", () => adminGrammarSetRule(rule, false));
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

    /** Runs the local style rules over the draft's prose and underlines what they find. */
    const checkStyle = (view: EditorView) => {
      if (!storage.enabled) {
        view.dispatch(view.state.tr.setMeta(styleKey, DecorationSet.empty));
        options.onStyle(null);
        return;
      }
      const { text, segments, placeholders } = extractProseWithMap(view.state.doc);
      const disabled = disabledStyleRules();
      const ignored = readIgnored();
      const decorations: Decoration[] = [];
      const counts: Partial<Record<StyleKind, number>> = {};
      for (const issue of findStyleIssues(text, { placeholders })) {
        if (disabled.has(issue.kind)) continue;
        const ignoreId = ignoreKey(`style:${issue.kind}`, text.slice(issue.from, issue.to), sentenceAround(text, issue.from));
        if (ignored.has(ignoreId)) continue;
        const from = mapTextOffsetToPos(segments, issue.from);
        const to = mapTextOffsetToPos(segments, issue.to);
        if (from === null || to === null || to <= from) continue;
        const sentenceFrom = issue.sentence ? mapTextOffsetToPos(segments, issue.sentence.from) : null;
        const sentenceTo = issue.sentence ? mapTextOffsetToPos(segments, issue.sentence.to) : null;
        decorations.push(
          Decoration.inline(from, to, {
            class: `style-issue style-${issue.kind}`,
            "data-source": "style",
            "data-message": issue.message,
            "data-kind": issue.kind,
            "data-rule": issue.kind,
            "data-fix": issue.replacement ?? "",
            "data-has-fix": issue.replacement === undefined ? "" : "1",
            "data-sentence-from": String(sentenceFrom ?? ""),
            "data-sentence-to": String(sentenceTo ?? ""),
            "data-ignore-key": ignoreId,
          }, { styleKind: issue.kind, replacement: issue.replacement }),
        );
        counts[issue.kind] = (counts[issue.kind] ?? 0) + 1;
      }
      view.dispatch(view.state.tr.setMeta(styleKey, DecorationSet.create(view.state.doc, decorations)));
      options.onStyle(counts);
    };

    return [
      new Plugin<DecorationSet>({
        key: styleKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, old) {
            const next = tr.getMeta(styleKey) as DecorationSet | undefined;
            if (next) return next;
            return tr.docChanged ? old.map(tr.mapping, tr.doc) : old;
          },
        },
        props: {
          decorations: (state) => styleKey.getState(state),
          handleDOMEvents: {
            mousedown(view, event) {
              const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(".style-issue");
              if (!target || (event.target as HTMLElement).closest(".grammar-issue")) return false;
              const from = view.posAtDOM(target, 0);
              openPopover(target, from, from + (target.textContent?.length ?? 0));
              return false;
            },
          },
        },
        view(view) {
          let styleTimer: ReturnType<typeof setTimeout> | null = null;
          const schedule = () => {
            if (styleTimer) clearTimeout(styleTimer);
            styleTimer = setTimeout(() => checkStyle(view), STYLE_DEBOUNCE_MS);
          };
          schedule();
          const flagged = (kind: StyleKind) =>
            (styleKey.getState(view.state)?.find() ?? []).filter((decoration) => decoration.spec.styleKind === kind);
          storage.fixAllStyle = (kind) => {
            // Back to front, so an earlier fix never moves the positions of the ones still to apply.
            const fixes = flagged(kind).filter((decoration) => typeof decoration.spec.replacement === "string").sort((a, b) => b.from - a.from);
            if (!fixes.length) return;
            const tr = view.state.tr;
            for (const decoration of fixes) {
              const replacement = decoration.spec.replacement as string;
              if (replacement) tr.insertText(replacement, decoration.from, decoration.to);
              else tr.delete(decoration.from, decoration.to);
            }
            view.dispatch(tr);
            storage.recheck();
          };
          storage.revealStyle = (kind) => {
            const first = flagged(kind).sort((a, b) => a.from - b.from)[0];
            if (!first) return;
            editor.chain().focus().setTextSelection({ from: first.from, to: first.to }).scrollIntoView().run();
          };
          return {
            update(updated, previous) {
              if (!updated.state.doc.eq(previous.doc)) schedule();
            },
            destroy() {
              if (styleTimer) clearTimeout(styleTimer);
            },
          };
        },
      }),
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
                // The style plugin's handler runs first and has just opened its own popover for this click.
                if (!(event.target as HTMLElement | null)?.closest(".style-issue")) closePopover();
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
          storage.recheck = () => {
            check(view);
            checkStyle(view);
          };
          const onOutside = (event: MouseEvent) => {
            const target = event.target as HTMLElement | null;
            if (!target?.closest(".ed-pop, .grammar-issue, .style-issue")) closePopover();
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
