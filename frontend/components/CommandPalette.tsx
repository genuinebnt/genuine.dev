"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { searchPosts, getProjects, getPosts, type PostItem } from "../lib/api";
import { visibleProjects } from "../lib/features";
import { getToken } from "../lib/auth";
import { docMetadata } from "../lib/metadata";
import { deriveTopic, topicColor } from "../lib/topic";
import { projectCaseStudyHref } from "../lib/projectLinks";
import { readRecentDocs, writeReadingPrefs, readReadingPrefs, type RecentDoc } from "../lib/siteExtras";
import { isLightTheme, resolveVariantForMode, setSessionTheme, THEME_FAMILIES } from "../lib/theme";
import { CommandPaletteAiChat } from "./CommandPaletteAiChat";

type Action = { kind: "action"; id: string; label: string; icon: string };
type TagHit = { kind: "tag"; tag: string; count: number };
/** A predefined AI command ("command") or the open-ended chat entry point
 *  ("chat") — see `docs/ARCHITECTURE.md` ADR-025. `instruction` (command
 *  mode, whole-doc actions) is relayed to the currently-open editor via the
 *  same `window` custom-event bridge `zen`/`editor-toggle-zen` already uses,
 *  since the palette is mounted globally and has no direct editor reference.
 *  `chatPrompt` (chat mode) pre-fills the chat panel's first message. */
type AiCommand = {
  kind: "ai";
  id: string;
  label: string;
  mode: "command" | "chat";
  instruction?: string;
  chatPrompt?: string;
  onEditorOnly?: boolean;
};
type PaletteItem =
  | { kind: "post"; data: PostItem }
  | { kind: "project"; data: PostItem }
  | { kind: "recent"; data: RecentDoc }
  | TagHit
  | AiCommand
  | Action;

const AI_COMMANDS: AiCommand[] = [
  {
    kind: "ai",
    id: "ai-fix-doc",
    label: "AI: Fix grammar & clarity in current doc",
    mode: "command",
    instruction:
      "Fix grammar, spelling, and clarity issues throughout this text. Preserve its structure, meaning, and markdown formatting — only fix actual issues, don't rewrite what's already fine.",
    onEditorOnly: true,
  },
  {
    kind: "ai",
    id: "ai-improve-doc",
    label: "AI: Improve this doc",
    mode: "command",
    instruction:
      "Improve the clarity, flow, and engagement of this text while preserving its structure, meaning, and markdown formatting.",
    onEditorOnly: true,
  },
  {
    kind: "ai",
    id: "ai-ideas",
    label: "AI: Suggest article ideas",
    mode: "chat",
    chatPrompt: "Suggest 5 article ideas I haven't covered yet, based on my existing content and topics.",
  },
  { kind: "ai", id: "ai-chat", label: "Ask AI…", mode: "chat" },
];

type IndexedItem = PaletteItem & { index: number };

const STATIC_ACTIONS: Action[] = [
  { kind: "action", id: "theme", label: "Toggle theme", icon: "◑" },
  { kind: "action", id: "focus", label: "Toggle focus mode", icon: "◎" },
  { kind: "action", id: "zen", label: "Zen mode (editor)", icon: "◱" },
  { kind: "action", id: "width-narrow", label: "Reading width: narrow", icon: "▯" },
  { kind: "action", id: "width-wide", label: "Reading width: wide", icon: "▭" },
  { kind: "action", id: "copy-url", label: "Copy current URL", icon: "⎘" },
  { kind: "action", id: "shortcuts", label: "Keyboard shortcuts", icon: "?" },
  { kind: "action", id: "blog", label: "Go to Articles", icon: "✎" },
  { kind: "action", id: "now", label: "Go to /now", icon: "↗" },
  { kind: "action", id: "uses", label: "Go to /uses", icon: "↗" },
  { kind: "action", id: "admin", label: "Open admin", icon: "✦" },
  { kind: "action", id: "filter-rust", label: "Filter articles: rust", icon: "⊞" },
  { kind: "action", id: "filter-infosec", label: "Filter articles: infosec", icon: "⊞" },
];

// Only surfaced once the owner types (see `filteredActions`) — always showing all
// 7 alongside the dozen base actions would swamp the palette's default view.
const THEME_FAMILY_ACTIONS: Action[] = THEME_FAMILIES.map((f) => ({
  kind: "action",
  id: `theme:${f.key}`,
  label: `Theme: ${f.name}`,
  icon: "◑",
}));

