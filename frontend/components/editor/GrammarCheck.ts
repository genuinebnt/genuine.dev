import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { adminGrammarCheck, type GrammarIssue } from "../../lib/admin/client";
import {
  buildGrammarCheckPayload,
  codepointOffsetsToUtf16,
  isFragmentInappropriate,
  mapTextOffsetToPos,
} from "../../lib/editor/grammarMap";
import { readGrammarCheckEnabled } from "../../lib/siteExtras";

const grammarPluginKey = new PluginKey<DecorationSet>("grammarCheck");
const DEBOUNCE_MS = 800;

/** A grammar/spelling issue whose text lives in a directive's title/body attrs
 *  rather than editor prose — no ProseMirror position exists to underline, so
 *  it's surfaced in the sidebar only (see `EditorDiagTab`). */
export interface DirectiveGrammarIssue extends GrammarIssue {
  directiveName: string;
  directiveOccurrence: number;
}

export interface GrammarCheckOptions {
  /** Called after every completed check (debounced) with the directive-body
   *  issues found — prose issues render as inline decorations directly and
   *  don't need to leave the plugin. */
  onDirectiveIssues: (issues: DirectiveGrammarIssue[]) => void;
}

/**
 * Always-on local grammar/spell checking (harper-core via `/admin/grammar-check`,
 * no `AiProvider` involved — instant and free). Debounces on document changes,
 * sends one combined request covering both editor prose and every directive's
 * extracted prose (`buildGrammarCheckPayload`), and renders prose issues as
 * wavy-underline decorations. Directive-body issues have no ProseMirror
 * position to decorate — atoms store their content as node attributes, not
 * child text — so they're reported via `onDirectiveIssues` for the sidebar
 * instead.
 */
