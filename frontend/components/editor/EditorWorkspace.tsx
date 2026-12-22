"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { EditorSkeleton } from "./EditorSkeleton";
import { useLayer } from "../../hooks/useLayer";
import { useViewport } from "../../hooks/useViewport";
import { registerPageContent } from "../../lib/agent/pageContent";
import { useEditorState } from "@tiptap/react";
import { HeaderPlace } from "../header/HeaderPlace";
import type { EditDoc, RevisionDetail } from "../../lib/admin/types";
import { describeBlock, type InsertItem } from "../../lib/editor/blocks";
import type { Check, EditableField } from "../../lib/editor/checks";
import { FIND_FIELD } from "./FindPanel";
import { FOLD_OF_FIELD } from "../../lib/editor/readiness";
import { openFold } from "./Fold";
import { rightViews } from "../../lib/editor/layout";
import { loadRenderer } from "../../lib/editor/renderWasm";
import { tabHref } from "../../lib/editor/openTabs";
import { COLLECTIONS } from "../../lib/library";
import { canvasRoom, DEFAULT_WIDTHS, MIN_CANVAS_PX, parseWidths, resized, RIGHT_EXPANDED, rightThatFitsBesideLeft, widestRight, widthFor, WIDTHS_STORAGE_KEY, type PanelSide, type PanelWidths } from "../../lib/editor/panelWidths";
import { insertTargetAt } from "../../lib/editor/composeTargets";
import { continueWriting, fieldId, fixSentence, requestRewrite, runCheckAction } from "./aiTasks";
import { Canvas } from "./Canvas";
import { LinkPopover, SlashMenu, WikilinkMenu } from "./CanvasMenus";
import { CodebaseTemplateDialog } from "./codebase/TemplateDialog";
import { TraceDialog } from "./TraceDialog";
import { SavedElsewhere } from "./SavedElsewhere";
import { SessionGuard } from "./SessionGuard";
import { useSaveOrPublish } from "./useSaveOrPublish";
import { CompareDialog, FromNotesDialog, InsertMenu, MediaDialog, NewDocumentMenu, ShortcutSheet, Toasts } from "./Dialogs";
import { PhoneSheet, PhoneSheetBar, type SheetState, type SheetTab } from "./PhoneSheet";
import { PreviewPane } from "./PreviewPane";
import { PhoneRewriteBar } from "./RewriteCards";
import { PublishDialog, takeJustPublished } from "./PublishDialog";
import { selectedBlock } from "./extensions/blockFocus";
import { FormatStrip, PhoneToolbar, type AiAction } from "./FormatStrip";
import { EDITOR_COMMAND_EVENT, EDITOR_INSERT_EVENT, type EditorCommand } from "../../lib/editor/commands";
import { useRevisions } from "./HistoryPanel";
import { LeftPanel } from "./LeftPanels";
import { ViewDragProvider } from "./ViewDrag";
import { MarkdownView } from "./MarkdownView";
import { AiTab } from "./AiTab";
import { PoppedAi } from "./PoppedAi";
import { PanelRail, RightPanel } from "./RightPanel";
import { useCuttings } from "./useCuttings";
import { useFloatingPanels, usePhoneEditor } from "./usePhoneEditor";
import { usePurposeCheck } from "./usePurposeCheck";
import { useKeptRewrites } from "./useKeptRewrites";
import { useStagedEdits } from "./useStagedEdits";
import { useEditorSession, type EditorSession } from "./useEditorSession";
import { ActivityBar, DocRow, PhoneBar, StatusBar } from "./WorkspaceChrome";
import { ZenBar } from "./ZenBar";
import { useVisualViewport } from "../../lib/useVisualViewport";

/** Whether the AI chat floats over the page rather than sitting in the side panel. */
const AI_POPPED_KEY = "editor-ai-popped";

const KIND_TAB: Record<string, string> = { post: COLLECTIONS.posts.label, wiki: COLLECTIONS.wiki.label, page: COLLECTIONS.pages.label };

type Overlay =
  | { kind: "publish"; mode: "now" | "schedule"; resumeAt?: number }
  | { kind: "compare"; revision: RevisionDetail; label: string }
  | { kind: "shortcuts" }
  | { kind: "media"; mode: "upload" | "library" }
  | { kind: "codebase" }
  | { kind: "trace" }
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
    return <EditorSkeleton waitingFor="renderer" />;
  }
  return <EditorWorkspace initial={initial} />;
}

