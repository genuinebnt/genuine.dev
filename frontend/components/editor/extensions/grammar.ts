import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { adminGrammarAddWord, adminGrammarCheck, adminGrammarSetRule } from "../../../lib/admin/client";
import { codepointOffsetsToUtf16, extractProseWithMap, isPlaceholderArtefact, mapTextOffsetToPos } from "../../../lib/editor/grammarMap";
import { findStyleIssues, type StyleKind } from "../../../lib/editor/styleChecks";
import { disabledStyleRules, setStyleRule } from "../../../lib/editor/styleSettings";
import { glossaryTerms, knownGlossaryTerms } from "../../../lib/editor/glossaryTerms";
import { blockPassages, wordsInBlock } from "../../../lib/editor/blockProse";
import { ignoreIdAt, readIgnored, rememberIgnored, styleRuleName } from "../../../lib/editor/ignoredIssues";
import { lineIcon } from "../../../lib/lineIcon";
import { onOutsidePress } from "../../../lib/outsidePress";
import type { MenuIconName } from "../../ui/menuIcons";
import { blockMarks, type BlockIssue } from "./blockMarks";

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
  /** Asks the assistant to rewrite a sentence that a style rule flagged and only a model can fix; the workspace sets it once the item talks exist. */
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

/** A marked issue, wherever it is shown, as the popover needs it. */
type Flagged = {
  message: string;
  words: string;
  kind: string;
  rule: string;
  ignoreKey: string;
  /** What to put in place of the words (nothing, for words to delete), or `null` when no fix is known. */
  fix: string | null;
  replaceWith: (text: string) => void;
  /** Set for a style rule: the sentence that a model could rewrite. */
  style: { sentence: { from: number; to: number } | null } | null;
};

