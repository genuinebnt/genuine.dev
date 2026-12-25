"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createDocument } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { useEditor, useEditorState } from "@tiptap/react";
import {
  adminAiCompose,
  adminChangeLifecycle,
  adminCheckLinks,
  adminDocVersion,
  adminDuplicate,
  adminList,
  adminOpenDoc,
  adminListSeries,
  adminGet,
  adminGetAiFeatures,
  adminPutAiFeatures,
  adminSave,
  ApiRequestError,
  editedElsewhere,
  failureReason,
  uploadImage,
} from "../../lib/admin/client";
import type { LinkState, WorkingCopy, WorkingCopyFields } from "../../lib/admin/client";
import type { ClaimVerdict } from "../../lib/editor/claimVerdicts";
import type { Comparison } from "../../lib/editor/contradictions";
import { catchUpWithCursor } from "../../lib/editor/cursor";
import type { AdminItem, EditDoc, RevisionSource } from "../../lib/admin/types";
import type { Around, ItemAsked } from "./extensions/bridge";
import { refreshAiGate, useAiGate } from "../../lib/ai/useAiGate";
import { pageAt } from "../../lib/editor/clipboard";
import { SITE_URL } from "../../lib/site";
import { postBrief } from "../../lib/editor/postBrief";
import { withResult, type AiResult, type AiResultRequest } from "./aiResults";
import { useItemTalks } from "./talk/useItemTalks";
import { openTalk } from "./extensions/itemTalks";
import { useVisual } from "./useVisual";
import { useSplit } from "./useSplit";
import { useFieldUndo } from "./useFieldUndo";
import { useStartPost } from "./startPost/useStartPost";
import { useVisualPass } from "./useVisualPass";
import { codeFindings, useCodeBlocks } from "./useCodeBlocks";
import { useSavedElsewhere } from "./useSavedElsewhere";
import { differsFrom, fieldsInCopy, localCopy } from "../../lib/editor/localCopy";
import { useLeaveGuard } from "./useLeaveGuard";
import { useSessionGuard } from "../admin/session/useSessionGuard";
import { useAssistantThread } from "../admin/assistant/AssistantProvider";
import { currentAttached, useAttached } from "../../lib/agent/attached";
import { contextOpen, pageContext, provideContext, refreshContext, restoreContext } from "../../lib/agent/context";
import { DRAFT_CHIP, editorContext, type EditorPlace } from "../../lib/agent/editorContext";
import { aiErrorMessage } from "../../lib/editor/aiErrorMessage";
import { purposesOf, storedPurposes, withPurposes, withStoredPurposes, type PurposeLine } from "../../lib/editor/purposes";
import { documentStats, outboundLinks, runChecks, type Check } from "../../lib/editor/checks";
import { termSources } from "../../lib/editor/assumedTerms";
import type { PartText } from "../../lib/editor/seriesContinuity";
import { seriesContext } from "../../lib/editor/seriesLines";
import { forgetGlossary, glossaryEntries } from "../../lib/editor/glossaryTerms";
import { buildDocMetadata, fieldsFromDoc, seriesFromFields, toList, type EditorFields } from "../../lib/editor/formState";
import { DEFAULT_LAYOUT, LAYOUT_STORAGE_KEY, NARROW_LAYOUT_QUERY, NARROW_ROOM_PX, layoutReducer, openingLayout, parseLayout, type LayoutAction } from "../../lib/editor/layout";
import { moveFlow } from "../../lib/editor/startPost/flow";
import { NEW_DOCUMENT_TAB, readOpenTabs, renameTab, withTab, writeOpenTabs } from "../../lib/editor/openTabs";
import { holdsImportedWords } from "../../lib/imported";
import { titleFromSlug } from "../../lib/editor/publishing";
import { loadedRenderer, type Rendered } from "../../lib/editor/renderWasm";
import { INITIAL_SAVE_STATE, hasUnsavedChanges, isRetryableStatus, retryDelay, saveReducer, type SaveEvent, type SaveState } from "../../lib/editor/saveState";
import { lifecycleRequest, type DocStatus } from "../../lib/lifecycle";
import { publicDocPath } from "../../lib/cmsPages";
import { fetchMediaSettings } from "../../lib/mediaSettings";
import { autosaveMs, fetchWritingDefaults, spellcheckAttributes } from "../../lib/writingDefaults";
import { clearEditorAutosave, readEditorAutosave, writeEditorAutosave, type EditorAutosavePayload } from "../../lib/siteExtras";
import { fetchTopics, type Topic } from "../../lib/topic";
import type { SeriesRecord } from "../../lib/series";
import { isConnectionDown, isNetworkError, markConnectionDown, subscribeConnection } from "../../lib/connection";
import type { StyleKind } from "../../lib/editor/styleChecks";
import { reportTyping } from "../../lib/agent/typing";
import { draftForNewPost, type JournalEntry } from "../../lib/agent/journal";
import { editorExtensions } from "./extensions";
import { useWorkingCopy } from "./useWorkingCopy";
import { useServerWatch } from "./useServerWatch";
import { useResolveElsewhere, type ElsewhereTake } from "./useResolveElsewhere";
import type { Parts } from "../../lib/editor/elsewhereResolve";
import { showsOnPage } from "./extensions/aiSuggestion";
import { REFILL, refill, replaceBody } from "./refill";
import { useSaveQueue } from "./useSaveQueue";
import { activeVoiceSample } from "../../lib/editor/voice";
import { driftInDoc } from "../../lib/editor/voiceDrift";
import type { TypedTrigger } from "./extensions/suggestions";
import { runAction } from "../../lib/actions/registry";
import { followsDraft } from "../../lib/agent/presence/bus";
import { roomWidth } from "../../lib/room";
import { useRoomWidth } from "../../hooks/useRoomWidth";
import { useSiteChanges } from "../../hooks/useSiteChanges";
import { DAY_MS } from "../../lib/dates";
import { failureWords } from "../../lib/failureWords";
import { plural } from "../../lib/plural";
import type { MenuIconName } from "../ui/menuIcons";

/** A notice in the corner: what happened, and the one thing you might do about it. */
export type Toast = {
  id: string;
  icon: MenuIconName;
  tone: string;
  text: string;
  detail?: string;
  action?: { label: string; run: () => void };
  /** Stays until dismissed: an offer that must not be missed. */
  sticky?: boolean;
};

/** The code a code tool works on: the selection (or the whole block), its language, where the block sits and where its answer goes. */
export type CodeContext = { source: string; language: string | null; block: { from: number; to: number }; after: number };

/** Until the owner's Writing defaults arrive, or when they cannot be read. */
const AUTOSAVE_DELAY_MS = 2500;
const LOCAL_AUTOSAVE_MS = 8000;
const RENDER_DELAY_MS = 300;
const RECOVERY_WINDOW_MS = 7 * DAY_MS;