function buildSections(groups: { label: string; items: PaletteItem[] }[]): {
  sections: { label: string; items: IndexedItem[] }[];
  allItems: IndexedItem[];
} {
  const visible = groups.filter((g) => g.items.length > 0);
  let cursor = 0;
  const sections = visible.map((g) => {
    const items = g.items.map((item) => ({ ...item, index: cursor++ }));
    return { label: g.label, items };
  });
  return { sections, allItems: sections.flatMap((s) => s.items) };
}

function CmdkItemRow({
  item,
  selected,
  onSelect,
  onGo,
}: {
  item: IndexedItem;
  selected: boolean;
  onSelect: (index: number) => void;
  onGo: (item: PaletteItem) => void;
}) {
  if (item.kind === "post" || item.kind === "project") {
    const p = item.data;
    const topic = deriveTopic(docMetadata(p));
    const tags = (p.metadata?.tags as string[] | undefined) ?? [];
    const sub = [...tags.slice(0, 2), p.reading_min ? `${p.reading_min} min read` : null]
      .filter(Boolean)
      .join(" · ");

    return (
      <div
        className={`cmdk-item${selected ? " cmdk-sel" : ""}`}
        onMouseEnter={() => onSelect(item.index)}
        onClick={() => onGo(item)}
      >
        <div className="ci-icon">{item.kind === "post" ? "✎" : "⊞"}</div>
        <div className="ci-body">
          <div className="ci-title">{p.title}</div>
          {sub && <div className="ci-sub">{sub}</div>}
        </div>
        <div className="ci-topic-dot" style={{ background: topicColor(topic) }} />
        <span className="ci-type">{item.kind}</span>
      </div>
    );
  }

  if (item.kind === "recent") {
    return (
      <div
        className={`cmdk-item${selected ? " cmdk-sel" : ""}`}
        onMouseEnter={() => onSelect(item.index)}
        onClick={() => onGo(item)}
      >
        <div className="ci-icon">↺</div>
        <div className="ci-body">
          <div className="ci-title">{item.data.title}</div>
          <div className="ci-sub">{item.data.href}</div>
        </div>
        <span className="ci-type">recent</span>
      </div>
    );
  }

  if (item.kind === "tag") {
    return (
      <div
        className={`cmdk-item${selected ? " cmdk-sel" : ""}`}
        onMouseEnter={() => onSelect(item.index)}
        onClick={() => onGo(item)}
      >
        <div className="ci-icon cmdk-tag-icon">#</div>
        <div className="ci-body">
          <div className="ci-title">{item.tag}</div>
          <div className="ci-sub">{item.count} post{item.count === 1 ? "" : "s"}</div>
        </div>
        <span className="ci-type">tag</span>
      </div>
    );
  }

  if (item.kind === "ai") {
    return (
      <div
        className={`cmdk-item${selected ? " cmdk-sel" : ""}`}
        onMouseEnter={() => onSelect(item.index)}
        onClick={() => onGo(item)}
      >
        <div className="ci-icon">✦</div>
        <div className="ci-body">
          <div className="ci-title">{item.label}</div>
        </div>
        <span className="ci-type">ai</span>
      </div>
    );
  }

  return (
    <div
      className={`cmdk-item${selected ? " cmdk-sel" : ""}`}
      onMouseEnter={() => onSelect(item.index)}
      onClick={() => onGo(item)}
    >
      <div className="ci-icon">{item.icon}</div>
      <div className="ci-body">
        <div className="ci-title">{item.label}</div>
      </div>
      <span className="ci-type">action</span>
    </div>
  );
}

