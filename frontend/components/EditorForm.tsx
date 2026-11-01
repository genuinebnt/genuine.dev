"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Editor } from "@tiptap/react";
import {
  adminDuplicate,
  adminList,
  adminPreview,
  type RenderDiagnostic,
  adminSave,
  uploadImage,
  type AdminItem,
  type EditDoc,
  type RevisionDetail,
} from "../lib/auth";
import { effectiveStatus, clearScheduledMetadata } from "../lib/adminDocs";
import {
  BLANK_DOC,
  buildDocMetadata,
  buildDocMetadataForPublish,
  fieldsFromDoc,
  isEditorDirty,
  seriesFromFields,
  type EditorFields,
} from "../lib/editor/formState";
import {
  buildEditorDiagnostics,
  parseHeadings,
  parseOutlineBlocks,
  publishChecks,
  type EditorDiag,
} from "../lib/editorDiagnostics";
import { blockAtLine, blockLabel, type LocatedBlock } from "../lib/editor/blockLocator";
import { publicDocPath } from "../lib/cmsPages";
import { lineCount, readingMinutes, wordCount } from "../lib/readingStats";
import {
  clearEditorAutosave,
  readEditorAutosave,
  writeEditorAutosave,
  writeReadingPrefs,
  readReadingPrefs,
  readGrammarCheckEnabled,
  writeGrammarCheckEnabled,
} from "../lib/siteExtras";
import { activateRenderedDoc } from "./DocInteractive";
import EditorDiagTab from "./editor/EditorDiagTab";
import EditorHistoryTab from "./editor/EditorHistoryTab";
import { EditorInspector, describeSelection, type InspectorType } from "./editor/EditorInspector";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import EditorFileTree, { groupEditorDocs } from "./editor/EditorFileTree";
import EditorMetaTab from "./editor/EditorMetaTab";
import { adminMetadata, docWiki, postTags } from "../lib/metadata";
import { fetchTopics } from "../lib/topic";
import EditorOutlineTab from "./editor/EditorOutlineTab";
import PublishModal from "./editor/PublishModal";
import {
  readTabs,
  tabDisplayName,
  tabHref,
  tabSlug,
  TAB_NEW,
  writeTabs,
} from "./editor/editorTabs";
import { RichEditor, editorMarkdown } from "./editor/RichEditor";
import type { DirectiveGrammarIssue } from "./editor/GrammarCheck";
import { postPath } from "../lib/cmsPages";

/** Names the object literal below as `EditorFields`, so a missing field is a type error. */
function fieldSnapshot(state: EditorFields): EditorFields {
  return state;
}

declare global {
  interface Window {
    /** Set while an `EditorForm` is mounted — lets Cmd+K's AI chat (mounted
     *  globally, no direct editor reference) read the currently-open document
     *  as chat context. Same escape-hatch pattern as `window.__setTheme`.
     *  Field names match `AiDocContext`/the backend's `DocContext` directly. */
    __getEditorDoc?: () => {
      title: string;
      body: string;
      kind: string;
      status: string;
      tags: string;
      series_name: string;
      series_part: string;
      wiki_book: string;
    };
  }
}