export const GrammarCheck = Extension.create<GrammarCheckOptions>({
  name: "grammarCheck",

  addOptions() {
    return {
      onDirectiveIssues: () => {},
    };
  },

  addProseMirrorPlugins() {
    const editor = this.editor;
    const options = this.options;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let requestId = 0;
    let popover: HTMLDivElement | null = null;

    const closePopover = () => {
      popover?.remove();
      popover = null;
    };

    /** Click a `.grammar-issue` span → a small popover with the message and,
     *  if harper offered one, a one-click "Fix" button. Clicking elsewhere,
     *  or the doc changing under it, closes it — never applies silently. */
    const openPopover = (target: HTMLElement, from: number, to: number) => {
      closePopover();
      const message = target.dataset.grammarMessage ?? "";
      const fix = target.dataset.grammarFix ?? "";
      const rect = target.getBoundingClientRect();

      popover = document.createElement("div");
      popover.className = "grammar-popover";
      popover.style.top = `${rect.bottom + window.scrollY + 6}px`;
      popover.style.left = `${rect.left + window.scrollX}px`;

      const msg = document.createElement("div");
      msg.className = "grammar-popover-msg";
      msg.textContent = message;
      popover.appendChild(msg);

      if (fix) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "grammar-popover-fix";
        btn.textContent = `Fix: “${fix}”`;
        btn.onmousedown = (e) => e.preventDefault();
        btn.onclick = () => {
          editor.chain().focus().deleteRange({ from, to }).insertContent(fix).run();
          closePopover();
        };
        popover.appendChild(btn);
      }

      document.body.appendChild(popover);
    };

    const runCheck = (view: import("@tiptap/pm/view").EditorView) => {
      const myRequestId = ++requestId;

      if (!readGrammarCheckEnabled()) {
        view.dispatch(view.state.tr.setMeta(grammarPluginKey, DecorationSet.empty));
        options.onDirectiveIssues([]);
        return;
      }

      const payload = buildGrammarCheckPayload(view.state.doc);

      if (!payload.text.trim()) {
        view.dispatch(view.state.tr.setMeta(grammarPluginKey, DecorationSet.empty));
        options.onDirectiveIssues([]);
        return;
      }

      adminGrammarCheck(payload.text)
        .then((issues) => {
          if (myRequestId !== requestId) return; // superseded by a newer check
          const utf16Offsets = codepointOffsetsToUtf16(payload.text);
          const proseLengthUtf16 = utf16Offsets[payload.proseLength] ?? payload.text.length;

          const decorations: Decoration[] = [];
          const directiveIssues: DirectiveGrammarIssue[] = [];

          for (const issue of issues) {
            const start = utf16Offsets[issue.start] ?? issue.start;
            const end = utf16Offsets[issue.end] ?? issue.end;

            if (end <= proseLengthUtf16) {
              const from = mapTextOffsetToPos(payload.proseSegments, start);
              const to = mapTextOffsetToPos(payload.proseSegments, end);
              if (from == null || to == null || to <= from) continue;
              decorations.push(
                Decoration.inline(from, to, {
                  class: `grammar-issue grammar-${issue.kind.toLowerCase()}`,
                  "data-grammar-message": issue.message,
                  "data-grammar-fix": issue.fix ?? "",
                }),
              );
              continue;
            }

            const segment = payload.directiveSegments.find(
              (seg) => start >= seg.textFrom && start <= seg.textTo,
            );
            if (!segment) continue;
            if (isFragmentInappropriate(issue.message)) continue;
            directiveIssues.push({
              ...issue,
              directiveName: segment.name,
              directiveOccurrence: segment.occurrence,
            });
          }

          view.dispatch(
            view.state.tr.setMeta(grammarPluginKey, DecorationSet.create(view.state.doc, decorations)),
          );
          options.onDirectiveIssues(directiveIssues);
        })
        .catch(() => {
          // Network hiccup — leave existing decorations up; the next debounced
          // check (triggered by further typing) tries again.
        });
    };

    return [
      new Plugin({
        key: grammarPluginKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, old) {
            const meta = tr.getMeta(grammarPluginKey) as DecorationSet | undefined;
            if (meta) return meta;
            return tr.docChanged ? old.map(tr.mapping, tr.doc) : old;
          },
        },
        props: {
          decorations(state) {
            return grammarPluginKey.getState(state);
          },
          handleDOMEvents: {
            mousedown(view, event) {
              const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(".grammar-issue");
              if (!target) {
                closePopover();
                return false;
              }
              const from = view.posAtDOM(target, 0);
              const to = from + (target.textContent?.length ?? 0);
              openPopover(target, from, to);
              return false;
            },
          },
        },
        view(view) {
          const schedule = () => {
            closePopover();
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => runCheck(view), DEBOUNCE_MS);
          };
          schedule();

          // `handleDOMEvents` only sees clicks inside the editor's own DOM;
          // the popover is appended to `document.body` so it can escape the
          // editor's overflow/scroll container, which puts closing it on an
          // outside click outside that reach too.
          const onDocumentMouseDown = (event: MouseEvent) => {
            if ((event.target as HTMLElement | null)?.closest(".grammar-popover")) return;
            if ((event.target as HTMLElement | null)?.closest(".grammar-issue")) return;
            closePopover();
          };
          document.addEventListener("mousedown", onDocumentMouseDown);

          // Reacts immediately on toggle (clears decorations when turned off,
          // runs a real check when turned on) instead of waiting for the next
          // doc-change-triggered debounce, which might be a while away.
          const onEnabledChanged = () => {
            if (timer) clearTimeout(timer);
            runCheck(view);
          };
          window.addEventListener("grammar-check-enabled-changed", onEnabledChanged);

          return {
            update(updatedView, prevState) {
              if (!updatedView.state.doc.eq(prevState.doc)) schedule();
            },
            destroy() {
              if (timer) clearTimeout(timer);
              document.removeEventListener("mousedown", onDocumentMouseDown);
              window.removeEventListener("grammar-check-enabled-changed", onEnabledChanged);
              closePopover();
            },
          };
        },
      }),
    ];
  },
});