export default function CommandPalette() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [allPosts, setAllPosts] = useState<PostItem[]>([]);
  const [projects, setProjects] = useState<PostItem[]>([]);
  const [recent, setRecent] = useState<RecentDoc[]>([]);
  const [sel, setSel] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatPrompt, setChatPrompt] = useState<string | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getProjects().then((p) => setProjects(visibleProjects(p))).catch(() => {});
    getPosts().then(setAllPosts).catch(() => {});
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === "Escape") setOpen(false);
    }
    function onOpenEvent() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-cmdk", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-cmdk", onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQ("");
      setPosts([]);
      setSel(0);
      setChatOpen(false);
      setChatPrompt(undefined);
      setRecent(readRecentDocs());
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  useEffect(() => {
    const sync = () => setRecent(readRecentDocs());
    window.addEventListener("recent-docs-updated", sync);
    return () => window.removeEventListener("recent-docs-updated", sync);
  }, []);

  useEffect(() => {
    if (!q.trim()) {
      setPosts([]);
      return;
    }
    let cancelled = false;
    searchPosts(q)
      .then((r) => {
        if (!cancelled) {
          setPosts(r);
          setSel(0);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [q]);

  const filteredProjects = useMemo(() => {
    if (!q.trim()) return [];
    const lower = q.toLowerCase();
    return projects.filter(
      (p) =>
        p.title.toLowerCase().includes(lower) ||
        p.summary?.toLowerCase().includes(lower) ||
        ((p.metadata?.tags as string[] | undefined) ?? []).some((t) => t.toLowerCase().includes(lower)),
    );
  }, [q, projects]);

  const filteredActions = useMemo(() => {
    const onEditor = pathname.startsWith("/admin/edit") || pathname === "/admin/new";
    const base = STATIC_ACTIONS.filter(
      (a) => (a.id !== "admin" || getToken()) && (a.id !== "zen" || onEditor),
    );
    if (!q.trim()) return base;
    const lower = q.toLowerCase();
    return [...base, ...THEME_FAMILY_ACTIONS].filter((a) => a.label.toLowerCase().includes(lower));
  }, [q, pathname]);

  const filteredRecent = useMemo(() => (q.trim() ? [] : recent.slice(0, 6)), [q, recent]);

  const filteredAiCommands = useMemo(() => {
    if (!getToken()) return [];
    const onEditor = pathname.startsWith("/admin/edit") || pathname === "/admin/new";
    const base = AI_COMMANDS.filter((a) => !a.onEditorOnly || onEditor);
    if (!q.trim()) return base;
    const lower = q.toLowerCase();
    return base.filter((a) => a.label.toLowerCase().includes(lower));
  }, [q, pathname]);

  const filteredTags = useMemo((): TagHit[] => {
    if (!q.trim()) return [];
    const lower = q.toLowerCase();
    const counts = new Map<string, number>();
    for (const p of allPosts) {
      for (const tag of (p.metadata?.tags as string[] | undefined) ?? []) {
        if (tag.toLowerCase().includes(lower)) {
          counts.set(tag, (counts.get(tag) ?? 0) + 1);
        }
      }
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, 8)
      .map(([tag, count]) => ({ kind: "tag" as const, tag, count }));
  }, [q, allPosts]);

  const { sections, allItems } = useMemo(
    () =>
      buildSections([
        { label: "recent", items: filteredRecent.map((d) => ({ kind: "recent" as const, data: d })) },
        { label: "posts", items: posts.map((p) => ({ kind: "post" as const, data: p })) },
        { label: "projects", items: filteredProjects.map((p) => ({ kind: "project" as const, data: p })) },
        { label: "tags", items: filteredTags },
        { label: "ai", items: filteredAiCommands },
        { label: "actions", items: filteredActions },
      ]),
    [filteredRecent, posts, filteredProjects, filteredTags, filteredAiCommands, filteredActions],
  );

  function go(item: PaletteItem) {
    if (item.kind === "ai") {
      if (item.mode === "chat") {
        // Stays open — the palette body swaps to the chat panel instead of closing.
        setChatPrompt(item.chatPrompt);
        setChatOpen(true);
        return;
      }
      setOpen(false);
      if (item.instruction) {
        window.dispatchEvent(new CustomEvent("editor-ai-command", { detail: { instruction: item.instruction } }));
      }
      return;
    }
    setOpen(false);
    if (item.kind === "post") {
      router.push(`/blog/${item.data.slug}`);
      return;
    }
    if (item.kind === "project") {
      router.push(projectCaseStudyHref(item.data.slug));
      return;
    }
    if (item.kind === "recent") {
      router.push(item.data.href);
      return;
    }
    if (item.kind === "tag") {
      router.push(`/blog?tag=${encodeURIComponent(item.tag)}`);
      return;
    }
    if (item.id === "theme") {
      // Must persist via setSessionTheme (session storage), not just mutate the DOM —
      // a DOM-only change is what applyThemeForPath re-resolves away on the very next
      // route change, which is why the old theme silently came back on navigation.
      // resolveVariantForMode also keeps a custom family (Nord, Gruvbox, ...) intact
      // instead of collapsing to the literal default "light"/"dark".
      const wanted = isLightTheme() ? "dark" : "light";
      setSessionTheme(resolveVariantForMode(wanted));
      return;
    }
    if (item.id.startsWith("theme:")) {
      const family = THEME_FAMILIES.find((f) => f.key === item.id.slice("theme:".length));
      if (!family) return;
      // Same family-switch precedence as the navbar's theme picker: preserve the
      // current light/dark mode, just change which family renders it.
      const variant = (isLightTheme() ? (family.light ?? family.dark) : (family.dark ?? family.light)) ?? "dark";
      setSessionTheme(variant);
      return;
    }
    if (item.id === "focus") {
      const prefs = readReadingPrefs();
      writeReadingPrefs({ focusMode: !prefs.focusMode });
      return;
    }
    if (item.id === "zen") {
      window.dispatchEvent(new Event("editor-toggle-zen"));
      return;
    }
    if (item.id === "width-narrow") {
      writeReadingPrefs({ proseWidth: "narrow" });
      return;
    }
    if (item.id === "width-wide") {
      writeReadingPrefs({ proseWidth: "wide" });
      return;
    }
    if (item.id === "copy-url") {
      void navigator.clipboard.writeText(window.location.href);
      return;
    }
    if (item.id === "shortcuts") {
      window.dispatchEvent(new CustomEvent("open-kbd-help"));
      return;
    }
    if (item.id === "blog") {
      router.push("/blog");
      return;
    }
    if (item.id === "now") {
      router.push("/now");
      return;
    }
    if (item.id === "uses") {
      router.push("/uses");
      return;
    }
    if (item.id === "admin") {
      router.push("/admin");
      return;
    }
    if (item.id === "filter-rust") {
      router.push("/blog?topic=rust");
      return;
    }
    if (item.id === "filter-infosec") {
      router.push("/blog?topic=infosec");
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, allItems.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = allItems[sel];
      if (item) go(item);
    } else if (e.key === "Tab") {
      // Jump straight into AI chat with whatever's typed, instead of making
      // the owner arrow/click down to "Ask AI…" first — the palette's only
      // open here (this handler is on the search input, not the chat panel's
      // own input), so there's no other Tab behavior to preserve. An empty
      // `q` still opens the panel; `CommandPaletteAiChat` falls back to its
      // conversation list when `initialPrompt` is falsy, which is exactly
      // the right landing spot for a bare Tab press.
      e.preventDefault();
      setChatPrompt(q);
      setChatOpen(true);
    }
  }

  if (!open) return null;

  if (chatOpen) {
    return (
      <div className="cmdk-overlay" onClick={() => setOpen(false)}>
        <div
          className="cmdk-modal cmdk-modal-ai"
          role="dialog"
          aria-modal="true"
          aria-label="AI chat"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="cmdk-input-row">
            <span className="cmdk-ic">✦</span>
            <span className="cmdk-ai-modal-title">AI</span>
            <button type="button" className="cmdk-esc" aria-label="Close" onClick={() => setOpen(false)}>
              esc
            </button>
          </div>
          <CommandPaletteAiChat initialPrompt={chatPrompt} onClose={() => setOpen(false)} />
        </div>
      </div>
    );
  }

  return (
    <div className="cmdk-overlay" onClick={() => setOpen(false)}>
      <div
        className="cmdk-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="cmdk-input-row">
          <span className="cmdk-ic">⌕</span>
          <input
            ref={inputRef}
            className="cmdk-input"
            placeholder="Search posts, projects, actions…"
            aria-label="Search posts, projects, actions"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button type="button" className="cmdk-esc" aria-label="Close" onClick={() => setOpen(false)}>
            esc
          </button>
        </div>

        <div className="cmdk-sections">
          {sections.map((section) => (
            <div key={section.label}>
              <div className="cmdk-group-label">{section.label}</div>
              {section.items.map((item) => (
                <CmdkItemRow
                  key={`${section.label}-${item.index}`}
                  item={item}
                  selected={sel === item.index}
                  onSelect={setSel}
                  onGo={go}
                />
              ))}
            </div>
          ))}
          {allItems.length === 0 && q && (
            <div className="cmdk-empty">No results for &ldquo;{q}&rdquo;</div>
          )}
          {!q && allItems.length === 0 && (
            <div className="cmdk-empty">Type to search, or pick an action below.</div>
          )}
        </div>

        <div className="cmdk-footer">
          <span className="cmdk-hint">
            <span className="cmdk-key">↑↓</span> navigate
          </span>
          <span className="cmdk-hint">
            <span className="cmdk-key">↵</span> open
          </span>
          <span className="cmdk-hint">
            <span className="cmdk-key">?</span> shortcuts
          </span>
          <span className="cmdk-hint">
            <span className="cmdk-key">tab</span> ask AI
          </span>
          <span className="cmdk-footer-sp" />
          {allItems.length > 0 && <span className="cmdk-results-count">{allItems.length} results</span>}
        </div>
      </div>
    </div>
  );
}
