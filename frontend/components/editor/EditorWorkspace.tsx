"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { EditorSkeleton } from "./EditorSkeleton";
import { useLayer } from "../../hooks/useLayer";
import { registerPageContent } from "../../lib/agent/pageContent";
import { useEditorState } from "@tiptap/react";
import { HeaderPlace } from "../header/HeaderPlace";
import type { EditDoc, RevisionDetail } from "../../lib/admin/types";
import { describeBlock } from "../../lib/editor/blocks";
import { panelAt, type EditorSurface, type PanelId } from "../../lib/actions/editor";
import { runAction } from "../../lib/actions/registry";
import { registerSurface } from "../../lib/actions/surfaces";
import type { Check, EditableField } from "../../lib/editor/checks";
import { FIND_FIELD } from "./FindPanel";
import { showField } from "./showSetting";
import { loadRenderer } from "../../lib/editor/renderWasm";
import { tabHref } from "../../lib/editor/openTabs";
import { COLLECTIONS } from "../../lib/library";
import { canvasRoom, DEFAULT_WIDTHS, isExpanded, MIN_CANVAS_PX, parseWidths, resized, RIGHT_EXPANDED, rightThatFitsBesideLeft, widestRight, WIDTHS_STORAGE_KEY, type PanelSide, type PanelWidths } from "../../lib/editor/panelWidths";
import { insertTargetAt } from "../../lib/editor/composeTargets";
import { continueWriting, fixSentence, requestRewrite, runCheckAction } from "./aiTasks";
import { openPhotoDrawing, runCodeTool } from "./runTool";
import { Canvas } from "./Canvas";
import { LinkPopover, SlashMenu, WikilinkMenu } from "./CanvasMenus";
import { FormulaBox } from "./FormulaBox";
import { PasteAsMenu } from "./PasteAsMenu";
import { CodebaseTemplateDialog } from "./codebase/TemplateDialog";
import { TraceDialog } from "./TraceDialog";
import { SavedElsewhere } from "./SavedElsewhere";
import { SessionGuard } from "./SessionGuard";
import { useSaveOrPublish } from "./useSaveOrPublish";
import { CompareDialog, FromNotesDialog, InsertMenu, MediaDialog, NewDocumentMenu, ShortcutSheet, Toasts } from "./Dialogs";
import { BlockSheet } from "./BlockSheet";
import { PhoneSheet, PhoneSheetBar, sheetFor, type SheetState, type SheetTab } from "./PhoneSheet";
import { PreviewPane } from "./PreviewPane";
import { PhoneRewriteBar } from "./RewriteCards";
import { PublishDialog, takeJustPublished } from "./PublishDialog";
import { blockRunOf, blocksLabel, countOf } from "../../lib/editor/blockRange";
import { selectedBlock } from "./extensions/blockFocus";
import { FormatStrip, PhoneToolbar, type AiAction } from "./FormatStrip";
import { useRevisions } from "./HistoryPanel";
import { LeftPanel } from "./LeftPanels";
import { ViewDragProvider } from "./ViewDrag";
import { MarkdownView } from "./MarkdownView";
import { PresenceLayer } from "./agent/PresenceLayer";
import { AiTab } from "./AiTab";
import { PoppedAi } from "./PoppedAi";
import { RightPanel } from "./RightPanel";
import { useCuttings } from "./useCuttings";
import { useFloatingPanels, usePhoneEditor } from "./usePhoneEditor";
import { usePurposeCheck } from "./usePurposeCheck";
import { useKeptRewrites } from "./useKeptRewrites";
import { AnswerCard } from "./AnswerCard";
import { useShowPlace } from "./useShowPlace";
import { useStagedEdits } from "./useStagedEdits";
import { useEditorSession, type EditorSession } from "./useEditorSession";
import { ActivityBar, DocRow, PhoneBar, StatusBar } from "./WorkspaceChrome";
import { ZenBar } from "./ZenBar";
import { useVisualViewport } from "../../lib/useVisualViewport";
import { useRoomWidth } from "../../hooks/useRoomWidth";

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
        const run = blockRunOf(editor.state.selection);
        if (run && countOf(run) > 1) return `${blocksLabel(countOf(run))} selected`;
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
  const [overlay, setOverlay] = useState<Overlay>(null);
  const compare = useCallback((revision: RevisionDetail, label: string) => setOverlay({ kind: "compare", revision, label }), []);
  const saveOrPublish = useSaveOrPublish(session, compare);
  useShowPlace(session);
  const router = useRouter();
  const history = useRevisions(session);
  const cuttings = useCuttings(session);
  const purposes = usePurposeCheck(session);
  const revisions = history.revisions;
  const [preview, setPreview] = useState(false);
  const [typewriter, setTypewriter] = useTypewriterPreference(editor);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [blockSheet, setBlockSheet] = useState(false);
  const onPhone = usePhoneEditor();
  // A phone has sheets in place of both panels, so nothing floats there.
  const floating = useFloatingPanels() && !onPhone;
  // Panels that float over the text and the phone's sheet are layers: Back closes them before it leaves the editor.
  useLayer(floating && (layout.leftOpen || layout.rightOpen), () => runAction("editor.closePanels"));
  useLayer(onPhone && sheet !== null, () => setSheet(null));
  // A tool's answer opens the AI tab beside the text; on a phone that is the sheet.
  const newestResult = session.aiResults[0]?.run ?? 0;
  const [seenResult, setSeenResult] = useState(newestResult);
  if (newestResult !== seenResult) {
    setSeenResult(newestResult);
    if (onPhone && newestResult > seenResult) setSheet((open) => (open?.tab === "ai" ? open : { tab: "ai", size: "half" }));
  }
  // On a phone "Start a post" opens its sheet when it is begun (a flow read back from storage waits for its button), and lets go
  // of the page when it ends or a section is there to decide on.
  const { flow: startFlow, loaded: startLoaded } = session.startPost;
  const start = { loaded: startLoaded, active: startFlow.active, waits: startFlow.proposal !== null };
  const [seenStart, setSeenStart] = useState(start);
  if (start.loaded !== seenStart.loaded || start.active !== seenStart.active || start.waits !== seenStart.waits) {
    setSeenStart(start);
    if (onPhone && start.active && !seenStart.active && seenStart.loaded) setSheet(sheetFor("start"));
    else if (sheet?.tab === "start" && (!start.active || (start.waits && !seenStart.waits))) setSheet(null);
  }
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

  // "Preview" in the library's row menu: a draft has no public address to open.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("preview")) return;
    setPreview(true);
    url.searchParams.delete("preview");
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

  useEffect(() => {
    if (editor) editor.storage.bridge.uncoverPage = () => setSheet(null);
  }, [editor]);

  useEffect(() => {
    if (editor) editor.storage.bridge.codeTool = (tool, pos, line) => runCodeTool(session, tool, pos, line);
  }, [editor, session]);

  // Code projects and drawings ask the assistant through the editor's storage, as they have no session of their own.
  useEffect(() => {
    if (!editor) return;
    editor.storage.bridge.assist = { unavailable: session.aiModel ? null : (session.aiReason ?? "No model is set up"), seesPictures: session.aiSeesPictures, hidesSection: session.aiHidesSection, showSection: session.showSection, ask: session.ask, failed: session.aiFailed };
  }, [editor, session.aiModel, session.aiReason, session.aiSeesPictures, session.aiHidesSection, session.showSection, session.ask, session.aiFailed]);
  const focusField = useCallback(
    (field: EditableField) => {
      // The title is typed on the page itself.
      if (field !== "title") {
        if (onPhone) setSheet({ tab: "details", size: "half" });
        else dispatchLayout({ type: "openRight", tab: "document" });
      }
      showField(field);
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
  const publishNow = () => void runAction("editor.publish", { mode: "now" });
  const [findSeed, setFindSeed] = useState<string | null>(null);
  const findSeeded = useCallback(() => setFindSeed(null), []);

  // What the actions act on: every button, shortcut, ⌘K command and assistant call goes through these.
  const showPanel = (panel: PanelId) => {
    if (onPhone && panel === "block") return setBlockSheet(true);
    if (onPhone && (panel === "start" || panel === "ai" || panel === "checks")) setSheet(sheetFor(panel));
    else if (onPhone && (panel === "document" || panel === "outline" || panel === "history")) setSheet({ tab: "details", size: "half", view: panel === "document" ? undefined : panel });
    else if (panel === "files" || panel === "outline" || panel === "find" || panel === "history") dispatchLayout({ type: "openLeft", panel });
    else dispatchLayout({ type: "openRight", tab: panel });
  };
  const surface: EditorSurface | null = editor && {
    editor,
    layout,
    dispatchLayout,
    showPanel,
    startOpen: session.startOpen,
    preview,
    setPreview,
    typewriter,
    setTypewriter,
    grammarOn: session.grammarOn,
    toggleGrammar: session.toggleGrammar,
    status: fields.status,
    fields,
    setField: session.setField,
    parse: (source) => session.renderer.parse(source).content ?? [],
    save: () => void saveOrPublish(),
    unpublish: () => void session.unpublish(),
    openPublish: (mode) => setOverlay({ kind: "publish", mode }),
    toggleShortcuts: () => setOverlay((current) => (current?.kind === "shortcuts" ? null : { kind: "shortcuts" })),
    openLink: (anchor) => setOverlay({ kind: "link", anchor }),
    openInsertMenu: toggleInsert,
    openMedia: (mode) => setOverlay({ kind: "media", mode }),
    openCodebase: () => setOverlay({ kind: "codebase" }),
    openTrace: () => setOverlay({ kind: "trace" }),
    openPhotoDrawing: () => openPhotoDrawing(session),
    closeOverlay: close,
    find: setFindSeed,
    openTabs: session.openTabs,
    tab: session.tab,
    closeTab: (closing) => {
      const remaining = session.closeTab(closing);
      if (closing === session.tab) router.push(remaining.length ? tabHref(remaining[remaining.length - 1]) : "/admin");
    },
    // A changed preference stays on screen until it is undone or dismissed (board "Put it back").
    announce: (text, undo) => session.notify({ icon: "✦", tone: "var(--vio)", text, sticky: true, action: { label: "Undo", run: undo } }),
    removed: (name, undo) => session.notify({ icon: "✓", tone: "var(--dim)", text: `${name} deleted`, action: { label: "Undo", run: undo } }),
  };
  const surfaceNow = useRef(surface);
  useLayoutEffect(() => {
    surfaceNow.current = surface;
  });
  const ready = surface !== null;
  useEffect(() => (ready ? registerSurface("editor", () => surfaceNow.current as EditorSurface) : undefined), [ready]);

  /** The AI tab is drawn once, into this element, which moves between the panel, the floating pane and the phone sheet. */
  const [aiHost] = useState(() => document.createElement("div"));
  // The workspace's keys, captured before the editor sees them. ⌘B and ⌘I stay with the text, where they are bold and italic.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      const handled = (() => {
        if (event.key === "Escape" && preview) return (runAction("editor.setPreview", { on: false }), true);
        if (event.altKey && !mod && event.code === "BracketRight") return (void continueWriting(session).catch(session.aiFailed), true);
        if (!mod) return false;
        switch (event.code) {
          case "KeyS":
            // ⌘⇧S strikes the selected words through.
            if (event.shiftKey) return false;
            return (runAction("editor.save"), true);
          case "KeyF":
            // The Markdown view has the browser's own search over its plain text.
            if (event.shiftKey || event.altKey || onPhone || layout.view === "markdown") return false;
            runAction("editor.openPanel", { panel: "find" });
            window.setTimeout(() => document.getElementById(FIND_FIELD)?.focus(), 0);
            return true;
          case "KeyJ":
            // Over a selection the bar takes this key; with none, the question is about the whole draft.
            if (event.shiftKey || event.altKey || onPhone || !session.aiModel || !editor?.state.selection.empty) return false;
            runAction("editor.openPanel", { panel: "ai" });
            window.setTimeout(() => aiHost.querySelector("textarea")?.focus(), 0);
            return true;
          case "Backslash":
            return (runAction("editor.togglePanel", { side: event.altKey ? "right" : "left" }), true);
          case "Digit1":
          case "Digit2":
          case "Digit3":
          case "Digit4":
          case "Digit5": {
            if (!event.altKey) return false;
            const panel = panelAt(layout, session.startOpen, Number(event.code.slice(5)));
            if (panel) runAction("editor.openPanel", { panel });
            return true;
          }
          case "Period":
            return (runAction("editor.toggleZen"), true);
          case "KeyM":
            return event.shiftKey ? (runAction("editor.toggleView"), true) : false;
          case "KeyP":
            return event.shiftKey ? (publishNow(), true) : (runAction("editor.setPreview"), true);
          case "Slash":
            return (runAction("editor.toggleShortcuts"), true);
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
  }, [session, editor, layout, preview, onPhone, aiHost]);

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
        const { fields, markdown, holdsForeignWords } = latest.current;
        return { text: [`Title: ${fields.title}`, `Status: ${fields.status}`, "", markdown()].join("\n"), outside: holdsForeignWords() };
      }),
    [],
  );
  // The room beside a docked assistant, not the window: the panels make way for the page in what is left.
  const room = useRoomWidth();
  const resizePanel = useCallback((side: PanelSide, width: number | null, final = false) => {
    setWidths((current) => {
      const next = resized(current, side, width, widestRight(room));
      if (final || width === null) {
        try {
          localStorage.setItem(WIDTHS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Storage blocked: the width holds for this visit only.
        }
      }
      return next;
    });
  }, [room]);
  const { left: leftWidth, right: rightWidth } = widths;

  // A right panel wide enough to take the page's room sends the left panel away, and the left panel comes back when the room does.
  // Opening the left panel by hand while the right one is wide narrows the right one instead: the owner just asked for the left.
  const leftYielded = useRef(false);
  useEffect(() => {
    if (floating || onPhone || layout.zen) return;
    const fits = canvasRoom(room, layout.leftOpen ? leftWidth : 0, layout.rightOpen ? rightWidth : 0) >= MIN_CANVAS_PX;
    if (layout.leftOpen && !fits) {
      if (leftYielded.current) {
        leftYielded.current = false;
        resizePanel("right", rightThatFitsBesideLeft(room, leftWidth), true);
      } else if (layout.rightOpen) {
        leftYielded.current = true;
        dispatchLayout({ type: "toggleLeft" });
      }
    } else if (!layout.leftOpen && leftYielded.current && canvasRoom(room, leftWidth, layout.rightOpen ? rightWidth : 0) >= MIN_CANVAS_PX) {
      leftYielded.current = false;
      dispatchLayout({ type: "toggleLeft" });
    }
  }, [floating, onPhone, layout.zen, room, layout.leftOpen, layout.rightOpen, leftWidth, rightWidth, dispatchLayout, resizePanel]);

  const wide = isExpanded(rightWidth, widestRight(room));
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
  const leaveZen = useCallback(() => void runAction("editor.toggleZen"), []);
  const where = layout.view === "markdown" ? markdownWhere : blockWhere;
  const visual = layout.view === "visual";

  return (
    <div className={`ed-ws${zen ? " zen" : ""}${typewriter ? " typewriter" : ""}`}>
      <HeaderPlace tab={KIND_TAB[fields.kind] ?? COLLECTIONS.everything.label} here={fields.title || "Untitled"} />
      <PhoneBar session={session} onPublish={publishNow} />
      {zen ? (
        <ZenBar session={session} onLeave={leaveZen} />
      ) : (
        <>
          <DocRow
            session={session}
            onNew={(anchor) => setOverlay({ kind: "new", anchor })}
            onClose={(tab) => void runAction("editor.closeTab", { tab })}
            onPublish={publishNow}
            onSchedule={() => void runAction("editor.publish", { mode: "schedule" })}
            onPreview={() => void runAction("editor.setPreview")}
          />
          <FormatStrip session={session} onAi={onAi} />
        </>
      )}
      <div className={`vs${resizing ? " resizing" : ""}`} style={{ "--lw": layout.leftOpen ? `${leftWidth}px` : "0px", "--rw": layout.rightOpen ? `${rightWidth}px` : "0px" } as CSSProperties}>
        <ViewDragProvider session={session}>
        <ActivityBar session={session} historyCount={revisions?.length ?? 0} />
        <LeftPanel session={session} width={leftWidth} onResize={resizePanel} onResizing={setResizing} history={history} cuttings={cuttings} purposes={purposes} onCompare={compare} onCheckAction={onCheckAction} aiHost={aiHost} findSeed={findSeed} onFindSeeded={findSeeded} />
        <section className="pane c">
          <SessionGuard session={session} />
          <SavedElsewhere session={session} onCompare={compare} />
          <AnswerCard session={session} />
          {/* After the notices, so the banner never covers their buttons. */}
          <PresenceLayer session={session} phone={onPhone} />
          {preview ? (
            <PreviewPane session={session} onClose={() => void runAction("editor.setPreview", { on: false })} />
          ) : visual ? (
            <Canvas session={session} />
          ) : (
            <MarkdownView session={session} jumpLine={jumpLine} onJumped={() => setJumpLine(null)} onWhere={setMarkdownWhere} />
          )}
        </section>
        {floating && (layout.leftOpen || layout.rightOpen) && <div className="ed-pscrim" aria-hidden="true" onPointerDown={() => void runAction("editor.closePanels")} />}
        <RightPanel session={session} width={rightWidth} onResize={resizePanel} onResizing={setResizing} onCheckAction={onCheckAction} purposes={purposes} aiHost={aiHost} wide={wide} onToggleWide={toggleWide} aiPopped={aiFloats} onPopOut={onPhone ? undefined : () => popAi(true)} onBringBack={() => popAi(false)} />
        </ViewDragProvider>
      </div>
      {aiOpened && createPortal(<AiTab session={session} phone={onPhone} />, aiHost)}
      {aiFloats && <PoppedAi host={aiHost} onBringBack={() => popAi(false)} />}
      {onPhone && sheet && <PhoneSheet session={session} sheet={sheet} onChange={setSheet} onCheckAction={onCheckAction} history={history} cuttings={cuttings} purposes={purposes} onCompare={compare} aiHost={aiHost} />}
      {onPhone && <BlockSheet session={session} open={blockSheet} onClose={() => setBlockSheet(false)} />}
      {onPhone && <PhoneRewriteBar session={session} />}
      {onPhone && <PhoneSheetBar session={session} sheet={sheet} onToggle={(tab: SheetTab) => setSheet((current) => (current?.tab === tab ? null : sheetFor(tab)))} />}
      {!zen && <StatusBar session={session} where={where} revisions={revisions?.length ?? 0} />}
      {visual && !preview && (
        <PhoneToolbar
          session={session}
          onContinue={() => void continueWriting(session).catch(session.aiFailed)}
        />
      )}

      {visual && !preview && <SlashMenu session={session} />}
      {visual && !preview && <WikilinkMenu session={session} />}
      {visual && !preview && session.editor && <PasteAsMenu session={session} editor={session.editor} />}
      {visual && !preview && session.editor && <FormulaBox editor={session.editor} />}
      {overlay?.kind === "link" && <LinkPopover session={session} anchor={overlay.anchor} onClose={close} />}
      {overlay?.kind === "insert" && <InsertMenu anchor={overlay.anchor} onInsert={(item) => void runAction("editor.insertItem", { item: item.id })} onDescribe={describeBlock} onClose={close} />}
      {overlay?.kind === "new" && <NewDocumentMenu session={session} anchor={overlay.anchor} onClose={close} onFromNotes={() => setOverlay({ kind: "fromNotes" })} />}
      {overlay?.kind === "fromNotes" && <FromNotesDialog session={session} onClose={close} />}
      {overlay?.kind === "publish" && <PublishDialog session={session} initialMode={overlay.mode} resumeAt={overlay.resumeAt} onClose={close} onFix={onCheckAction} />}
      {overlay?.kind === "compare" && <CompareDialog session={session} revision={overlay.revision} label={overlay.label} onClose={close} />}
      {overlay?.kind === "shortcuts" && <ShortcutSheet onClose={close} />}
      {overlay?.kind === "media" && <MediaDialog session={session} initialMode={overlay.mode} onClose={close} />}
      {overlay?.kind === "codebase" && <CodebaseTemplateDialog session={session} onClose={close} />}
      {overlay?.kind === "trace" && <TraceDialog onClose={close} />}
      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
