"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { useEditorState } from "@tiptap/react";
import { activateRenderedDoc } from "../DocInteractive";
import { HeaderPlace } from "../header/HeaderPlace";
import type { EditDoc, RevisionDetail } from "../../lib/admin/types";
import { describeBlock, type InsertItem } from "../../lib/editor/blocks";
import type { Check } from "../../lib/editor/checks";
import { isZen } from "../../lib/editor/layout";
import { loadRenderer } from "../../lib/editor/renderWasm";
import { tabHref } from "../../lib/editor/openTabs";
import { COLLECTIONS } from "../../lib/library";
import { clampWidth, DEFAULT_WIDTHS, parseWidths, WIDTHS_STORAGE_KEY, type PanelSide, type PanelWidths } from "../../lib/editor/panelWidths";
import { continueWriting, fieldId, requestRewrite, runCheckAction } from "./aiTasks";
import { Canvas } from "./Canvas";
import { LinkPopover, SlashMenu, WikilinkMenu } from "./CanvasMenus";
import { CompareDialog, FromNotesDialog, InsertMenu, MediaDialog, NewDocumentMenu, PublishDialog, ShortcutSheet, Toasts } from "./Dialogs";
import { selectedBlock } from "./extensions/blockFocus";
import { FormatStrip, PhoneToolbar, type AiAction } from "./FormatStrip";
import { EDITOR_COMMAND_EVENT, EDITOR_INSERT_EVENT, type EditorCommand } from "../../lib/editor/commands";
import { LeftPanel, useRevisions } from "./LeftPanels";
import { MarkdownView } from "./MarkdownView";
import { RightPanel } from "./RightPanel";
import { useEditorSession, type EditorSession } from "./useEditorSession";
import { ActivityBar, DocBar, DocTabs, PhoneBar, StatusBar } from "./WorkspaceChrome";

const KIND_TAB: Record<string, string> = { post: COLLECTIONS.posts.label, wiki: COLLECTIONS.wiki.label, page: COLLECTIONS.pages.label };

type Overlay =
  | { kind: "publish"; mode: "now" | "schedule" }
  | { kind: "compare"; revision: RevisionDetail; label: string }
  | { kind: "shortcuts" }
  | { kind: "media"; mode: "upload" | "library" }
  | { kind: "insert"; anchor: HTMLElement }
  | { kind: "new"; anchor: HTMLElement }
  | { kind: "fromNotes" }
  | { kind: "link"; anchor: DOMRect | HTMLElement }
  | null;

/** The selected block, for the status bar: "Block: Callout · warn". */
function useBlockWhere(session: EditorSession): string {
  return (
    useEditorState({
      editor: session.editor,
      selector: ({ editor }) => {
        if (!editor) return "";
        const block = selectedBlock(editor.state);
        if (!block) return "";
        const { name, detail } = describeBlock(editor.state.doc.child(block.index));
        return `Block: ${name}${detail ? ` · ${detail}` : ""}`;
      },
    }) ?? ""
  );
}

/** Typewriter mode is a habit, so it is remembered; the extension reads it from its storage. */
function useTypewriterPreference(editor: EditorSession["editor"]) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try {
      setOn(localStorage.getItem("ed-typewriter") === "1");
    } catch {}
  }, []);
  useEffect(() => {
    if (!editor) return;
    editor.storage.typewriter.enabled = on;
    editor.view.dispatch(editor.state.tr);
    try {
      localStorage.setItem("ed-typewriter", on ? "1" : "0");
    } catch {}
  }, [editor, on]);
  return [on, setOn] as const;
}

/** The document as readers will get it, rendered by the same WASM renderer as the site. */
function Preview({ session, onClose }: { session: EditorSession; onClose: () => void }) {
  const { rendered, fields } = session;
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (body.current ? activateRenderedDoc(body.current) : undefined), [rendered?.html]);
  return (
    <div className="ed-scroll">
      <div className="ed-doc">
        <div className="ed-meta">
          <span className="k-pill c" style={{ "--c": "var(--fnc)" } as CSSProperties}>
            PREVIEW
          </span>
          <span className="cap">as readers will see it</span>
          <span className="sp" />
          <button type="button" className="k-btn xs" onClick={onClose}>
            Back to editing <kbd>esc</kbd>
          </button>
        </div>
        <h1 className="ed-title">{fields.title || "Untitled"}</h1>
        {fields.summary && <p className="ed-dek">{fields.summary}</p>}
        <div ref={body} className="px ed-px" style={{ marginTop: 20 }} dangerouslySetInnerHTML={{ __html: rendered?.html ?? "" }} />
      </div>
    </div>
  );
}