const key = new PluginKey<DecorationSet>("grammar");
const styleKey = new PluginKey<DecorationSet>("style");
const DEBOUNCE_MS = 800;
/** The style rules run in the browser, so they answer sooner than the grammar request does. */
const STYLE_DEBOUNCE_MS = 350;
/**
 * Local grammar and spelling (harper-core, through `/admin/grammar-check`): wavy underlines
 * on prose, with the suggested fix a click away. Callout and aside bodies are prose in the
 * document, so they're checked like any paragraph. Any other `:::` block is one node that holds its source: its
 * sentences are read out of it (`blockProse.ts`), and marked where the block shows them (`blockMarks.ts`).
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

    const marks = blockMarks();

    const closePopover = () => {
      popover?.remove();
      popover = null;
    };

    const openPopover = (rect: DOMRect, flagged: Flagged) => {
      closePopover();
      popover = document.createElement("div");
      popover.className = "ed-pop ed-list ed-advice";
      popover.role = "menu";
      popover.ariaLabel = flagged.message;
      const message = document.createElement("p");
      message.textContent = flagged.message;
      popover.appendChild(message);
      const addButton = (icon: MenuIconName, label: string, run: () => void) => {
        const button = document.createElement("button");
        button.type = "button";
        button.role = "menuitem";
        button.className = "k-mi";
        const name = document.createElement("span");
        name.textContent = label;
        button.append(lineIcon(icon), name);
        button.onmousedown = (event) => event.preventDefault();
        button.onclick = () => {
          closePopover();
          run();
        };
        popover?.appendChild(button);
      };
      const addAction = (icon: MenuIconName, label: string, run: () => Promise<void> | void) =>
        addButton(icon, label, () => void Promise.resolve(run()).then(() => storage.recheck()));
      const { style, fix, rule } = flagged;
      if (style?.sentence && fix === null) {
        const { sentence } = style;
        addAction("star", "Rewrite the sentence", () => storage.fixSentence(sentence, flagged.message));
      }
      if (fix !== null) addButton("check", style ? "Fix it" : `Change to “${fix}”`, () => flagged.replaceWith(fix));
      addAction("hide", "Ignore", () => {
        const ignored = readIgnored();
        ignored.add(flagged.ignoreKey);
        rememberIgnored(ignored);
      });
      if (flagged.kind === "spelling") addAction("book", "Add to dictionary", () => adminGrammarAddWord(flagged.words.trim()));
      addAction("close", "Turn off this rule", () => (style ? setStyleRule(rule as StyleKind, false) : adminGrammarSetRule(rule, false)));
      document.body.appendChild(popover);
      // Under the words, or over them where the window ends, and never past its side.
      const { offsetWidth: width, offsetHeight: height } = popover;
      const below = rect.bottom + 6;
      popover.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - width - 8))}px`;
      popover.style.top = `${below + height > innerHeight - 8 ? Math.max(8, rect.top - 6 - height) : below}px`;
    };

    /** Opens the popover of an underline in the text, from what its decoration wrote on the element. */
    const openUnderline = (view: EditorView, target: HTMLElement) => {
      const { message = "", fix = "", hasFix, kind = "", rule = "", ignoreKey = "", source, sentenceFrom, sentenceTo } = target.dataset;
      const words = target.textContent ?? "";
      const from = view.posAtDOM(target, 0);
      const range = { from, to: from + words.length };
      const isStyle = source === "style";
      const sentence = { from: Number(sentenceFrom), to: Number(sentenceTo) };
      openPopover(target.getBoundingClientRect(), {
        message,
        words,
        kind,
        rule,
        ignoreKey,
        fix: (isStyle ? hasFix === "1" : fix) ? fix : null,
        style: isStyle ? { sentence: sentence.to > sentence.from ? sentence : null } : null,
        // An empty fix deletes the words (a padding word); `insertContentAt` with no content would do nothing.
        replaceWith: (text) => void (text ? editor.chain().focus().insertContentAt(range, text) : editor.chain().focus().deleteRange(range)).run(),
      });
    };

    const openBlockIssue = (view: EditorView, rect: DOMRect, issue: BlockIssue) =>
      openPopover(rect, {
        ...issue,
        fix: issue.fix || null,
        style: null,
        replaceWith: (text) => {
          const source = view.state.doc.nodeAt(issue.pos)?.attrs.source as string;
          view.dispatch(view.state.tr.setNodeAttribute(issue.pos, "source", source.slice(0, issue.from) + text + source.slice(issue.to)));
        },
      });

    const check = (view: EditorView) => {
      const mine = ++request;
      if (!storage.enabled) {
        view.dispatch(view.state.tr.setMeta(key, DecorationSet.empty));
        options.onIssues(null);
        return;
      }
      const { text, segments, placeholders, blocks } = extractProseWithMap(view.state.doc, marks.supported ? blockPassages : undefined);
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
            const ignoreId = ignoreIdAt(issue.rule, text, textFrom, textTo);
            if (ignored.has(ignoreId)) continue;
            const inBlock = wordsInBlock(text, blocks, textFrom, textTo);
            if (inBlock) {
              const { message, fix, rule } = issue;
              decorations.push(marks.decoration(view.state.doc, { ...inBlock, message, fix, rule, kind: issue.kind.toLowerCase(), ignoreKey: ignoreId }));
              continue;
            }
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
                "data-ignore-key": ignoreId,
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
      for (const issue of findStyleIssues(text, { placeholders, terms: knownGlossaryTerms() })) {
        if (disabled.has(issue.kind)) continue;
        const ignoreId = ignoreIdAt(styleRuleName(issue.kind), text, issue.from, issue.to);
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
              openUnderline(view, target);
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
          // The glossary's spellings win in the consistency rule; the underlines are redrawn once they have arrived.
          void glossaryTerms().then(() => !view.isDestroyed && checkStyle(view), () => {});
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
              openUnderline(view, target);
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
          const drawn = marks.draw(view, () => key.getState(view.state), (rect, issue) => openBlockIssue(view, rect, issue));
          const stopOutside = onOutsidePress((target) => target.closest(".ed-pop, .grammar-issue, .style-issue") !== null, closePopover);
          return {
            update(updated, previous) {
              if (!updated.state.doc.eq(previous.doc)) schedule();
              if (key.getState(updated.state) !== key.getState(previous)) drawn.update();
            },
            destroy() {
              drawn.stop();
              if (timer) clearTimeout(timer);
              request += 1;
              closePopover();
              stopOutside();
            },
          };
        },
      }),
    ];
  },
});