/**
 * Everything the editor workspace knows about the open document: its fields, its body (in the
 * TipTap editor, or as Markdown while the Markdown view is open), where it stands against the
 * server, and the derived views of it (checks, stats, rendered HTML).
 *
 * The body has one owner at a time. In the visual view the editor holds it and Markdown is
 * written from the document on demand (`markdown()`); in the Markdown view the text is the
 * body, and the editor behind it is refilled when a panel is about to use the page and when the
 * view switches back.
 */
export function useEditorSession(initial: EditDoc) {
  const router = useRouter();
  const renderer = loadedRenderer();
  const [fields, setFields] = useState<EditorFields>(() => fieldsFromDoc(initial));
  const fieldsRef = useRef(fields);
  const [save, setSave] = useState<SaveState>(INITIAL_SAVE_STATE);
  const saveRef = useRef<SaveState>(save);
  /** The ref moves with the event, so a save waiting for the one before it reads where that one ended, not the last render. */
  const dispatchSave = useCallback((event: SaveEvent) => {
    saveRef.current = saveReducer(saveRef.current, event);
    setSave(saveRef.current);
  }, []);
  const [layout, dispatchLayoutState] = useReducer(layoutReducer, DEFAULT_LAYOUT);
  const [docs, setDocs] = useState<AdminItem[]>([]);
  /** Whether `docs` is the server's answer yet, so an empty list is not taken for an empty site. */
  const [docsRead, setDocsRead] = useState<"waiting" | "read" | "unread">("waiting");
  const [partTexts, setPartTexts] = useState<PartText[]>([]);
  const [glossary, setGlossary] = useState<{ term: string; definition: string }[]>([]);
  const [series, setSeries] = useState<SeriesRecord[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const aiGate = useAiGate("rewrite");
  const aiModel = aiGate.ready ? aiGate.model : null;
  const [historyVersion, setHistoryVersion] = useState(0);
  const [grammarOn, setGrammarOn] = useState(true);
  const [grammarIssues, setGrammarIssues] = useState<number | null>(null);
  const [styleCounts, setStyleCounts] = useState<Partial<Record<StyleKind, number>> | null>(null);
  const [slash, setSlash] = useState<TypedTrigger | null>(null);
  const [wikilink, setWikilink] = useState<TypedTrigger | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [markdownText, setMarkdownText] = useState<string | null>(null);
  const markdownRef = useRef<string | null>(null);
  /** The Markdown view's text as the editor behind it last read it. */
  const markdownRead = useRef<string | null>(null);
  const [rendered, setRendered] = useState<Rendered | null>(null);
  const [linkStates, setLinkStates] = useState<Record<string, LinkState>>({});
  const [claimVerdicts, setClaimVerdicts] = useState<Record<string, ClaimVerdict>>({});
  const [comparisons, setComparisons] = useState<Comparison[]>([]);
  const [comparedClaims, setComparedClaims] = useState<ReadonlySet<string>>(new Set());
  const assistant = useAssistantThread();
  const [aiResults, setAiResults] = useState<AiResult[]>([]);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const tab = initial.slug || NEW_DOCUMENT_TAB;
  const [openTabs, setOpenTabs] = useState<string[]>([tab]);
  const autosaveKey = tab;

  // ── toasts ──
  const notify = useCallback((toast: Omit<Toast, "id">) => {
    const id = crypto.randomUUID();
    setToasts((all) => [...all, { ...toast, id }]);
  }, []);
  const dismissToast = useCallback((id: string) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  // ── the editor ──
  const renderTimer = useRef<number | null>(null);
  /** Renders the body a moment after the last change; `body` is read when the timer fires. */
  const scheduleRender = useCallback(
    (body: () => string) => {
      if (renderTimer.current) window.clearTimeout(renderTimer.current);
      renderTimer.current = window.setTimeout(() => setRendered(renderer.render(body())), RENDER_DELAY_MS);
    },
    [renderer],
  );

  // Built once per document: what changes later (grammar on or off, an open menu's keys) is
  // read from the extensions' storage, which the workspace sets.
  const [extensions] = useState(() =>
    editorExtensions({
      grammar: { onIssues: setGrammarIssues, onStyle: setStyleCounts },
      slash: { onChange: setSlash },
      wikilink: { onChange: setWikilink },
      images: {
        upload: (file, onProgress) => uploadImage(file, onProgress),
        onProblem: (fileName, reason) => notify({ icon: "alert", tone: "var(--bad)", text: `Couldn't add ${fileName}`, detail: reason }),
      },
      paste: {
        onPasted: ({ blocks, directives, undo }) =>
          notify({
            icon: "star",
            tone: "var(--vio)",
            text: `Pasted markdown → ${plural(blocks, "block")}`,
            detail: directives ? `${plural(directives, "directive")} converted` : undefined,
            action: { label: "Undo", run: undo },
          }),
      },
    }),
  );

  // Read once: this hook runs again on every change of the workspace, and a long post takes milliseconds to read.
  const [opened] = useState(() => withPurposes(renderer.parse(initial.body_markdown), storedPurposes(initial.metadata)));
  const editor = useEditor({
    extensions,
    content: opened,
    injectCSS: false, // styles/_prosemirror.scss
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { class: "px-body", spellcheck: "false" },
      handleKeyDown(view, event) {
        if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return false;
        catchUpWithCursor(view);
        // ⌘K over a selection makes a link and in a link opens it; anywhere else it's the command palette's.
        const { empty, $from } = view.state.selection;
        if (!empty || $from.marks().some((mark) => mark.type.name === "link" || mark.type.name === "wikilink")) {
          event.preventDefault();
          event.stopPropagation();
          runAction("editor.openLink");
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: changed, transaction }) => {
      if (!transaction.docChanged) return;
      reportTyping();
      dispatchSave({ type: "edited" });
      scheduleRender(() => renderer.serialize(changed.state.doc));
    },
  });

  useEffect(() => {
    editor.storage.markdownPaste.pageAt = (url) => pageAt(url, [window.location.origin, new URL(SITE_URL).origin], docs);
  }, [editor, docs]);

  // Callbacks run in events and timers, after this: they see the latest render's values.
  useLayoutEffect(() => {
    fieldsRef.current = fields;
    markdownRef.current = markdownText;
  });

  /** The body as Markdown, from whichever view owns it now. */
  const markdown = useCallback(
    (): string => markdownRef.current ?? renderer.serialize(editor.state.doc),
    [renderer, editor],
  );

  /**
   * A body read from Markdown, to take the place of the draft's: Markdown does not hold the sections' purpose lines, so they
   * are put back on their headings, from the draft or from `lines` when the text comes with its own.
   */
  const readBody = useCallback(
    (text: string, lines?: PurposeLine[]) => (lines ? withPurposes(renderer.parse(text), lines) : withPurposes(renderer.parse(text), purposesOf(editor.state.doc), editor.state.doc)),
    [renderer, editor],
  );

  /** Where the caret or selection is, as the assistant is told it. */
  const placeInEditor = useCallback((): EditorPlace | null => {
    const { doc, selection } = editor.state;
    const first = selection.$from;
    if (first.depth === 0) return null;
    const topLevel = first.node(1);
    return {
      from: selection.from,
      to: selection.to,
      selected: doc.textBetween(selection.from, selection.to, "\n"),
      block: topLevel.textContent,
      blockNumber: first.index(0) + 1,
      blockCount: doc.childCount,
    };
  }, [editor]);

  /** The metadata keys the form does not manage, as the server last had them: another device's save may have changed them. */
  const metadataBase = useRef(initial.metadata ?? {});
  const importedHere = useRef(false);
  /** Whether the draft may hold words the owner did not write: it was imported, or code was imported into it just now. */
  const holdsForeignWords = useCallback(() => importedHere.current || holdsImportedWords({ status: fieldsRef.current.status, metadata: metadataBase.current }), []);
  useEffect(() => {
    const onImport = () => {
      importedHere.current = true;
    };
    editor.on("filesImported", onImport);
    return () => void editor.off("filesImported", onImport);
  }, [editor]);
  // ── fields ──
  const setField = useCallback(<K extends keyof EditorFields>(key: K, value: EditorFields[K]) => {
    setFields((current) => (current[key] === value ? current : { ...current, [key]: value }));
    dispatchSave({ type: "edited" });
  }, [dispatchSave]);

  const markEdited = useCallback(() => dispatchSave({ type: "edited" }), [dispatchSave]);
  const takeFields = useFieldUndo({ editor, fieldsRef, setFields, edited: markEdited, notify });

  // ── layout, persisted per browser ──
  // Nothing is written until the stored layout has been read: a write of the default first would
  // hand the next read (a strict-mode remount, or a second tab) the default instead.
  const [layoutRestored, setLayoutRestored] = useState(false);
  useEffect(() => {
    let stored = DEFAULT_LAYOUT;
    try {
      stored = parseLayout(localStorage.getItem(LAYOUT_STORAGE_KEY));
    } catch {
      // Blocked storage: the default layout stands.
    }
    dispatchLayoutState({ type: "restore", layout: openingLayout(stored, window.matchMedia(NARROW_LAYOUT_QUERY).matches || roomWidth() < NARROW_ROOM_PX) });
    setLayoutRestored(true);
  }, []);
  // A docked assistant can take the room after the editor is up (it mounts late on a full load, or the owner docks it then):
  // panels that would now lie on the text close, and their buttons bring them back.
  const cramped = useRoomWidth() < NARROW_ROOM_PX;
  useEffect(() => {
    if (cramped) dispatchLayoutState({ type: "closePanels" });
  }, [cramped]);
  useEffect(() => {
    if (!layoutRestored) return;
    try {
      // The view isn't kept: a document always opens visual.
      localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify({ ...layout, view: "visual" }));
    } catch {
      // Blocked storage: the layout just isn't remembered.
    }
  }, [layout, layoutRestored]);

  /** Brings the editor behind the Markdown view up to its text, so what works on the page from a panel reads what the author wrote. */
  const readMarkdown = useCallback(() => {
    const text = markdownRef.current;
    if (text === null || text === markdownRead.current) return;
    markdownRead.current = text;
    editor.view.dispatch(refill(editor.state, readBody(text)));
  }, [editor, readBody]);

  /** Switching views hands the body over: Markdown out of the editor, or back into it. */
  const dispatchLayout = useCallback(
    (action: LayoutAction) => {
      const next = layoutReducer(layout, action);
      if (next.view !== layout.view) {
        if (next.view === "markdown") {
          const text = renderer.serialize(editor.state.doc);
          markdownRead.current = text;
          setMarkdownText(text);
        } else {
          // The text already counted as an edit when it was typed.
          readMarkdown();
          markdownRef.current = null;
          setMarkdownText(null);
        }
      }
      dispatchLayoutState(action);
    },
    [layout, renderer, editor, readMarkdown],
  );

  const editMarkdown = useCallback(
    (text: string) => {
      setMarkdownText(text);
      markdownRef.current = text;
      dispatchSave({ type: "edited" });
      scheduleRender(() => text);
    },
    [scheduleRender, dispatchSave],
  );

  /** Hands the body back to the page. Text the editor has not read stays where the author is typing it. */
  const showPage = useCallback(() => {
    if (markdownRef.current === null || markdownRef.current !== markdownRead.current) return;
    markdownRef.current = null;
    setMarkdownText(null);
    dispatchLayoutState({ type: "setView", view: "visual" });
  }, []);

  // A panel can change the page, or ask about it, while the Markdown view covers it: the page comes back, with the change on it.
  useEffect(() => {
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      if (markdownRef.current === null || transaction.getMeta(REFILL)) return;
      // A section's purpose line is not in the Markdown, so changing one leaves the view as it is.
      const changed = transaction.docChanged && renderer.serialize(transaction.before) !== renderer.serialize(transaction.doc);
      if (changed || showsOnPage(transaction)) showPage();
    };
    editor.on("transaction", onTransaction);
    return () => void editor.off("transaction", onTransaction);
  }, [editor, renderer, showPage]);

  // ── reference data ──
  const refreshDocs = useCallback(async () => {
    try {
      const all = await adminList();
      setDocs(all);
      setDocsRead("read");
      renderer.setLinkTargets(
        all.flatMap((doc) => {
          const href = publicDocPath(doc);
          return href ? [{ slug: doc.slug, href, title: doc.title }] : [];
        }),
      );
      scheduleRender(markdown);
    } catch {
      // The Library list is a convenience here (file tree, slug checks); the editor works without it, and keeps the last one it had.
      setDocsRead((before) => (before === "read" ? before : "unread"));
    }
  }, [renderer, scheduleRender, markdown]);

  useEffect(() => {
    void refreshDocs();
    adminListSeries().then(setSeries).catch(() => {});
    glossaryEntries().then(setGlossary).catch(() => {});
    fetchTopics().then(setTopics).catch(() => {});
    scheduleRender(markdown);
  }, [refreshDocs, scheduleRender, markdown]);
  /** Bumped when the text of another part of the series may have changed. */
  const [partsStamp, setPartsStamp] = useState(0);
  const readPartsAgain = useCallback(() => setPartsStamp((stamp) => stamp + 1), []);
  // The lists around the draft; the draft's own text comes in through `useSavedElsewhere`.
  useSiteChanges(["documents", "series", "glossary", "tags", "settings"], () => {
    void refreshDocs();
    adminListSeries().then(setSeries).catch(() => {});
    glossaryEntries().then(setGlossary).catch(() => {});
    fetchTopics().then(setTopics).catch(() => {});
    readPartsAgain();
  });

  // ── tabs ──
  useEffect(() => {
    const next = withTab(readOpenTabs(), tab);
    writeOpenTabs(next);
    setOpenTabs(next);
  }, [tab]);
  const closeTab = useCallback(
    (closing: string) => {
      const remaining = openTabs.filter((t) => t !== closing);
      writeOpenTabs(remaining);
      setOpenTabs(remaining);
      return remaining;
    },
    [openTabs],
  );

  // ── saving ──
  const queue = useSaveQueue();
  /** The address the server knows this document by, which a first save or a rename changes before the page follows. */
  const savedSlug = useRef(initial.slug);
  const guard = useSessionGuard();
  const { markRefused } = guard;
  const { held: heldVersion, elsewhere: liveElsewhere, adopt: adoptVersion, flag: flagElsewhere, ask: askForLive } = useSavedElsewhere(initial.version);
  /** The form's metadata and the purpose lines, as they are stored with the document. */
  const metadataNow = useCallback(() => {
    const doc = markdownRef.current === null ? editor.state.doc : createDocument(readBody(markdownRef.current), editor.schema);
    return withStoredPurposes(buildDocMetadata(importedHere.current ? { ...metadataBase.current, imported: true } : metadataBase.current, fieldsRef.current), doc);
  }, [editor, readBody]);
  /** The title, summary and body the server last had as far as this editor knows: the base a save made elsewhere is merged against. */
  const syncedParts = useRef<Parts>({ title: initial.title, summary: initial.summary ?? "", body: initial.body_markdown });
  /**
   * How the next save should be recorded in History. A restore wins over everything until it is saved, so the version it makes
   * says so even when the draft's own autosave is the one that writes it; otherwise a save the owner did not press is an autosave.
   */
  const restorePending = useRef(false);
  const noteRestore = useCallback(() => {
    restorePending.current = true;
  }, []);

  const signedOut = guard.phase.kind === "ended";
  const [autosaveDelay, setAutosaveDelay] = useState(AUTOSAVE_DELAY_MS);
  // A live post keeps its edits as a working copy on the server until the owner publishes them.
  const keepsCopy = Boolean(initial.slug) && fields.status !== "draft";
  const copyFields = useCallback((): WorkingCopyFields => {
    const current = fieldsRef.current;
    return {
      title: current.title,
      summary: current.summary,
      body: markdown(),
      cover_image: current.coverImage,
      metadata: metadataNow(),
    };
  }, [markdown, metadataNow]);
  const workingCopy = useWorkingCopy({
    slug: initial.slug,
    live: keepsCopy,
    save,
    saveNow: saveRef,
    queue,
    delayMs: autosaveDelay,
    paused: signedOut,
    fields: copyFields,
    base: heldVersion,
    opened: initial.pending,
    onKept: useCallback(
      (copy: WorkingCopy, all: boolean) => {
        metadataBase.current = copy.metadata;
        syncedParts.current = { title: copy.title, summary: copy.summary, body: copy.body_markdown };
        if (all) clearEditorAutosave(autosaveKey);
      },
      [autosaveKey],
    ),
  });
  const { kept: keptState, keep: keepWorkingCopy, close: closeCopy, adopt: adoptCopy, adoptTheirs: adoptTheirCopy, replacedElsewhere: copyReplacedElsewhere, flag: flagCopyElsewhere, ask: askForCopy } = workingCopy;
  useServerWatch(initial.slug, queue.busy, [askForLive, askForCopy]);
  /** Whether the editor holds typing the server does not have, on the post or in its pending changes. */
  const isUnsaved = useCallback(() => hasUnsavedChanges(saveRef.current) && saveRef.current !== keptState, [keptState]);
  const unsaved = hasUnsavedChanges(save) && save !== keptState;

  /** This tab becomes `slug`'s: what it held under its old name goes with it. */
  const takeTab = useCallback(
    (slug: string) => {
      const renamed = renameTab(readOpenTabs(), tab, slug);
      writeOpenTabs(renamed);
      setOpenTabs(renamed);
      moveFlow(tab, slug);
      router.replace(`/admin/edit/${encodeURIComponent(slug)}`);
    },
    [tab, router],
  );

  const sendSave = useCallback(
    async (lifecycle: { status: DocStatus; scheduleAt: string } | undefined, byItself: boolean): Promise<boolean> => {
      const current = fieldsRef.current;
      const { status, scheduleAt } = lifecycle ?? { status: current.status, scheduleAt: current.scheduleAt };
      let body: string;
      try {
        body = markdown();
      } catch (error) {
        dispatchSave({ type: "saveStarted" });
        dispatchSave({ type: "saveFailed", message: failureWords(error, "Couldn't write the document") });
        return false;
      }
      dispatchSave({ type: "saveStarted" });
      const source: RevisionSource = restorePending.current ? "restore" : byItself ? "autosave" : "owner";
      try {
        // Publishing closes the pending changes, so it must not close ones another device wrote and this editor never showed.
        if (keepsCopy && (await copyReplacedElsewhere())) {
          dispatchSave({ type: "saveFailed", message: "Edited on another device" });
          return false;
        }
        const { slug, version } = await adminSave({
          slug: current.slug,
          previous_slug: savedSlug.current || undefined,
          kind: current.kind,
          title: current.title,
          summary: current.summary,
          ...lifecycleRequest(status, scheduleAt),
          body,
          cover_image: current.coverImage,
          series: seriesFromFields(current),
          metadata: metadataNow(),
          featured: current.featured,
          source,
        }, heldVersion.current);
        restorePending.current = false;
        adoptVersion(version);
        syncedParts.current = { title: current.title, summary: current.summary, body };
        const at = Date.now();
        const renamedFrom = savedSlug.current;
        savedSlug.current = slug;
        const asSaved = (latest: EditorFields): EditorFields => ({ ...latest, slug, status, scheduleAt: status === "scheduled" ? scheduleAt : "", body });
        fieldsRef.current = asSaved(fieldsRef.current);
        setFields(asSaved);
        dispatchSave({ type: "saveSucceeded", at });
        setLastSavedAt(at);
        clearEditorAutosave(autosaveKey);
        setHistoryVersion((v) => v + 1);
        if (slug !== renamedFrom) takeTab(slug);
        return true;
      } catch (error) {
        if (isNetworkError(error)) markConnectionDown();
        const other = editedElsewhere(error);
        if (other) flagElsewhere(other);
        // The sign-in ended: the sheet opens over the draft and the save is retried once it is back.
        const signedOut = error instanceof ApiRequestError && error.status === 401;
        if (signedOut) markRefused();
        dispatchSave({ type: "saveFailed", message: other ? "Edited on another device" : signedOut ? "Signed out" : failureReason(error, "Save failed"), retry: isNetworkError(error) || (error instanceof ApiRequestError && isRetryableStatus(error.status)) });
        return false;
      }
    },
    [markdown, metadataNow, autosaveKey, takeTab, heldVersion, adoptVersion, flagElsewhere, markRefused, dispatchSave, keepsCopy, copyReplacedElsewhere],
  );

  /**
   * Saves the document, after any save already on its way. A plain save with nothing left to send is already done. `byItself`:
   * the owner did not press Save.
   */
  const persist = useCallback(
    (lifecycle?: { status: DocStatus; scheduleAt: string }, byItself = false): Promise<boolean> => {
      const waited = queue.busy();
      return queue.run(async () => (waited && !lifecycle && !hasUnsavedChanges(saveRef.current) ? true : sendSave(lifecycle, byItself)));
    },
    [queue, sendSave],
  );
  /** Why the last save did not go through, read when it is asked for: a caller awaiting `persist` holds an older render. */
  const saveProblem = useCallback(() => (saveRef.current.kind === "failed" ? saveRef.current.message : null), []);

  /** Puts a document the server holds into the editor: its fields, its body, and the version the next save is compared against. */
  const loadFromServer = useCallback(
    (doc: EditDoc) => {
      setFields(fieldsFromDoc(doc));
      if (layout.view === "markdown") editMarkdown(doc.body_markdown);
      // Behind the Markdown view too: it holds the purpose lines until the text comes back.
      editor.view.dispatch(replaceBody(editor.state, readBody(doc.body_markdown, storedPurposes(doc.metadata))));
      scheduleRender(markdown);
      metadataBase.current = doc.metadata ?? {};
      syncedParts.current = { title: doc.title, summary: doc.summary ?? "", body: doc.body_markdown };
      if (doc.version) adoptVersion(doc.version);
      adoptCopy(doc.pending ?? null);
      dispatchSave({ type: "reset" });
    },
    [layout.view, editMarkdown, editor, readBody, scheduleRender, markdown, adoptVersion, adoptCopy, dispatchSave],
  );

  /** The live post as it is now, in place of this editor's text; the pending changes are set aside on the server. */
  const takeLive = useCallback(async () => {
    try {
      const live = await adminGet(initial.slug);
      if (workingCopy.pending) await closeCopy();
      loadFromServer(live);
      clearEditorAutosave(autosaveKey);
    } catch (error) {
      notify({ icon: "alert", tone: "var(--bad)", text: "Couldn't load the saved version", detail: failureReason(error, "") });
    }
  }, [initial.slug, workingCopy.pending, closeCopy, loadFromServer, autosaveKey, notify]);

  /** "Take theirs": what the other device saved, on the post or in its pending changes, replaces this editor's text. */
  const takeTheirs = useCallback(async () => {
    if (!workingCopy.elsewhere) return takeLive();
    try {
      loadFromServer(await adminOpenDoc(initial.slug));
      clearEditorAutosave(autosaveKey);
    } catch (error) {
      notify({ icon: "alert", tone: "var(--bad)", text: "Couldn't load the other version", detail: failureReason(error, "") });
    }
  }, [initial.slug, workingCopy.elsewhere, takeLive, loadFromServer, autosaveKey, notify]);

  /** "Keep mine": the next save replaces theirs, so the editor now holds their version and saves on top of it. */
  const keepMine = useCallback(async () => {
    if (workingCopy.elsewhere) {
      adoptTheirCopy();
      return dispatchSave({ type: "edited" });
    }
    try {
      const theirs = await adminGet(initial.slug);
      metadataBase.current = theirs.metadata ?? {};
      syncedParts.current = { title: theirs.title, summary: theirs.summary ?? "", body: theirs.body_markdown };
      if (theirs.version) adoptVersion(theirs.version);
      dispatchSave({ type: "edited" });
    } catch (error) {
      notify({ icon: "alert", tone: "var(--bad)", text: "Couldn't check the other version", detail: failureReason(error, "") });
    }
  }, [initial.slug, workingCopy.elsewhere, adoptTheirCopy, adoptVersion, notify, dispatchSave]);

  // Drafts that exist on the server save themselves; a new document waits for its first ⌘S (its
  // slug comes from the title, and half a title makes a poor slug), and a live or scheduled one
  // waits for Update, because saving it changes what readers get.
  const autosaves = Boolean(initial.slug) && fields.status === "draft";
  const [altRequired, setAltRequired] = useState(false);
  useEffect(() => {
    void fetchMediaSettings().then(
      (media) => setAltRequired(media.alt_required),
      () => undefined,
    );
  }, []);
  useEffect(() => {
    void fetchWritingDefaults().then(
      (defaults) => {
        setAutosaveDelay(autosaveMs(defaults.autosave));
        editor.storage.smartQuotes.enabled = defaults.smart_quotes;
        editor.setOptions({
          editorProps: { ...editor.options.editorProps, attributes: { class: "px-body", ...spellcheckAttributes(defaults.spellcheck_language) } },
        });
      },
      () => undefined,
    );
  }, [editor]);
  useEffect(() => {
    // A save on top of another device's would be refused; the banner's choice comes first.
    // Nor while signed out: the request would only be refused.
    if (!autosaves || save.kind !== "dirty" || liveElsewhere || signedOut) return;
    const timer = window.setTimeout(() => void persist(undefined, true), autosaveDelay);
    return () => window.clearTimeout(timer);
  }, [autosaves, save, persist, autosaveDelay, liveElsewhere, signedOut]);

  // A save that never got an answer is sent again, further apart each time, and at once when the connection is back.
  const retries = useRef(0);
  useEffect(() => {
    if (save.kind === "saved") retries.current = 0;
    if (save.kind !== "failed" || !save.retry || liveElsewhere || signedOut) return;
    const retry = () => {
      retries.current += 1;
      void persist();
    };
    const timer = window.setTimeout(retry, retryDelay(retries.current));
    const unsubscribe = subscribeConnection(() => {
      if (!isConnectionDown()) retry();
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [save, persist, liveElsewhere, signedOut]);

  // A save made elsewhere (the assistant's, or another device's) is taken in or merged where that is safe.
  const partsNow = useCallback((): Parts => ({ title: fieldsRef.current.title, summary: fieldsRef.current.summary, body: markdown() }), [markdown]);
  const putBack = useCallback(
    (parts: Parts) => {
      setFields((latest) => ({ ...latest, title: parts.title, summary: parts.summary, body: parts.body }));
      if (layout.view === "markdown") editMarkdown(parts.body);
      else {
        editor.view.dispatch(replaceBody(editor.state, readBody(parts.body)));
        scheduleRender(markdown);
      }
      dispatchSave({ type: "edited" });
    },
    [layout.view, editMarkdown, editor, readBody, scheduleRender, markdown, dispatchSave],
  );
  const takeFromServer = useCallback(
    ({ kind, parts, doc, taken, by }: ElsewhereTake) => {
      const mine = partsNow();
      // A refresh is the server's whole document, tags and cover included; a merge keeps the owner's typing to be saved on top.
      if (kind === "refresh") loadFromServer(doc);
      else {
        putBack(parts);
        metadataBase.current = doc.metadata ?? {};
        syncedParts.current = { title: doc.title, summary: doc.summary ?? "", body: doc.body_markdown };
        if (doc.version) adoptVersion(doc.version);
        adoptCopy(doc.pending ?? null);
      }
      // The assistant's banner is already saying it, with its own Undo run (§32).
      if (kind === "refresh" && by === "the assistant" && followsDraft(initial.slug)) return;
      const who = by === "the assistant" ? "The assistant's" : "Another device's";
      notify({
        icon: "star",
        tone: "var(--grn)",
        text: kind === "merged" ? `${who} edit was merged with yours` : `${who} edit is in`,
        detail: taken === 1 ? "1 paragraph changed" : `${taken} paragraphs changed`,
        action: { label: "Undo", run: () => putBack(mine) },
      });
    },
    [partsNow, putBack, loadFromServer, adoptVersion, adoptCopy, notify, initial.slug],
  );
  const otherFieldsUnchanged = useCallback(
    (doc: EditDoc) => JSON.stringify(doc.metadata ?? {}) === JSON.stringify(metadataBase.current) && doc.cover_image === fieldsRef.current.coverImage,
    [],
  );
  // A live post that moved on under its pending changes keeps the banner: what they were written against is no longer there.
  const settled = workingCopy.elsewhere ?? (workingCopy.pending ? null : liveElsewhere);
  useResolveElsewhere({
    slug: initial.slug,
    elsewhere: settled,
    synced: syncedParts,
    current: partsNow,
    asWritten: (body) => renderer.serialize(createDocument(renderer.parse(body), editor.schema)),
    otherFieldsUnchanged,
    clean: () => !isUnsaved(),
    take: takeFromServer,
    markConflict: (by) => settled && (workingCopy.elsewhere ? flagCopyElsewhere : flagElsewhere)({ ...settled, by }),
  });

  // Signed in again from the sheet: the save that was refused goes through now.
  const wasSignedOut = useRef(false);
  useEffect(() => {
    if (signedOut) wasSignedOut.current = true;
    else if (wasSignedOut.current) {
      wasSignedOut.current = false;
      // A refused save is retried; typed-but-unsaved text only for a draft, whose autosave would have saved it,
      // so signing in never publishes an edit to a live post the author had not yet chosen to update.
      const pending = saveRef.current.kind === "failed" || (saveRef.current.kind === "dirty" && autosaves);
      if (pending) void persist();
    }
  }, [signedOut, persist, autosaves]);

  // A local copy every few seconds while changed, for the "unsaved changes" restore, and again as the editor is left.
  const keepLocalCopy = useCallback((): boolean => {
    if (!isUnsaved()) return false;
    try {
      writeEditorAutosave(autosaveKey, localCopy(fieldsRef.current, markdown(), Date.now()));
    } catch {
      // Storage full or blocked: the server copy is the safety net.
    }
    return true;
  }, [autosaveKey, markdown, isUnsaved]);
  useEffect(() => {
    const id = window.setInterval(keepLocalCopy, LOCAL_AUTOSAVE_MS);
    return () => window.clearInterval(id);
  }, [keepLocalCopy]);

  const { leave } = useLeaveGuard({
    unsaved: isUnsaved,
    keepCopy: keepLocalCopy,
    autosaves: autosaves || keepsCopy,
    save: () => (keepsCopy ? keepWorkingCopy() : persist(undefined, true)),
  });

  const restoreLocal = useCallback(
    (saved: EditorAutosavePayload) => {
      setFields((current) => ({ ...current, ...fieldsInCopy(saved) }));
      editor.commands.setContent(readBody(saved.body));
      clearEditorAutosave(autosaveKey);
      dispatchSave({ type: "edited" });
    },
    [readBody, autosaveKey, editor, dispatchSave],
  );

  const offeredRestore = useRef(false);
  useEffect(() => {
    const saved = readEditorAutosave(autosaveKey);
    if (offeredRestore.current || !saved || saved.savedAt < Date.now() - RECOVERY_WINDOW_MS) return;
    if (!differsFrom(saved, fieldsFromDoc(initial), initial.body_markdown)) return;
    offeredRestore.current = true;
    const minutes = Math.max(1, Math.round((Date.now() - saved.savedAt) / 60000));
    notify({
      icon: "undo",
      tone: "var(--warn)",
      text: `Unsaved changes from ${minutes} min ago`,
      detail: "this device",
      action: { label: "Restore", run: () => restoreLocal(saved) },
      sticky: true,
    });
  }, [autosaveKey, initial, notify, restoreLocal]);

  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (isUnsaved()) event.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [isUnsaved]);

  /** Asked about a new post nothing is written in, the assistant writes into a draft of its own: the editor moves to it. */
  const openDraftMadeForThis = useCallback(
    (entries: JournalEntry[]) => {
      const slug = draftForNewPost(entries, { saved: Boolean(savedSlug.current), title: fieldsRef.current.title, body: markdown() });
      if (!slug) return;
      // The draft holds what this new post did, so there is no copy to keep or to offer back.
      dispatchSave({ type: "reset" });
      clearEditorAutosave(autosaveKey);
      takeTab(slug);
    },
    [markdown, dispatchSave, autosaveKey, takeTab],
  );

  // ── lifecycle actions ──
  const duplicate = useCallback(async () => {
    if (!initial.slug) return;
    try {
      const { slug } = await adminDuplicate(initial.slug);
      router.push(`/admin/edit/${encodeURIComponent(slug)}`);
    } catch (error) {
      notify({ icon: "alert", tone: "var(--bad)", text: "Couldn't duplicate", detail: failureReason(error, "") });
    }
  }, [initial.slug, router, notify]);

  const unpublish = useCallback(async () => {
    const slug = savedSlug.current;
    if (!slug) return;
    try {
      await queue.run(async () => {
        await adminChangeLifecycle(slug, "draft");
        // The change is a save of its own: hold its version, or the next save would look like it came from elsewhere. One that
        // did come from elsewhere still waits for the owner's choice.
        if (!liveElsewhere) adoptVersion((await adminDocVersion(slug)).version);
        return true;
      });
      setFields((current) => ({ ...current, status: "draft", scheduleAt: "" }));
      // A draft has no pending changes beside it: the next autosave writes them into the draft itself.
      if (workingCopy.pending) dispatchSave({ type: "edited" });
      notify({ icon: "down", tone: "var(--warn)", text: "Moved back to drafts", detail: "readers no longer see it" });
    } catch (error) {
      notify({ icon: "alert", tone: "var(--bad)", text: "Couldn't unpublish", detail: failureReason(error, "") });
    }
  }, [queue, liveElsewhere, workingCopy.pending, notify, adoptVersion, dispatchSave]);

  /** A draft page for a wikilink that has none yet: in this document's wiki book when it has one. */
  const createStub = useCallback(
    async (target: string) => {
      const inBook = fieldsRef.current.kind === "wiki" && fieldsRef.current.wikiBook;
      await adminSave({
        slug: target,
        kind: inBook ? "wiki" : "page",
        title: titleFromSlug(target),
        summary: "",
        status: "draft",
        scheduled_at: null,
        body: "",
        cover_image: null,
        series: null,
        metadata: inBook ? { wiki: { book: fieldsRef.current.wikiBook, parent: null, order: 999 } } : {},
      });
      await refreshDocs();
    },
    [refreshDocs],
  );

  /** Reads the glossary again, after a term was added from the editor, so its note goes away. */
  const reloadGlossary = useCallback(() => {
    forgetGlossary();
    glossaryEntries().then(setGlossary).catch(() => {});
  }, []);

  // ── AI ──
  /** Said once per document: with the privacy setting on, a summary or a title is written from the few words sent with it. */
  const toldPrivate = useRef(false);
  const ask = useCallback(
    async (instruction: string, text: string, around?: Around, signal?: AbortSignal, pictures?: string[], item?: ItemAsked): Promise<string> => {
      if (!around && aiGate.selectionOnly && !toldPrivate.current) {
        toldPrivate.current = true;
        notify({ icon: "star", tone: "var(--warn)", text: "Written without reading the draft", detail: "“Send only the selected block” is on in Settings → AI" });
      }
      const { markdown: answer, by } = await adminAiCompose({
        instruction,
        selection: text,
        before: around?.before ?? "",
        after: around?.after ?? "",
        // A block-level ask sees the block and its neighbours; the draft is sent only when no neighbours are given.
        document: around ? "" : markdown(),
        meta: postBrief(fieldsRef.current),
        with_section: around?.isSection ?? false,
        text_only: true,
        pictures,
        item: item?.kind ?? undefined,
      }, signal);
      if (by) item?.told(by);
      return answer.trim();
    },
    [markdown, aiGate.selectionOnly, notify],
  );
  const showSection = useCallback(async () => {
    await adminPutAiFeatures({ ...(await adminGetAiFeatures()), section_with_block: true });
    await refreshAiGate();
  }, []);
  /** Asks about up to two pictures. Neither the draft nor what stands around the block is sent: the pictures and `text` are all there is to go by. */
  const askWithPictures = useCallback(async (instruction: string, text: string, pictures: string[]): Promise<string> => {
    const { markdown: answer } = await adminAiCompose({ instruction, selection: text, before: "", after: "", document: "", meta: postBrief(fieldsRef.current), text_only: true, pictures });
    return answer.trim();
  }, []);
  const aiFailed = useCallback(
    (error: unknown) => notify({ icon: "star", tone: "var(--bad)", text: "AI request failed", detail: aiErrorMessage(error) }),
    [notify],
  );
  /** Shows a tool's card among the AI tab's results, on top. */
  const openResult = useCallback((request: AiResultRequest) => {
    setAiResults((results) => withResult(results, request, Date.now()));
    dispatchLayout({ type: "openRight", tab: "ai" });
  }, [dispatchLayout]);
  const addressOf = useCallback(() => savedSlug.current, []);
  const talks = useItemTalks({
    editor,
    renderer,
    post: () => ({ document: markdown(), meta: postBrief(fieldsRef.current) }),
    slug: initial.slug,
    addressOf,
    isFirstSave: !initial.slug && historyVersion === 1,
    notify,
  });
  const visual = useVisual({ editor, renderer, fields: () => fieldsRef.current, notify, aiFailed });
  const visualPass = useVisualPass({ editor, renderer, fields: () => fieldsRef.current, markdown, notify, aiFailed });
  const split = useSplit({ editor, renderer, fields: () => fieldsRef.current, holdsForeignWords, notify, aiFailed });
  const [startOpen, setStartOpen] = useState(false);
  /** Set by "Read the page" until Checks, which may have had to open first, has taken it up. */
  const [pageAsked, setPageAsked] = useState(false);
  // Beginning the flow opens its tab; ending it closes the tab, and the panel falls back to the document's.
  const wasStarted = useRef(false);
  useEffect(() => {
    if (startOpen && !wasStarted.current && layoutRestored) dispatchLayout({ type: "openRight", tab: "start" });
    if (!startOpen && layout.right === "start") dispatchLayout({ type: "openRight", tab: "document" });
    wasStarted.current = startOpen;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startOpen]);
  const startPost = useStartPost({ tab, editor, renderer, fields: () => fieldsRef.current, markdown, aiReady: aiModel !== null, notify, onActiveChange: setStartOpen });
  const askedItem = useEditorState({ editor, selector: ({ editor: e }) => openTalk(e.state)?.id ?? null });
  const isDrawingIt = visual.state.phase === "working";
  // What is asked about and its answer stand on the page, under the block they are about.
  useEffect(() => {
    if (isDrawingIt || askedItem) showPage();
  }, [isDrawingIt, askedItem, showPage]);
  // The draft and the selected words are what the editor hands the assistant, shown as chips wherever the thread is.
  const attached = useAttached();
  useEffect(() => {
    const off = provideContext(() => {
      const current = fieldsRef.current;
      return editorContext(
        { slug: current.slug, title: current.title, status: current.status, kind: current.kind, summary: current.summary, tags: current.tags, seriesName: current.seriesName, seriesPart: current.seriesPart, outside: holdsForeignWords, markdown },
        // Words quoted by "Ask about this" already have their own chip and sentence.
        () => (currentAttached() ? null : placeInEditor()),
      );
    });
    editor.on("selectionUpdate", refreshContext);
    return () => {
      editor.off("selectionUpdate", refreshContext);
      off();
    };
  }, [editor, markdown, placeInEditor, holdsForeignWords]);
  useEffect(() => refreshContext(), [fields.title, attached]);
  /**
   * Asks the assistant's one thread about the open draft, which the AI tab shows with the panel and the Assistant page; `shown` is what
   * the thread shows for a long prompt. An ask about the draft puts its chip back; the draft is never stored in the conversation.
   */
  const sendAssistant = assistant.send;
  const sendChat = useCallback(
    (message: string, shown: string = message) => {
      restoreContext(DRAFT_CHIP);
      return sendAssistant(message, { context: pageContext(), shown, open: contextOpen() });
    },
    [sendAssistant],
  );

  // ── derived ──
  const slugTaken = useMemo(
    () => Boolean(fields.slug && fields.slug !== initial.slug && docs.some((doc) => doc.slug === fields.slug)),
    [fields.slug, initial.slug, docs],
  );
  // Paragraphs that drift from the author's voice; the rule is off until the author has a usable sample and turns it on.
  const drift = useMemo(() => {
    const sample = activeVoiceSample();
    return editor && sample ? driftInDoc(editor.state.doc, sample) : [];
    // The document changes on every keystroke; the render settling is the debounce, as for the checks below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, rendered]);
  const codeBlocks = useCodeBlocks({ editor, rendered, markdown, aiReady: aiModel !== null });
  const codeResults = useMemo(() => codeFindings(codeBlocks.targets, codeBlocks.results), [codeBlocks.targets, codeBlocks.results]);
  // The document changes on every keystroke; checks follow the debounced render instead.
  // The other parts of this post's series, their pending changes included, so continuity is checked against what is on its way too.
  const seriesRecord = series.find((record) => record.name === fields.seriesName.trim());
  const seriesParts = useMemo(() => seriesRecord?.parts.filter((part) => part.slug !== initial.slug) ?? [], [seriesRecord, initial.slug]);
  const thisPart = Math.max(1, Math.trunc(Number(fields.seriesPart)) || 1);
  const partKey = seriesParts.map((part) => part.slug).join(",");
  useEffect(() => {
    let cancelled = false;
    if (!partKey) {
      setPartTexts([]);
      return;
    }
    Promise.all(
      seriesParts.slice(0, 8).map((part) =>
        adminOpenDoc(part.slug).then((doc): PartText => ({ slug: part.slug, title: part.title, part: part.part, markdown: doc.body_markdown }), () => null),
      ),
    ).then((list) => {
      if (!cancelled) setPartTexts(list.filter((entry): entry is PartText => entry !== null));
    });
    return () => {
      cancelled = true;
    };
    // The parts are fetched when the membership changes, not when their titles are re-read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partKey, partsStamp]);
  const checks: Check[] = useMemo(
    () =>
      editor
        ? runChecks({
            doc: editor.state.doc,
            title: fields.title,
            slug: fields.slug,
            summary: fields.summary,
            topic: fields.topic,
            hasCoverAnimation: fields.cover !== null,
            coverImage: fields.coverImage,
            coverAlt: fields.coverAlt,
            tagCount: toList(fields.tags).length,
            kind: fields.kind,
            slugTaken,
            rendered,
            linkStates,
            linkable: docs.filter((doc) => doc.status === "published").map((doc) => ({ slug: doc.slug, title: doc.title })),
            ownSlug: initial.slug,
            altRequired,
            ownPages: docs.flatMap((doc) => {
              const path = publicDocPath(doc);
              return path ? [{ path, published: doc.status === "published" }] : [];
            }),
            origin: window.location.origin,
            claimVerdicts,
            comparisons,
            codeResults,
            series: partTexts.length > 0 ? { part: thisPart, parts: partTexts } : undefined,
            terms: termSources(glossary, docs.filter((doc) => doc.status === "published").map((doc) => ({ slug: doc.slug, title: doc.title })), initial.slug),
            style: { counts: styleCounts, drift },
          })
        : [],
    [styleCounts, drift, rendered, fields.title, fields.slug, fields.summary, fields.topic, fields.cover, fields.coverImage, fields.coverAlt, fields.tags, fields.kind, slugTaken, editor, linkStates, docs, initial.slug, altRequired, claimVerdicts, comparisons, codeResults, glossary, partTexts, thisPart],
  );
  // What the recap, next line and names are asked about; only once the other parts have been read.
  const continuity = useMemo(
    () => (seriesParts.length > 0 && partTexts.length === 0 ? null : seriesContext(seriesRecord, { slug: initial.slug, title: fields.title, part: thisPart }, partTexts)),
    [seriesRecord, seriesParts.length, partTexts, initial.slug, fields.title, thisPart],
  );

  // Ask the server about outbound links a moment after the render settles, only the ones not
  // answered yet; the server remembers each for a day, so editing never re-requests a site.
  useEffect(() => {
    if (!editor) return;
    const unasked = outboundLinks(editor.state.doc).filter((url) => !(url in linkStates));
    if (unasked.length === 0) return;
    const timer = window.setTimeout(() => {
      adminCheckLinks(unasked).then(
        (answers) => setLinkStates((known) => ({ ...known, ...Object.fromEntries(answers.map((a) => [a.url, a.state])) })),
        // The links stay unchecked; the checks list simply has nothing to say about them.
        () => {},
      );
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [editor, rendered, linkStates]);
  const stats = useMemo(
    () => (editor ? documentStats(editor.state.doc, rendered) : { words: 0, readingMinutes: 0, links: 0, brokenLinks: 0, images: 0, headings: 0, grade: null }),
    [rendered, editor],
  );

  const toggleGrammar = useCallback(() => setGrammarOn((on) => !on), []);
  useEffect(() => {
    // The plugin reads this on its next check; run one now so the change shows at once.
    editor.storage.grammar.enabled = grammarOn;
    editor.storage.grammar.recheck();
  }, [editor, grammarOn]);
  useSiteChanges(["grammar"], () => editor?.storage.grammar.recheck());

  return {
    initial,
    editor,
    renderer,
    fields,
    setField,
    setFields,
    takeFields,
    save,
    lastSavedAt,
    persist,
    saveProblem,
    noteRestore,
    savedSlug,
    autosaves,
    leave,
    layout,
    dispatchLayout,
    markdownText,
    editMarkdown,
    readMarkdown,
    markdown,
    readBody,
    docs,
    docsRead,
    refreshDocs,
    claimVerdicts,
    setClaimVerdicts,
    comparisons,
    setComparisons,
    comparedClaims,
    setComparedClaims,
    codeBlocks,
    series,
    readPartsAgain,
    continuity,
    reloadGlossary,
    topics,
    aiModel,
    aiReason: aiGate.reason,
    aiSettings: aiGate.settings,
    /** The owner lets only the selected block be sent. */
    aiSelectionOnly: aiGate.selectionOnly,
    aiHidesSection: aiGate.hidesSection,
    showSection,
    /** Whether the model can be shown a picture: a photo to redraw, or its own drawing. */
    aiSeesPictures: aiGate.seesPictures,
    historyVersion,
    grammarOn,
    toggleGrammar,
    grammarIssues,
    styleCounts,
    drift,
    slash,
    wikilink,
    toasts,
    notify,
    dismissToast,
    rendered,
    checks,
    stats,
    slugTaken,
    openTabs,
    closeTab,
    tab,
    duplicate,
    unpublish,
    holdsForeignWords,
    createStub,
    ask,
    askWithPictures,
    talks,
    aiResults,
    setAiResults,
    openResult,
    visual,
    visualPass,
    split,
    startPost,
    startOpen,
    pageAsked,
    setPageAsked,
    aiFailed,
    assistant,
    sendChat,
    openDraftMadeForThis,
    dispatchSave,
    guard,
    /** Another device's save this editor has not taken in: of the pending changes, or of the post. */
    elsewhere: workingCopy.elsewhere ?? liveElsewhere,
    unsaved,
    takeLive,
    takeTheirs,
    keepMine,
    workingCopy,
  };
}

export type EditorSession = ReturnType<typeof useEditorSession>;