export default function EditorForm({ initial = BLANK_DOC }: { initial?: EditDoc }) {
  const router = useRouter();
  const baseline = useMemo(() => fieldsFromDoc(initial), [initial]);
  const baseMetadata = initial.metadata ?? {};

  const [title, setTitle] = useState(baseline.title);
  const [slug, setSlug] = useState(baseline.slug);
  const [summary, setSummary] = useState(baseline.summary);
  const [kind, setKind] = useState(baseline.kind);
  const [status, setStatus] = useState(baseline.status);
  const [body, setBody] = useState(baseline.body);
  const [coverImage, setCoverImage] = useState(baseline.coverImage);
  const [coverAlt, setCoverAlt] = useState(baseline.coverAlt);
  const [featured, setFeatured] = useState(baseline.featured);
  const [metaDescription, setMetaDescription] = useState(baseline.metaDescription);
  const [ogImage, setOgImage] = useState(baseline.ogImage);
  const [canonical, setCanonical] = useState(baseline.canonical);
  const [noindex, setNoindex] = useState(baseline.noindex);
  const [seriesName, setSeriesName] = useState(baseline.seriesName);
  const [wikiBook, setWikiBook] = useState(baseline.wikiBook);
  const [wikiParent, setWikiParent] = useState(baseline.wikiParent);
  const [ctfEvent, setCtfEvent] = useState(baseline.ctfEvent);
  const [ctfCategory, setCtfCategory] = useState(baseline.ctfCategory);
  const [ctfDifficulty, setCtfDifficulty] = useState(baseline.ctfDifficulty);
  const [ctfPlatform, setCtfPlatform] = useState(baseline.ctfPlatform);
  const [ctfPoints, setCtfPoints] = useState(baseline.ctfPoints);
  const [seriesPart, setSeriesPart] = useState(baseline.seriesPart);
  const [tags, setTags] = useState(baseline.tags);
  const [tech, setTech] = useState(baseline.tech);
  const [topic, setTopic] = useState(baseline.topic);
  const [scheduleAt, setScheduleAt] = useState(baseline.scheduleAt);

  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sideTab, setSideTab] = useState<"meta" | "outline" | "diag" | "history">("meta");
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [showDiscard, setShowDiscard] = useState(false);
  const [selectedEl, setSelectedEl] = useState<InspectorType | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  // Mirror the editor + selection position into state: the contextual inspector is
  // rendered from these, and reading `editorRef.current` during render is non-reactive.
  const [editorInstance, setEditorInstance] = useState<Editor | null>(null);
  const [selectionFrom, setSelectionFrom] = useState(0);
  const prevSelRef = useRef<InspectorType | null>(null);
  const [showPreview, setShowPreview] = useState(true);
  const [previewHtml, setPreviewHtml] = useState("");
  const [renderDiags, setRenderDiags] = useState<(RenderDiagnostic & { label: string })[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [docs, setDocs] = useState<AdminItem[]>([]);
  const [ftFilter, setFtFilter] = useState("");
  const [recovery, setRecovery] = useState<ReturnType<typeof readEditorAutosave>>(null);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [publishMode, setPublishMode] = useState<"now" | "schedule">("now");
  const [publishScheduleDate, setPublishScheduleDate] = useState("");
  const [treeCollapsed, setTreeCollapsed] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [zen, setZen] = useState(false);
  const [splitDir, setSplitDir] = useState<"v" | "h">("v");
  // Read lazily (not a plain `useState(readGrammarCheckEnabled())`) so SSR's
  // first render and the client's first render agree — the real localStorage
  // value is only ever read client-side, in the effect below.
  const [grammarEnabled, setGrammarEnabled] = useState(true);
  useEffect(() => {
    setGrammarEnabled(readGrammarCheckEnabled());
  }, []);
  function toggleGrammarCheck() {
    const next = !grammarEnabled;
    setGrammarEnabled(next);
    writeGrammarCheckEnabled(next);
  }
  const [knownTopics, setKnownTopics] = useState<string[]>([]);
  useEffect(() => {
    void fetchTopics().then((topics) => setKnownTopics(topics.map((t) => t.key)));
  }, []);
  const editorRef = useRef<Editor | null>(null);
  const autosaveKey = initial.slug || TAB_NEW;

  const currentFields = fieldSnapshot({
    title,
    slug,
    summary,
    kind,
    status,
    body,
    coverImage,
    coverAlt,
    featured,
    tags,
    tech,
    topic,
    seriesName,
    seriesPart,
    wikiBook,
    wikiParent,
    ctfEvent,
    ctfCategory,
    ctfDifficulty,
    ctfPlatform,
    ctfPoints,
    scheduleAt,
    metaDescription,
    ogImage,
    canonical,
    noindex,
  });

  const isDirty = isEditorDirty(initial, currentFields);
  const words = useMemo(() => wordCount(body), [body]);
  const lines = useMemo(() => lineCount(body), [body]);
  const readMin = readingMinutes(words);
  const headings = useMemo(() => parseHeadings(body), [body]);
  const outlineBlocks = useMemo(() => parseOutlineBlocks(body), [body]);
  const grouped = useMemo(() => groupEditorDocs(docs, ftFilter), [docs, ftFilter]);
  const knownSlugs = useMemo(() => new Set(docs.map((d) => d.slug)), [docs]);
  // Existing series (name → highest part) and tags, so the meta panel can offer
  // autocomplete and next-part suggestions instead of free-typing (avoids typos
  // that silently fragment a series or duplicate/skip a part number).
  const knownSeries = useMemo(() => {
    const parts = new Map<string, number>();
    docs.forEach((d) => {
      const s = d.series;
      if (s) parts.set(s.name, Math.max(parts.get(s.name) ?? 0, s.part));
    });
    return [...parts.entries()]
      .map(([name, maxPart]) => ({ name, maxPart }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [docs]);
  const knownTags = useMemo(() => {
    const set = new Set<string>();
    docs.forEach((d) => postTags(adminMetadata(d)).forEach((t) => set.add(t)));
    return [...set].sort();
  }, [docs]);
  // Book roots (`wiki.parent === null`) for the book picker, and every chapter
  // already in the currently-selected book (excluding this doc itself, so a
  // chapter can't become its own parent) for the parent picker.
  const knownWikiBooks = useMemo(() => {
    return docs
      .filter((d) => d.kind === "wiki" && docWiki(adminMetadata(d))?.parent === null)
      .map((d) => ({ slug: d.slug, title: d.title }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [docs]);
  const knownWikiChapters = useMemo(() => {
    if (!wikiBook.trim()) return [];
    return docs
      .filter((d) => d.kind === "wiki" && d.slug !== slug && docWiki(adminMetadata(d))?.book === wikiBook.trim())
      .map((d) => ({ slug: d.slug, title: d.title }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [docs, wikiBook, slug]);
  const slugTaken = useMemo(
    () => Boolean(slug.trim() && slug !== initial.slug && knownSlugs.has(slug.trim())),
    [slug, initial.slug, knownSlugs],
  );

  const metaFields = useMemo(
    () => ({
      featured, topic, seriesName, seriesPart, wikiBook, wikiParent, tags, tech, kind, scheduleAt,
      coverAlt, metaDescription, ogImage, canonical, noindex,
      ctfEvent, ctfCategory, ctfDifficulty, ctfPlatform, ctfPoints,
    }),
    [featured, topic, seriesName, seriesPart, wikiBook, wikiParent, tags, tech, kind, scheduleAt,
     coverAlt, metaDescription, ogImage, canonical, noindex,
     ctfEvent, ctfCategory, ctfDifficulty, ctfPlatform, ctfPoints],
  );

  const diags = useMemo(
    () =>
      buildEditorDiagnostics({
        title,
        slug,
        summary,
        tags,
        topic,
        body,
        knownSlugs,
        slugTaken,
      }),
    [title, slug, summary, tags, topic, body, knownSlugs, slugTaken],
  );
  const warnCount = diags.filter((d) => d.type === "warn").length;
  const publishChecklist = useMemo(() => publishChecks(diags), [diags]);

  // Grammar issues found inside directive title/body attrs (harper-core, local — see
  // `GrammarCheck.ts`). Prose issues render as inline editor underlines directly and
  // never reach React state; only the ones with no ProseMirror position land here.
  const [directiveGrammarIssues, setDirectiveGrammarIssues] = useState<DirectiveGrammarIssue[]>([]);
  const grammarDiags = useMemo<EditorDiag[]>(
    () =>
      directiveGrammarIssues.map((issue) => ({
        type: "warn",
        msg: issue.message,
        sub: `in \`:::${issue.directiveName}\``,
        directiveJump: { name: issue.directiveName, occurrence: issue.directiveOccurrence },
      })),
    [directiveGrammarIssues],
  );

  const statusLabel = useMemo(
    () =>
      effectiveStatus({
        status,
        metadata: scheduleAt ? { scheduled_for: scheduleAt } : {},
      }),
    [status, scheduleAt],
  );

  const canonicalUrl = useMemo(() => {
    const path = publicDocPath({ slug: slug || "…", kind });
    return path ? `https://genuine.dev${path}` : "";
  }, [slug, kind]);

  const currentTab = tabSlug(initial);
  const [openTabs, setOpenTabs] = useState<string[]>(() => [currentTab]);

  function currentBody(): string {
    const ed = editorRef.current;
    return ed ? editorMarkdown(ed) : body;
  }

  function metadataFields() {
    return buildDocMetadata(baseMetadata, metaFields);
  }

  function jumpToHeading(text: string) {
    const ed = editorRef.current;
    if (!ed) return;
    let target: number | null = null;
    ed.state.doc.descendants((node, pos) => {
      if (node.type.name === "heading" && node.textContent.trim() === text.trim()) {
        target = pos;
        return false;
      }
    });
    if (target != null) {
      ed.chain().focus().setTextSelection(target + 1).scrollIntoView().run();
    }
  }

  function jumpToDiag(diag: EditorDiag) {
    setShowPublishModal(false);
    setSideTab("diag");
    if (diag.directiveJump) {
      jumpToBlock({
        kind: "directive",
        name: diag.directiveJump.name,
        occurrence: diag.directiveJump.occurrence,
        source: "",
        startLine: 0,
        endLine: 0,
      });
      return;
    }
    // Prefer the line: it names the exact block. `headingText` only locates the section
    // the problem sits in, and is the fallback for diagnostics with no line at all.
    if (diag.lineNum) {
      jumpToLine(diag.lineNum);
      return;
    }
    if (diag.headingText) jumpToHeading(diag.headingText);
  }

  /**
   * Select the nth `directive`/`codeBlock` node whose source matches `block`.
   * The document has no line numbers, so blocks are matched by their own source text;
   * `occurrence` keeps repeated blocks (two `:::home-divider`s) distinguishable.
   */
  function jumpToBlock(block: LocatedBlock): boolean {
    const ed = editorRef.current;
    if (!ed) return false;

    let seen = 0;
    let target: number | null = null;
    ed.state.doc.descendants((node, pos) => {
      if (target != null) return false;
      // Match on the directive's *name*, not its source text: the editor holds a
      // re-serialized copy, which need not be byte-identical to the markdown.
      const matches =
        block.kind === "directive"
          ? node.type.name === "directive" && String(node.attrs.name ?? "") === block.name
          : node.type.name === "codeBlock";
      if (matches) {
        if (seen === block.occurrence) target = pos;
        seen += 1;
      }
      return true;
    });

    if (target == null) return false;
    ed.chain().focus().setNodeSelection(target).scrollIntoView().run();
    return true;
  }

  /**
   * Jump to a markdown line. Headings are matched by text; anything inside a directive
   * or code fence resolves to that block. Previously only headings were handled, so
   * clicking a block in the outline silently did nothing.
   */
  function jumpToLine(lineNum: number) {
    const heading = headings.find((h) => h.lineNum === lineNum);
    if (heading) {
      jumpToHeading(heading.text);
      return;
    }
    const block = blockAtLine(currentBody(), lineNum);
    if (block) jumpToBlock(block);
  }

  function openTab(nextSlug: string) {
    const next = openTabs.includes(nextSlug) ? openTabs : [...openTabs, nextSlug];
    writeTabs(next);
    setOpenTabs(next);
  }

  function closeTab(e: React.MouseEvent, tab: string) {
    e.preventDefault();
    e.stopPropagation();
    const next = openTabs.filter((t) => t !== tab);
    writeTabs(next);
    setOpenTabs(next);
    if (tab === currentTab && next.length > 0) {
      const target = next[next.length - 1];
      router.push(target === TAB_NEW ? "/admin/new" : `/admin/edit/${target}`);
    } else if (tab === currentTab) {
      router.push("/admin");
    }
  }

  async function persist(
    redirectAdmin: boolean,
    opts: { forceDraft?: boolean; forcePublished?: boolean; metadata?: ReturnType<typeof metadataFields> } = {},
  ) {
    setSaving(true);
    setErr(null);
    const saveStatus = opts.forceDraft ? "draft" : opts.forcePublished ? "published" : status;
    const saveBody = currentBody();
    let metadata = opts.metadata ?? metadataFields();
    if (saveStatus === "published") metadata = clearScheduledMetadata(metadata);
    try {
      const { slug: savedSlug } = await adminSave({
        slug,
        kind,
        title,
        summary: summary || "",
        status: saveStatus,
        body: saveBody,
        cover_image: coverImage,
        series: seriesFromFields({ seriesName, seriesPart }),
        metadata,
      });
      setBody(saveBody);
      setStatus(saveStatus);
      if (saveStatus === "published") setScheduleAt("");
      clearEditorAutosave(autosaveKey);
      setRecovery(null);
      setHistoryRefresh((k) => k + 1);
      if (savedSlug && savedSlug !== slug) setSlug(savedSlug);
      if (redirectAdmin) router.push("/admin");
      else if (savedSlug && savedSlug !== initial.slug) router.replace(`/admin/edit/${savedSlug}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed — are you logged in?");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDraft() {
    await persist(false, { forceDraft: true });
  }

  function openPublishModal() {
    if (editorRef.current) setBody(editorMarkdown(editorRef.current));
    setPublishScheduleDate(scheduleAt);
    setShowPublishModal(true);
  }

  async function handlePublishFromModal() {
    const metadata = buildDocMetadataForPublish(baseMetadata, metaFields, publishMode, publishScheduleDate);
    if (publishMode === "schedule") {
      if (publishScheduleDate) setScheduleAt(publishScheduleDate);
      await persist(true, { forceDraft: true, metadata });
    } else {
      setScheduleAt("");
      await persist(true, { forcePublished: true, metadata });
    }
    setShowPublishModal(false);
  }

  async function handleDuplicate() {
    if (!initial.slug) return;
    try {
      const { slug: newSlug } = await adminDuplicate(initial.slug);
      router.push(`/admin/edit/${newSlug}`);
    } catch {
      setErr("Duplicate failed.");
    }
  }

  // ── Sidebar collapse (persisted) ──
  useEffect(() => {
    setTreeCollapsed(localStorage.getItem("editorTreeCollapsed") === "1");
    setSidebarCollapsed(localStorage.getItem("editorSidebarCollapsed") === "1");
    setZen(localStorage.getItem("editorZen") === "1");
    setSplitDir(localStorage.getItem("editorSplitDir") === "h" ? "h" : "v");
  }, []);

  function toggleSplitDir() {
    setSplitDir((d) => {
      const next = d === "v" ? "h" : "v";
      localStorage.setItem("editorSplitDir", next);
      return next;
    });
  }

  /** Zen mode — remove both side panels entirely for distraction-free writing.
   *  Toggled from the status bar and the ⌘K command palette. */
  const toggleZen = useCallback(() => {
    setZen((z) => {
      const next = !z;
      localStorage.setItem("editorZen", next ? "1" : "0");
      return next;
    });
  }, []);
  useEffect(() => {
    const onZen = () => toggleZen();
    window.addEventListener("editor-toggle-zen", onZen);
    return () => window.removeEventListener("editor-toggle-zen", onZen);
  }, [toggleZen]);

  // Lets Cmd+K's AI chat (mounted globally, no direct editor reference — same
  // reason the AI/zen bridges above are window events) include the document
  // currently open in the editor as chat context — not just title/body, but
  // enough metadata (kind, status, tags, series/wiki position) for the model
  // to ground an "extend this"/"next part" request against the doc's actual
  // scale and place in its series, rather than guessing. `body` is read live
  // via `currentBody()` at call time, so it's never stale even between renders.
  useEffect(() => {
    window.__getEditorDoc = () => ({
      title,
      body: currentBody(),
      kind,
      status,
      tags,
      series_name: seriesName,
      series_part: seriesPart,
      wiki_book: wikiBook,
    });
    return () => {
      delete window.__getEditorDoc;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, kind, status, tags, seriesName, seriesPart, wikiBook]);

  function toggleTree() {
    setTreeCollapsed((c) => {
      const next = !c;
      localStorage.setItem("editorTreeCollapsed", next ? "1" : "0");
      return next;
    });
  }
  function toggleSidebar() {
    setSidebarCollapsed((c) => {
      const next = !c;
      localStorage.setItem("editorSidebarCollapsed", next ? "1" : "0");
      return next;
    });
  }

  function performCancel() {
    clearEditorAutosave(autosaveKey);
    router.push("/admin");
  }

  function handleCancel() {
    if (isDirty) {
      setShowDiscard(true);
      return;
    }
    performCancel();
  }

  async function onCover(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setCoverImage(await uploadImage(file));
    } catch {
      setErr("Cover image upload failed.");
    }
  }

  function restoreRecovery() {
    if (!recovery) return;
    setTitle(recovery.title);
    setSlug(recovery.slug);
    setSummary(recovery.summary);
    setBody(recovery.body);
    setRecovery(null);
  }

  /** Load a stored revision back into the editor as unsaved changes (status kept). */
  function restoreRevision(rev: RevisionDetail) {
    const f = fieldsFromDoc({
      slug,
      kind,
      title: rev.title,
      summary: rev.summary,
      status: rev.status,
      body_markdown: rev.body_markdown,
      cover_image: rev.cover_image,
      // A revision doesn't record series membership, so restoring keeps the current one.
      series: null,
      metadata: rev.metadata,
    });
    setTitle(f.title);
    setSummary(f.summary);
    setCoverImage(f.coverImage);
    setCoverAlt(f.coverAlt);
    setFeatured(f.featured);
    setWikiBook(f.wikiBook);
    setWikiParent(f.wikiParent);
    setCtfEvent(f.ctfEvent);
    setCtfCategory(f.ctfCategory);
    setCtfDifficulty(f.ctfDifficulty);
    setCtfPlatform(f.ctfPlatform);
    setCtfPoints(f.ctfPoints);
    setTags(f.tags);
    setTech(f.tech);
    setTopic(f.topic);
    setMetaDescription(f.metaDescription);
    setOgImage(f.ogImage);
    setCanonical(f.canonical);
    setNoindex(f.noindex);
    setBody(f.body);
    editorRef.current?.commands.setContent(rev.body_markdown);
    setSideTab("meta");
  }

  useEffect(() => {
    const existing = readTabs();
    const next = existing.includes(currentTab) ? existing : [...existing, currentTab];
    writeTabs(next);
    setOpenTabs(next);
  }, [currentTab]);

  useEffect(() => {
    adminList().then(setDocs).catch(() => {});
  }, []);

  useEffect(() => {
    const saved = readEditorAutosave(autosaveKey);
    if (saved && saved.savedAt > Date.now() - 7 * 24 * 60 * 60 * 1000) {
      if (saved.body !== initial.body_markdown || saved.title !== initial.title) {
        setRecovery(saved);
      }
    }
  }, [autosaveKey, initial.body_markdown, initial.title]);

  useEffect(() => {
    if (!showPreview) return;
    const markdown = currentBody();
    if (!markdown.trim()) {
      setPreviewHtml("");
      setRenderDiags([]);
      setPreviewError(null);
      setPreviewLoading(false);
      return;
    }
    setPreviewLoading(true);
    setPreviewError(null);
    const timer = window.setTimeout(() => {
      adminPreview(markdown)
        .then(({ html, diagnostics }) => {
          setPreviewHtml(html);
          // Resolve each line against the markdown that produced it: the editor has no
          // lines to show, so a diagnostic names the block it lives in.
          setRenderDiags(
            diagnostics.map((diag) => {
              const block = blockAtLine(markdown, diag.line);
              return { ...diag, label: block ? blockLabel(block) : "in the text" };
            }),
          );
          setPreviewError(null);
        })
        .catch(() => setPreviewError("Preview failed — check login and API."))
        .finally(() => setPreviewLoading(false));
    }, 280);
    return () => window.clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body, showPreview, topic]);

  // The preview pane holds backend-rendered HTML, which needs the same client-side
  // activation the public post page gets (mermaid, KaTeX, footnote sidenotes, code
  // copy, accordion/tab toggles). Re-runs whenever the debounced preview HTML is
  // replaced, and tears the previous activation down first.
  useEffect(() => {
    const root = previewRef.current;
    if (!showPreview || !previewHtml || !root) return;
    return activateRenderedDoc(root);
  }, [previewHtml, showPreview]);

  // `{ __html: previewHtml }` as an inline object literal is a *new* object on
  // every render — React's prop-diffing for `dangerouslySetInnerHTML` on a
  // plain host element compares that object by reference, not the string
  // inside it (confirmed in react-dom's own source), so it re-applies
  // `innerHTML` on every unrelated re-render of this component (e.g. every
  // TipTap `selectionUpdate`/`transaction`, which fire on every cursor move).
  // That silently wipes out any DOM mutation made after React's own render —
  // exactly what Mermaid does when it swaps `<pre class="mermaid">` for the
  // rendered `<svg>`. Memoizing on `previewHtml` keeps the object reference
  // stable across renders where the actual content hasn't changed, so React
  // correctly skips re-touching the DOM and Mermaid's output survives.
  const previewHtmlProp = useMemo(() => ({ __html: previewHtml }), [previewHtml]);

  // A ref snapshot lets the interval depend only on `autosaveKey`, not on fields
  // that change every keystroke — otherwise the 8s timer never survives 8s of
  // continuous typing and autosave never fires while someone is composing.
  const latestDraftRef = useRef({ title, slug, summary, isDirty });
  useEffect(() => {
    latestDraftRef.current = { title, slug, summary, isDirty };
  });

  useEffect(() => {
    const id = window.setInterval(() => {
      const draft = latestDraftRef.current;
      const currentBodyValue = currentBody();
      if (!draft.isDirty && !draft.title && !currentBodyValue) return;
      writeEditorAutosave(autosaveKey, {
        title: draft.title,
        slug: draft.slug,
        summary: draft.summary,
        body: currentBodyValue,
        savedAt: Date.now(),
      });
    }, 8000);
    return () => window.clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autosaveKey]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === "s") {
        e.preventDefault();
        void handleSaveDraft();
      }
      if (e.key === "p" && e.shiftKey) {
        e.preventDefault();
        if (!showPreview && editorRef.current) setBody(editorMarkdown(editorRef.current));
        setShowPreview((p) => !p);
      }
      if (e.key === "l" && e.shiftKey) {
        e.preventDefault();
        const prefs = readReadingPrefs();
        writeReadingPrefs({ focusMode: !prefs.focusMode });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPreview]);

  return (
    <div
      className={`editor-shell${treeCollapsed ? " left-collapsed" : ""}${
        sidebarCollapsed ? " right-collapsed" : ""
      }${zen ? " zen" : ""}`}
    >
      <EditorFileTree
        docs={docs}
        filter={ftFilter}
        onFilterChange={setFtFilter}
        collapsed={treeCollapsed}
        onToggleCollapse={toggleTree}
        grouped={grouped}
        activeSlug={initial.slug}
        isDirty={isDirty}
        isNewDoc={!initial.slug}
        onOpenTab={openTab}
      />

      <div className="editor-main">
        <div className="tab-bar">
          {openTabs.map((t) => (
            <Link
              key={t}
              href={tabHref(t)}
              className={`etab${t === currentTab ? " active" : ""}`}
              onClick={() => openTab(t)}
            >
              <span className={`tdot${t === currentTab && isDirty ? "" : " saved"}`} />
              <span className="tname">{tabDisplayName(t, currentTab, title)}</span>
              <span className="tclose" onClick={(e) => closeTab(e, t)} role="button" tabIndex={0}>
                ×
              </span>
            </Link>
          ))}
          <div className="tab-spacer" />
        </div>

        {recovery && (
          <div className="editor-recovery-toast">
            <span>Recovered local draft from {new Date(recovery.savedAt).toLocaleString()}</span>
            <button type="button" className="ts-btn" onClick={restoreRecovery}>
              Restore
            </button>
            <button
              type="button"
              className="ts-btn"
              onClick={() => {
                clearEditorAutosave(autosaveKey);
                setRecovery(null);
              }}
            >
              Dismiss
            </button>
          </div>
        )}

        <div className={`editor-content-area${showPreview ? " split" : ""}${showPreview && splitDir === "h" ? " split-h" : ""}`}>
          <div className="editor-write-pane">
            <input
              className="editor-title-input"
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <RichEditor
              value={body}
              onChange={setBody}
              onGrammarDirectiveIssues={setDirectiveGrammarIssues}
              onEditorReady={(ed) => {
                editorRef.current = ed;
                setEditorInstance(ed);
                // Surface the selected element to the side panel (contextual inspector).
                const syncSelection = () => {
                  const next = describeSelection(ed);
                  if (next !== prevSelRef.current) {
                    prevSelRef.current = next;
                    setSelectedEl(next);
                    setSelectionFrom(ed.state.selection.from);
                    setInspectorOpen(next != null);
                  }
                };
                ed.on("selectionUpdate", syncSelection);
                ed.on("transaction", syncSelection);
                syncSelection();
              }}
            />
          </div>
          {showPreview && (
            <div className="editor-preview-pane">
              <div className="pane-header">
                <span className="ph-label">preview</span>
                <span className="ph-spacer" />
                {previewLoading && <span className="ph-status">rendering…</span>}
                <Link className="ph-action" href={slug ? postPath(slug) : "#"} target="_blank">
                  full page
                </Link>
              </div>
              {/* Directives always render, so without this the author never learns a
                  block was mis-typed — the page just looks subtly wrong. */}
              {renderDiags.length > 0 && !previewError && (
                <div className="render-diags" role="status">
                  {renderDiags.map((diag, i) => (
                    <button
                      key={`${diag.line}-${i}`}
                      type="button"
                      className="render-diag"
                      onClick={() => jumpToLine(diag.line)}
                    >
                      <span className="rd-line">{diag.label}</span>
                      {diag.message}
                    </button>
                  ))}
                </div>
              )}
              <div className="preview-body prose article" data-topic={topic || undefined}>
                {previewError ? (
                  <p className="dim">{previewError}</p>
                ) : previewLoading && !previewHtml ? (
                  <p className="dim">Rendering preview…</p>
                ) : (
                  <div ref={previewRef} dangerouslySetInnerHTML={previewHtmlProp} />
                )}
              </div>
            </div>
          )}
        </div>

        <div className="editor-status-bar">
          <span className={`esb-pill${statusLabel === "draft" ? " draft" : ""}`}>{statusLabel}</span>
          {warnCount > 0 && (
            <span className="esb-warn" onClick={() => setSideTab("diag")} style={{ cursor: "pointer" }}>
              ⚠ {warnCount} warning{warnCount > 1 ? "s" : ""}
            </span>
          )}
          <span>{lines} lines</span>
          <span className="esb-spacer" />
          <span>
            {words} words · {readMin} min read
          </span>
          {isDirty && <span style={{ color: "var(--warn)" }}>● unsaved</span>}
          <button
            type="button"
            className={`preview-btn${!treeCollapsed && !zen ? " active" : ""}`}
            onClick={toggleTree}
            disabled={zen}
            title="Toggle file tree (left panel)"
          >
            ⊟ files
          </button>
          <button
            type="button"
            className={`preview-btn${!sidebarCollapsed && !zen ? " active" : ""}`}
            onClick={toggleSidebar}
            disabled={zen}
            title="Toggle metadata panel (right panel)"
          >
            panel ⊟
          </button>
          <button
            type="button"
            className={`preview-btn${grammarEnabled ? " active" : ""}`}
            onClick={toggleGrammarCheck}
            title={grammarEnabled ? "Grammar check: on — click to disable" : "Grammar check: off — click to enable"}
          >
            ✓ grammar
          </button>
          <button
            type="button"
            className={`preview-btn${zen ? " active" : ""}`}
            onClick={toggleZen}
            title="Zen mode — remove both side panels (⌘K → Zen)"
          >
            {zen ? "exit zen" : "zen"}
          </button>
          <button type="button" className="cancel-btn" onClick={handleCancel}>
            Cancel
          </button>
          {initial.slug && (
            <button type="button" className="preview-btn" onClick={() => void handleDuplicate()}>
              duplicate
            </button>
          )}
          <button
            type="button"
            className="preview-btn"
            onClick={() => {
              if (!showPreview && editorRef.current) setBody(editorMarkdown(editorRef.current));
              setShowPreview((p) => !p);
            }}
          >
            {showPreview ? "single" : "split"}
          </button>
          {showPreview && (
            <button
              type="button"
              className="preview-btn"
              onClick={toggleSplitDir}
              title={splitDir === "v" ? "Switch to horizontal split" : "Switch to vertical split"}
            >
              {splitDir === "v" ? "⬍ stack" : "⬌ side"}
            </button>
          )}
          <button type="button" className="save-btn" onClick={() => void handleSaveDraft()} disabled={saving}>
            {saving ? "Saving…" : "Save draft"}
          </button>
          <button type="button" className="ed-save-btn" onClick={openPublishModal} disabled={saving}>
            Publish
          </button>
        </div>
        {err && <p className="form-error" style={{ padding: "6px 14px", margin: 0 }}>{err}</p>}
      </div>

      {sidebarCollapsed ? (
        <aside className="ed-sidebar rail-collapsed">
          <button
            type="button"
            className="rail-reopen"
            title="Expand panel"
            aria-label="Expand panel"
            onClick={toggleSidebar}
          >
            «
          </button>
        </aside>
      ) : (
        <div className="ed-sidebar">
          {selectedEl && inspectorOpen && editorInstance ? (
            <EditorInspector
              key={`${selectedEl}-${selectionFrom}`}
              editor={editorInstance}
              type={selectedEl}
              onBack={() => setInspectorOpen(false)}
            />
          ) : (
          <>
          <div className="sb-tabs">
            <button
              type="button"
              className="sb-collapse"
              title="Collapse panel"
              aria-label="Collapse panel"
              onClick={toggleSidebar}
            >
              »
            </button>
            {(["meta", "outline", "diag", "history"] as const).map((t) => (
            <div
              key={t}
              className={`sbt${sideTab === t ? " active" : ""}`}
              onClick={() => setSideTab(t)}
            >
              {t}
            </div>
          ))}
        </div>
        <div className="sb-body">
          {sideTab === "meta" && (
            <EditorMetaTab
              title={title}
              slug={slug}
              setSlug={setSlug}
              summary={summary}
              setSummary={setSummary}
              kind={kind}
              setKind={setKind}
              status={status}
              setStatus={setStatus}
              scheduleAt={scheduleAt}
              setScheduleAt={setScheduleAt}
              featured={featured}
              setFeatured={setFeatured}
              tags={tags}
              setTags={setTags}
              tech={tech}
              setTech={setTech}
              topic={topic}
              setTopic={setTopic}
              ctfEvent={ctfEvent}
              setCtfEvent={setCtfEvent}
              ctfCategory={ctfCategory}
              setCtfCategory={setCtfCategory}
              ctfDifficulty={ctfDifficulty}
              setCtfDifficulty={setCtfDifficulty}
              ctfPlatform={ctfPlatform}
              setCtfPlatform={setCtfPlatform}
              ctfPoints={ctfPoints}
              setCtfPoints={setCtfPoints}
              seriesName={seriesName}
              setSeriesName={setSeriesName}
              seriesPart={seriesPart}
              setSeriesPart={setSeriesPart}
              knownSeries={knownSeries}
              knownTopics={knownTopics}
              wikiBook={wikiBook}
              setWikiBook={setWikiBook}
              wikiParent={wikiParent}
              setWikiParent={setWikiParent}
              knownWikiBooks={knownWikiBooks}
              knownWikiChapters={knownWikiChapters}
              knownTags={knownTags}
              coverImage={coverImage}
              setCoverImage={setCoverImage}
              coverAlt={coverAlt}
              setCoverAlt={setCoverAlt}
              onCover={onCover}
              metaDescription={metaDescription}
              setMetaDescription={setMetaDescription}
              ogImage={ogImage}
              setOgImage={setOgImage}
              canonical={canonical}
              setCanonical={setCanonical}
              noindex={noindex}
              setNoindex={setNoindex}
              words={words}
              readMin={readMin}
            />
          )}
          {sideTab === "outline" && (
            <EditorOutlineTab headings={headings} blocks={outlineBlocks} onJump={jumpToLine} />
          )}
          {sideTab === "diag" && (
            <EditorDiagTab diags={diags} grammarDiags={grammarDiags} onJump={jumpToDiag} />
          )}
          {sideTab === "history" && (
            <EditorHistoryTab
              slug={initial.slug}
              isNewDoc={!initial.slug}
              refreshKey={historyRefresh}
              getCurrentBody={currentBody}
              onRestore={restoreRevision}
            />
          )}
          </div>
          </>
          )}
        </div>
      )}

      <PublishModal
        open={showPublishModal}
        checks={publishChecklist}
        canonicalUrl={canonicalUrl}
        publishMode={publishMode}
        scheduleDate={publishScheduleDate}
        saving={saving}
        onClose={() => setShowPublishModal(false)}
        onSaveDraft={async () => {
          await handleSaveDraft();
          setShowPublishModal(false);
        }}
        onPublish={() => void handlePublishFromModal()}
        onModeChange={setPublishMode}
        onScheduleDateChange={setPublishScheduleDate}
        onJumpTo={jumpToDiag}
      />
      <ConfirmDialog
        open={showDiscard}
        title="Discard changes?"
        message="You have unsaved changes. Leaving now will discard them."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        danger
        onConfirm={() => {
          setShowDiscard(false);
          performCancel();
        }}
        onCancel={() => setShowDiscard(false)}
      />
    </div>
  );
}