/**
 * The admin editor, 1:1 with docs/redesign/Editor.dc.html and EditorRoom.dc.html: one row for the open
 * documents and what to do with this one, the formatting strip, then activity bar · left panel · page · right panel,
 * and the status bar. Dialogs and menus come from EditorParts.dc.html.
 */
export function EditorWorkspace({ initial }: { initial: EditDoc }) {
  const session = useEditorSession(initial);
  useKeptRewrites(session);
  useStagedEdits(session);
  useEffect(() => {
    // The grammar extension is built before the session, so it reads this from its storage.
    if (session.editor) session.editor.storage.grammar.fixSentence = (range, message) => void fixSentence(session, range, message).catch(session.aiFailed);
  }, [session]);
  const { editor, layout, dispatchLayout, fields, sendChat, toasts, dismissToast } = session;
  const saveOrPublish = useSaveOrPublish(session);
  const router = useRouter();
  const history = useRevisions(session);
  const cuttings = useCuttings(session);
  const purposes = usePurposeCheck(session);
  const revisions = history.revisions;
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [preview, setPreview] = useState(false);
  const [typewriter, setTypewriter] = useTypewriterPreference(editor);
  const [sheet, setSheet] = useState<SheetState>(null);
  const onPhone = usePhoneEditor();
  const floating = useFloatingPanels();
  // Panels that float over the text and the phone's sheet are layers: Back closes them before it leaves the editor.
  useLayer(floating && (layout.leftOpen || layout.rightOpen), () => dispatchLayout({ type: "closePanels" }));
  useLayer(onPhone && sheet !== null, () => setSheet(null));
  const [markdownWhere, setMarkdownWhere] = useState("");
  const [jumpLine, setJumpLine] = useState<number | null>(null);
  const blockWhere = useBlockWhere(session);
  const close = useCallback(() => setOverlay(null), []);
  // The popover leaves clicks on its own button to the button, so a second press is what closes it.
  const toggleInsert = (anchor: HTMLElement) => setOverlay((current) => (current?.kind === "insert" ? null : { kind: "insert", anchor }));

  // A first publish moves a new document to its own address and reloads the editor there;
  // the share step carries on from the publish that caused it.
  useEffect(() => {
    const publishedAt = takeJustPublished(initial.slug);
    if (publishedAt !== null) setOverlay({ kind: "publish", mode: "now", resumeAt: publishedAt });
  }, [initial.slug]);

  // A workflow can fill in the publish or schedule dialog and leave a link here (`?prepare=schedule`); the dialog opens, the
  // address is cleaned so a reload does not open it again, and the press stays the owner's.
  useEffect(() => {
    const url = new URL(window.location.href);
    const wanted = url.searchParams.get("prepare");
    if (wanted !== "schedule" && wanted !== "publish") return;
    setOverlay({ kind: "publish", mode: wanted === "schedule" ? "schedule" : "now" });
    url.searchParams.delete("prepare");
    window.history.replaceState(window.history.state, "", url);
  }, [initial.slug]);

  // Code blocks' "✦ explain" asks in the AI tab.
  useEffect(() => {
    if (!editor) return;
    editor.storage.bridge.explainCode = (code, language) => {
      if (onPhone) setSheet({ tab: "ai", size: "half" });
      else dispatchLayout({ type: "openRight", tab: "ai" });
      void sendChat(`Explain this ${language} code from the draft, line by line where it matters:\n\n\`\`\`${language}\n${code}\n\`\`\``, `Explain the ${language} block`);
    };
  }, [editor, dispatchLayout, sendChat, onPhone]);

  // A code project's text areas ask the assistant through the editor's storage, as they have no session of their own.
  useEffect(() => {
    if (!editor) return;
    editor.storage.bridge.codeAssist = { ask: session.ask, failed: session.aiFailed };
  }, [editor, session.ask, session.aiFailed]);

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
    (field: EditableField) => {
      if (field !== "title") {
        if (onPhone) setSheet({ tab: "details", size: "half", view: "form" });
        else dispatchLayout({ type: "openRight", tab: "document" });
        openFold(FOLD_OF_FIELD[field]);
      }
      window.setTimeout(() => document.getElementById(fieldId(field))?.focus(), 0);
    },
    [dispatchLayout, onPhone],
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
    else if (item.insert.kind === "codebase") setOverlay({ kind: "codebase" });
    else if (item.insert.kind === "trace") setOverlay({ kind: "trace" });
    else insertMarkdown(item.insert.source);
  };
  /** Writes the block the owner described: the composer shows it as a card, checked, and inserts it on Accept. */
  const describeBlock = (description: string) => {
    setOverlay(null);
    if (!editor) return;
    void session.composer.run(description, insertTargetAt(editor.state.doc, editor.state.selection.from));
  };
  const onAi = (action: AiAction) => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    void requestRewrite(session, action, from, to).catch(session.aiFailed);
  };
  const compare = (revision: RevisionDetail, label: string) => setOverlay({ kind: "compare", revision, label });
  const openPublish = (mode: "now" | "schedule") => setOverlay({ kind: "publish", mode });
  const closeTab = (closing: string) => {
    const remaining = session.closeTab(closing);
    if (closing === session.tab) router.push(remaining.length ? tabHref(remaining[remaining.length - 1]) : "/admin");
  };

  /** The AI tab is drawn once, into this element, which moves between the panel, the floating pane and the phone sheet. */
  const [aiHost] = useState(() => document.createElement("div"));
  // The workspace's keys, captured before the editor sees them. ⌘B and ⌘I stay with the text, where they are bold and italic.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      const handled = (() => {
        if (event.key === "Escape" && preview) return (setPreview(false), true);
        if (event.altKey && !mod && event.code === "BracketRight") return (void continueWriting(session).catch(session.aiFailed), true);
        if (!mod) return false;
        switch (event.code) {
          case "KeyS":
            return (void saveOrPublish(), true);
          case "KeyF":
            // The Markdown view has the browser's own search over its plain text.
            if (event.shiftKey || event.altKey || onPhone || layout.view === "markdown") return false;
            dispatchLayout({ type: "openLeft", panel: "find" });
            window.setTimeout(() => document.getElementById(FIND_FIELD)?.focus(), 0);
            return true;
          case "KeyJ":
            // Over a selection the bar takes this key; with none, the question is about the whole draft.
            if (event.shiftKey || event.altKey || onPhone || !session.aiModel || !editor?.state.selection.empty) return false;
            dispatchLayout({ type: "openRight", tab: "ai" });
            window.setTimeout(() => aiHost.querySelector("textarea")?.focus(), 0);
            return true;
          case "Backslash":
            return (dispatchLayout({ type: event.altKey ? "toggleRight" : "toggleLeft" }), true);
          case "Digit1":
          case "Digit2":
          case "Digit3":
          case "Digit4":
          case "Digit5":
            return event.altKey ? (dispatchLayout({ type: "openRight", tab: rightViews(layout, session.startOpen)[Number(event.code.slice(5)) - 1] }), true) : false;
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
  }, [session, editor, layout, saveOrPublish, dispatchLayout, fields.status, preview, onPhone, aiHost]);

  // ⌘K's author commands (lib/search/commands.ts).
  useEffect(() => {
    const onCommand = (event: Event) => {
      switch ((event as CustomEvent<EditorCommand>).detail) {
        case "save":
          return void saveOrPublish();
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
  }, [session, saveOrPublish, fields.status, setTypewriter]);

  // ⌘K's "insert into the post" (utility answers and block templates).
  useEffect(() => {
    const onInsert = (event: Event) => insertMarkdown((event as CustomEvent<string>).detail);
    window.addEventListener(EDITOR_INSERT_EVENT, onInsert);
    return () => window.removeEventListener(EDITOR_INSERT_EVENT, onInsert);
  });

  useVisualViewport();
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
  // The assistant's "look at the open page" reads the whole draft, not just the part scrolled into view.
  const latest = useRef(session);
  useEffect(() => {
    latest.current = session;
  });
  useEffect(
    () =>
      registerPageContent(() => {
        const { fields, markdown } = latest.current;
        return { text: [`Title: ${fields.title}`, `Status: ${fields.status}`, "", markdown()].join("\n") };
      }),
    [],
  );
  const viewport = useViewport();
  const resizePanel = useCallback((side: PanelSide, width: number | null, final = false) => {
    setWidths((current) => {
      const next = resized(current, side, layout.right, width, widestRight(viewport.width));
      if (final || width === null) {
        try {
          localStorage.setItem(WIDTHS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Storage blocked: the width holds for this visit only.
        }
      }
      return next;
    });
  }, [layout.right, viewport.width]);
  const leftWidth = widthFor(widths, "left", layout.right);
  const rightWidth = widthFor(widths, "right", layout.right);

  // A right panel wide enough to take the page's room sends the left panel away, and the left panel comes back when the room does.
  // Opening the left panel by hand while the right one is wide narrows the right one instead: the owner just asked for the left.
  const leftYielded = useRef(false);
  useEffect(() => {
    if (floating || onPhone || layout.zen) return;
    const fits = canvasRoom(viewport.width, layout.leftOpen ? leftWidth : 0, layout.rightOpen ? rightWidth : 0) >= MIN_CANVAS_PX;
    if (layout.leftOpen && !fits) {
      if (leftYielded.current) {
        leftYielded.current = false;
        resizePanel("right", rightThatFitsBesideLeft(viewport.width, leftWidth), true);
      } else if (layout.rightOpen) {
        leftYielded.current = true;
        dispatchLayout({ type: "toggleLeft" });
      }
    } else if (!layout.leftOpen && leftYielded.current && canvasRoom(viewport.width, leftWidth, layout.rightOpen ? rightWidth : 0) >= MIN_CANVAS_PX) {
      leftYielded.current = false;
      dispatchLayout({ type: "toggleLeft" });
    }
  }, [floating, onPhone, layout.zen, viewport.width, layout.leftOpen, layout.rightOpen, leftWidth, rightWidth, dispatchLayout, resizePanel]);

  const wide = rightWidth >= RIGHT_EXPANDED;
  const toggleWide = () => resizePanel("right", wide ? null : RIGHT_EXPANDED, true);

  // The AI chat can float over the page instead of sitting in the side panel; where it was left is remembered.
  const [aiPopped, setAiPopped] = useState(false);
  useEffect(() => {
    try {
      setAiPopped(localStorage.getItem(AI_POPPED_KEY) === "yes");
    } catch {
      // Storage blocked: the chat starts in the panel.
    }
  }, []);
  const popAi = (on: boolean) => {
    setAiPopped(on);
    try {
      if (on) localStorage.setItem(AI_POPPED_KEY, "yes");
      else localStorage.removeItem(AI_POPPED_KEY);
    } catch {
      // Storage blocked: it holds for this visit only.
    }
  };
  // The phone has its own bars and no panels to put away, so Zen is for the wider screens.
  const zen = layout.zen !== null && !onPhone;
  const aiFloats = aiPopped && !onPhone && !zen;
  // The AI tab is drawn once, on first use, and kept: whichever place is on screen shows this element (see AiSlot).
  const aiOnScreen = aiFloats || layout.right === "ai" || layout.left === "ai" || sheet?.tab === "ai";
  const [aiOpened, setAiOpened] = useState(false);
  if (aiOnScreen && !aiOpened) setAiOpened(true);
  const leaveZen = useCallback(() => dispatchLayout({ type: "toggleZen" }), [dispatchLayout]);
  const where = layout.view === "markdown" ? markdownWhere : blockWhere;
  const visual = layout.view === "visual";

  return (
    <div className={`ed-ws${zen ? " zen" : ""}${typewriter ? " typewriter" : ""}`}>
      <HeaderPlace tab={KIND_TAB[fields.kind] ?? COLLECTIONS.everything.label} here={fields.title || "Untitled"} />
      <PhoneBar session={session} onPublish={() => openPublish("now")} />
      {zen ? (
        <ZenBar session={session} onLeave={leaveZen} />
      ) : (
        <>
          <DocRow
            session={session}
            onNew={(anchor) => setOverlay({ kind: "new", anchor })}
            onClose={closeTab}
            onPublish={() => openPublish("now")}
            onSchedule={() => openPublish("schedule")}
            onPreview={() => setPreview((on) => !on)}
          />
          <FormatStrip
            session={session}
            onInsertMarkdown={insertMarkdown}
            onInsertMenu={toggleInsert}
            onImage={(mode) => setOverlay({ kind: "media", mode })}
            onLink={(anchor) => setOverlay({ kind: "link", anchor })}
            onAi={onAi}
          />
        </>
      )}
      <div className={`vs${resizing ? " resizing" : ""}`} style={{ "--lw": layout.leftOpen ? `${leftWidth}px` : "0px", "--rw": layout.rightOpen ? `${rightWidth}px` : "0px", "--rail": layout.rightOpen ? "0px" : "36px" } as CSSProperties}>
        <ViewDragProvider session={session}>
        <ActivityBar session={session} historyCount={revisions?.length ?? 0} />
        <LeftPanel session={session} width={leftWidth} onResize={resizePanel} onResizing={setResizing} history={history} cuttings={cuttings} purposes={purposes} onCompare={compare} onCheckAction={onCheckAction} aiHost={aiHost} />
        <section className="pane c">
          <SessionGuard session={session} />
          <SavedElsewhere session={session} onCompare={compare} />
          {preview ? (
            <PreviewPane session={session} onClose={() => setPreview(false)} />
          ) : visual ? (
            <Canvas session={session} />
          ) : (
            <MarkdownView session={session} jumpLine={jumpLine} onJumped={() => setJumpLine(null)} onWhere={setMarkdownWhere} />
          )}
        </section>
        {floating && (layout.leftOpen || layout.rightOpen) && <div className="ed-pscrim" aria-hidden="true" onPointerDown={() => dispatchLayout({ type: "closePanels" })} />}
        <RightPanel session={session} width={rightWidth} onResize={resizePanel} onResizing={setResizing} onCheckAction={onCheckAction} purposes={purposes} aiHost={aiHost} wide={wide} onToggleWide={toggleWide} aiPopped={aiFloats} onPopOut={onPhone ? undefined : () => popAi(true)} onBringBack={() => popAi(false)} />
        <PanelRail session={session} />
        </ViewDragProvider>
      </div>
      {aiOpened && createPortal(<AiTab session={session} phone={onPhone} />, aiHost)}
      {aiFloats && <PoppedAi host={aiHost} onBringBack={() => popAi(false)} />}
      {onPhone && sheet && <PhoneSheet session={session} sheet={sheet} onChange={setSheet} onCheckAction={onCheckAction} history={history} cuttings={cuttings} purposes={purposes} onCompare={compare} aiHost={aiHost} />}
      {onPhone && <PhoneRewriteBar session={session} />}
      {onPhone && <PhoneSheetBar session={session} sheet={sheet} onToggle={(tab: SheetTab) => setSheet((current) => (current?.tab === tab ? null : { tab, size: "half" }))} />}
      {!zen && <StatusBar session={session} where={where} revisions={revisions?.length ?? 0} onShortcuts={() => setOverlay({ kind: "shortcuts" })} />}
      {visual && !preview && (
        <PhoneToolbar
          session={session}
          onInsertMarkdown={insertMarkdown}
          onInsertMenu={toggleInsert}
          onContinue={() => void continueWriting(session).catch(session.aiFailed)}
        />
      )}

      {visual && !preview && <SlashMenu session={session} onImage={(mode) => setOverlay({ kind: "media", mode })} onCodebase={() => setOverlay({ kind: "codebase" })} onTrace={() => setOverlay({ kind: "trace" })} />}
      {visual && !preview && <WikilinkMenu session={session} />}
      {overlay?.kind === "link" && <LinkPopover session={session} anchor={overlay.anchor} onClose={close} />}
      {overlay?.kind === "insert" && <InsertMenu anchor={overlay.anchor} onInsert={insertItem} onDescribe={describeBlock} onClose={close} />}
      {overlay?.kind === "new" && <NewDocumentMenu session={session} anchor={overlay.anchor} onClose={close} onFromNotes={() => setOverlay({ kind: "fromNotes" })} />}
      {overlay?.kind === "fromNotes" && <FromNotesDialog session={session} onClose={close} />}
      {overlay?.kind === "publish" && <PublishDialog session={session} initialMode={overlay.mode} resumeAt={overlay.resumeAt} onClose={close} onFix={onCheckAction} />}
      {overlay?.kind === "compare" && <CompareDialog session={session} revision={overlay.revision} label={overlay.label} onClose={close} />}
      {overlay?.kind === "shortcuts" && <ShortcutSheet onClose={close} />}
      {overlay?.kind === "media" && <MediaDialog session={session} initialMode={overlay.mode} onClose={close} />}
      {overlay?.kind === "codebase" && <CodebaseTemplateDialog session={session} onClose={close} />}
      {overlay?.kind === "trace" && <TraceDialog session={session} onClose={close} />}
      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