/**
 * Loads the WASM renderer, then opens the workspace: the editor reads and writes Markdown only
 * through it, so nothing can be edited before it's there.
 */
export function EditorScreen({ initial }: { initial: EditDoc }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    let cancelled = false;
    loadRenderer()
      .then(() => !cancelled && setState("ready"))
      .catch(() => !cancelled && setState("failed"));
    return () => {
      cancelled = true;
    };
  }, []);
  if (state === "failed") {
    return (
      <div className="ed-ws ed-state" role="alert">
        <b>The editor couldn&apos;t start</b>
        <span className="cap">Its renderer didn&apos;t load. Check the connection and reload the page.</span>
      </div>
    );
  }
  if (state === "loading") {
    return (
      <div className="ed-ws ed-state" aria-busy="true">
        <span className="cap">Opening the editor…</span>
      </div>
    );
  }
  return <EditorWorkspace initial={initial} />;
}

/**
 * The admin editor, 1:1 with docs/redesign/Editor.dc.html: open documents as tabs, the
 * document bar, the formatting strip, then activity bar · left panel · page · right panel,
 * and the status bar. Dialogs and menus come from EditorParts.dc.html.
 */
export function EditorWorkspace({ initial }: { initial: EditDoc }) {
  const session = useEditorSession(initial);
  const { editor, layout, dispatchLayout, fields, persist, sendChat, toasts, dismissToast } = session;
  const router = useRouter();
  const revisions = useRevisions(session);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [preview, setPreview] = useState(false);
  const [typewriter, setTypewriter] = useTypewriterPreference(editor);
  const [markdownWhere, setMarkdownWhere] = useState("");
  const [jumpLine, setJumpLine] = useState<number | null>(null);
  const blockWhere = useBlockWhere(session);
  const close = useCallback(() => setOverlay(null), []);

  // Code blocks' "✦ explain" asks in the AI tab.
  useEffect(() => {
    if (!editor) return;
    editor.storage.bridge.explainCode = (code, language) => {
      dispatchLayout({ type: "openRight", tab: "ai" });
      void sendChat(`Explain this ${language} code from the draft, line by line where it matters:\n\n\`\`\`${language}\n${code}\n\`\`\``, `Explain the ${language} block`);
    };
  }, [editor, dispatchLayout, sendChat]);

  // ⌘K over a selection (the editor's own key handler raises this).
  useEffect(() => {
    const onLink = () => {
      if (!editor) return;
      const { from, to } = editor.state.selection;
      const start = editor.view.coordsAtPos(from);
      const end = editor.view.coordsAtPos(to);
      setOverlay({ kind: "link", anchor: new DOMRect(start.left, start.top, Math.max(1, end.right - start.left), end.bottom - start.top) });
    };
    window.addEventListener("editor-link", onLink);
    return () => window.removeEventListener("editor-link", onLink);
  }, [editor]);

  const focusField = useCallback(
    (field: "title" | "slug" | "summary" | "topic" | "coverart") => {
      if (field !== "title") dispatchLayout({ type: "openRight", tab: "document" });
      window.setTimeout(() => document.getElementById(fieldId(field))?.focus(), 0);
    },
    [dispatchLayout],
  );
  const showLine = useCallback(
    (line: number) => {
      if (layout.view !== "markdown") dispatchLayout({ type: "setView", view: "markdown" });
      setJumpLine(line);
    },
    [layout.view, dispatchLayout],
  );
  const onCheckAction = (check: Check) => check.action && runCheckAction(session, check.action.run, check.action.ai, { focusField, showLine });

  const insertMarkdown = (source: string) => {
    if (!editor || !source) return;
    editor.chain().focus().insertContent(session.renderer.parse(source).content ?? []).run();
  };
  const insertItem = (item: InsertItem) => {
    setOverlay(null);
    if (item.insert.kind === "image") setOverlay({ kind: "media", mode: "upload" });
    else insertMarkdown(item.insert.source);
  };
  /** Writes the block the owner described, in the site's Markdown, and inserts it after the cursor. */
  const describeBlock = (description: string) => {
    setOverlay(null);
    void session
      .ask(
        "Write one block for a technical blog post, in genuine.dev Markdown, from this description. Use a directive block (such as :::callout, :::timeline or :::tabs) only when the description calls for one; otherwise plain Markdown. Answer with the Markdown only, no commentary and no code fence around it.",
        description,
      )
      .then((answer) => insertMarkdown(answer.replace(/^```(?:markdown|md)?\n/, "").replace(/\n```$/, "")))
      .catch(session.aiFailed);
  };
  const onAi = (action: AiAction) => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    void requestRewrite(session, action, from, to).catch(session.aiFailed);
  };
  const openPublish = (mode: "now" | "schedule") => setOverlay({ kind: "publish", mode });
  const closeTab = (closing: string) => {
    const remaining = session.closeTab(closing);
    if (closing === session.tab) router.push(remaining.length ? tabHref(remaining[remaining.length - 1]) : "/admin");
  };

  // The workspace's keys. Captured before the editor sees them: ⌘B is the left panel here,
  // as on the board, not bold.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      const handled = (() => {
        if (event.key === "Escape" && preview) return (setPreview(false), true);
        if (event.altKey && !mod && event.code === "BracketRight") return (void continueWriting(session).catch(session.aiFailed), true);
        if (!mod) return false;
        switch (event.code) {
          case "KeyS":
            return (void persist(), true);
          case "KeyB":
            return (dispatchLayout({ type: event.altKey ? "toggleRight" : "toggleLeft" }), true);
          case "Period":
            return (dispatchLayout({ type: "toggleZen" }), true);
          case "KeyM":
            return event.shiftKey ? (dispatchLayout({ type: "toggleView" }), true) : false;
          case "KeyP":
            return event.shiftKey ? (fields.status !== "published" && openPublish("now"), true) : (setPreview((on) => !on), true);
          case "Slash":
            return (setOverlay((current) => (current?.kind === "shortcuts" ? null : { kind: "shortcuts" })), true);
          default:
            return false;
        }
      })();
      if (handled) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [session, persist, dispatchLayout, fields.status, preview]);

  // ⌘K's author commands (lib/search/commands.ts).
  useEffect(() => {
    const onCommand = (event: Event) => {
      switch ((event as CustomEvent<EditorCommand>).detail) {
        case "save":
          return void persist();
        case "preview":
          return setPreview((on) => !on);
        case "typewriter":
          return setTypewriter((on) => !on);
        case "publish":
          return fields.status !== "published" ? openPublish("now") : undefined;
        case "schedule":
          return openPublish("schedule");
        case "unpublish":
          return fields.status === "published" ? void session.unpublish() : undefined;
      }
    };
    window.addEventListener(EDITOR_COMMAND_EVENT, onCommand);
    return () => window.removeEventListener(EDITOR_COMMAND_EVENT, onCommand);
  }, [session, persist, fields.status]);

  // ⌘K's "insert into the post" (utility answers and block templates).
  useEffect(() => {
    const onInsert = (event: Event) => insertMarkdown((event as CustomEvent<string>).detail);
    window.addEventListener(EDITOR_INSERT_EVENT, onInsert);
    return () => window.removeEventListener(EDITOR_INSERT_EVENT, onInsert);
  });

  useVisualViewportPin();
  const [widths, setWidths] = useState<PanelWidths>(DEFAULT_WIDTHS);
  const [resizing, setResizing] = useState(false);
  // Read after mount so server and client render the same first frame.
  useEffect(() => {
    try {
      setWidths(parseWidths(localStorage.getItem(WIDTHS_STORAGE_KEY)));
    } catch {
      // Storage blocked: the defaults stand.
    }
  }, []);
  const resizePanel = useCallback((side: PanelSide, width: number | null, final = false) => {
    setWidths((current) => {
      const next = { ...current, [side]: width === null ? DEFAULT_WIDTHS[side] : clampWidth(side, width) };
      if (final || width === null) {
        try {
          localStorage.setItem(WIDTHS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Storage blocked: the width holds for this visit only.
        }
      }
      return next;
    });
  }, []);
  const zen = isZen(layout);
  const where = layout.view === "markdown" ? markdownWhere : blockWhere;
  const visual = layout.view === "visual";

  return (
    <div className={`ed-ws${zen ? " zen" : ""}${typewriter ? " typewriter" : ""}`}>
      <HeaderPlace tab={KIND_TAB[fields.kind] ?? COLLECTIONS.everything.label} here={fields.title || "Untitled"} />
      <PhoneBar session={session} onPublish={() => openPublish("now")} />
      <DocTabs session={session} onNew={(anchor) => setOverlay({ kind: "new", anchor })} onClose={closeTab} />
      <DocBar session={session} onPublish={() => openPublish("now")} onSchedule={() => openPublish("schedule")} onPreview={() => setPreview((on) => !on)} />
      <FormatStrip
        session={session}
        onInsertMarkdown={insertMarkdown}
        onInsertMenu={(anchor) => setOverlay({ kind: "insert", anchor })}
        onImage={(mode) => setOverlay({ kind: "media", mode })}
        onLink={(anchor) => setOverlay({ kind: "link", anchor })}
        onAi={onAi}
      />
      <div className={`vs${resizing ? " resizing" : ""}`} style={{ "--lw": layout.leftOpen ? `${widths.left}px` : "0px", "--rw": layout.rightOpen ? `${widths.right}px` : "0px" } as CSSProperties}>
        <ActivityBar session={session} historyCount={revisions?.length ?? 0} />
        <LeftPanel session={session} width={widths.left} onResize={resizePanel} onResizing={setResizing} revisions={revisions} onCompare={(revision, label) => setOverlay({ kind: "compare", revision, label })} />
        <section className="pane c">
          {preview ? (
            <Preview session={session} onClose={() => setPreview(false)} />
          ) : visual ? (
            <Canvas session={session} />
          ) : (
            <MarkdownView session={session} jumpLine={jumpLine} onJumped={() => setJumpLine(null)} onWhere={setMarkdownWhere} />
          )}
        </section>
        <RightPanel session={session} width={widths.right} onResize={resizePanel} onResizing={setResizing} onCheckAction={onCheckAction} />
      </div>
      <StatusBar session={session} where={where} revisions={revisions?.length ?? 0} onShortcuts={() => setOverlay({ kind: "shortcuts" })} />
      {visual && !preview && (
        <PhoneToolbar
          session={session}
          onInsertMarkdown={insertMarkdown}
          onInsertMenu={(anchor) => setOverlay({ kind: "insert", anchor })}
          onContinue={() => void continueWriting(session).catch(session.aiFailed)}
        />
      )}

      {visual && !preview && <SlashMenu session={session} onImage={(mode) => setOverlay({ kind: "media", mode })} />}
      {visual && !preview && <WikilinkMenu session={session} />}
      {overlay?.kind === "link" && <LinkPopover session={session} anchor={overlay.anchor} onClose={close} />}
      {overlay?.kind === "insert" && <InsertMenu anchor={overlay.anchor} onInsert={insertItem} onDescribe={describeBlock} onClose={close} />}
      {overlay?.kind === "new" && <NewDocumentMenu session={session} anchor={overlay.anchor} onClose={close} onFromNotes={() => setOverlay({ kind: "fromNotes" })} />}
      {overlay?.kind === "fromNotes" && <FromNotesDialog session={session} onClose={close} />}
      {overlay?.kind === "publish" && <PublishDialog session={session} initialMode={overlay.mode} onClose={close} />}
      {overlay?.kind === "compare" && <CompareDialog session={session} revision={overlay.revision} label={overlay.label} onClose={close} />}
      {overlay?.kind === "shortcuts" && <ShortcutSheet onClose={close} />}
      {overlay?.kind === "media" && <MediaDialog session={session} initialMode={overlay.mode} onClose={close} />}
      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

/**
 * Publishes the visual viewport's top and height as `--ed-vv-top` / `--ed-vv-height` on the
 * root. A phone's on-screen keyboard shrinks the visual viewport but not `100dvh` (iOS), so the
 * phone layout sizes the workspace by these to keep its toolbar just above the keyboard.
 */
function useVisualViewportPin() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement.style;
    const update = () => {
      root.setProperty("--ed-vv-top", `${viewport.offsetTop}px`);
      root.setProperty("--ed-vv-height", `${viewport.height}px`);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      root.removeProperty("--ed-vv-top");
      root.removeProperty("--ed-vv-height");
    };
  }, []);
}
