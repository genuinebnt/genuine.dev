"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from "react";
import { getSearchIndex, searchSite, type SearchIndex, type SearchResponse } from "../../lib/api";
import { useSignedIn } from "../../lib/auth/useSignedIn";
import { paletteCommands } from "../../lib/search/commands";
import {
  buildGroups,
  CLOSED,
  paletteReducer,
  tagCounts,
  type PaletteItem,
  type Scope,
} from "../../lib/search/palette";
import { readRecentSearches, rememberSearch } from "../../lib/search/recent";
import { TypeaheadIndex, type TypeaheadHit } from "../../lib/search/typeahead";
import { parseSnippet } from "../../lib/searchSnippet";
import { deriveTopic, topicColor } from "../../lib/topic";
import { useRunAction } from "../../lib/useRunAction";
import { AskPanel, type AskQuestion } from "./AskPanel";

/** Long enough to skip the keystrokes of a word being typed, short enough to feel live. */
const SERVER_DEBOUNCE_MS = 140;

const KIND_LABEL: Record<string, string> = { post: "Post", wiki: "Wiki", project: "Project", page: "Page" };
const KIND_ICON: Record<string, string> = { post: "P", wiki: "W", project: "◆", page: "□" };

function topicOf(doc: { topic: string | null; tags: string[] }): string {
  return deriveTopic({ topic: doc.topic ?? undefined, tags: doc.tags });
}

/** The title split around the first place the query appears in it. */
function marked(title: string, query: string): [string, string, string] {
  const q = query.trim().toLowerCase();
  const at = q ? title.toLowerCase().indexOf(q) : -1;
  return at < 0 ? [title, "", ""] : [title.slice(0, at), title.slice(at, at + q.length), title.slice(at + q.length)];
}

function Snippet({ text }: { text: string }) {
  return (
    <>
      {parseSnippet(text).map((segment, i) => (segment.match ? <mark key={i}>{segment.text}</mark> : <span key={i}>{segment.text}</span>))}
    </>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5 14 14" />
    </svg>
  );
}

/** What a row shows: icon, title, the line under it, the match pill and the meta at the end. */
function rowOf(item: PaletteItem): { icon: string; color: string; title: string; sub: string; meta: string } {
  switch (item.type) {
    case "doc":
      return {
        icon: KIND_ICON[item.doc.kind] ?? "P",
        color: topicColor(topicOf(item.doc)),
        title: item.doc.title,
        sub: item.doc.summary ?? "",
        meta: `${item.doc.reading_min} min`,
      };
    case "code":
      return {
        icon: "</>",
        color: item.doc ? topicColor(topicOf(item.doc)) : "var(--mut)",
        title: item.hit.text,
        sub: `${item.hit.filename ?? item.hit.language} · ${item.hit.title}`,
        meta: `line ${item.hit.line}`,
      };
    case "tag":
      return {
        icon: "#",
        color: topicColor(item.tag),
        title: `#${item.tag}`,
        sub: `${item.count} ${item.count === 1 ? "page" : "pages"}`,
        meta: "tag",
      };
    case "command":
      return { icon: "⌘", color: "var(--mut)", title: item.command.label, sub: item.command.sub ?? "", meta: item.command.keys ?? "" };
  }
}

function Preview({ item }: { item: PaletteItem | undefined }) {
  if (!item) return <div className="sp-prev" style={{ visibility: "hidden" }} />;
  let kind: string, title: string, color: string;
  let body: React.ReactNode = null;
  let facts: [string, string][] = [];
  switch (item.type) {
    case "doc":
      kind = KIND_LABEL[item.doc.kind] ?? "Page";
      title = item.doc.title;
      color = topicColor(topicOf(item.doc));
      // A title match is explained by the title; the summary says more than a fragment would.
      body = item.snippet && item.match !== "title" ? <Snippet text={item.snippet} /> : (item.doc.summary ?? (item.snippet && <Snippet text={item.snippet} />));
      facts = [
        ["Topic", topicOf(item.doc) || "—"],
        ["Read", `${item.doc.reading_min} min`],
      ];
      break;
    case "code":
      kind = "Code";
      title = item.hit.filename ?? item.hit.language;
      color = item.doc ? topicColor(topicOf(item.doc)) : "var(--mut)";
      body = <code className="sp-prev-code">{item.hit.text}</code>;
      facts = [
        ["In", item.hit.title],
        ["Line", String(item.hit.line)],
      ];
      break;
    case "tag":
      kind = "Tag";
      title = `#${item.tag}`;
      color = topicColor(item.tag);
      body = `${item.count} ${item.count === 1 ? "page carries" : "pages carry"} this tag.`;
      break;
    case "command":
      kind = "Command";
      title = item.command.label;
      color = "var(--mut)";
      body = item.command.sub;
      facts = item.command.keys ? [["Keys", item.command.keys]] : [];
      break;
  }
  return (
    <div className="sp-prev" style={{ "--c": color } as CSSProperties}>
      <div className="sp-prev-k">
        <i />
        {kind}
      </div>
      <div className="sp-prev-t">{title}</div>
      {body && <div className="sp-prev-snip">{body}</div>}
      {facts.length > 0 && (
        <div className="k-kv">
          {facts.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <b>{value}</b>
            </div>
          ))}
        </div>
      )}
      <div className="sp-prev-keys">
        <kbd>↵</kbd> open{item.type === "doc" || item.type === "code" ? <> · <kbd>⌘↵</kbd> new tab</> : null}
      </div>
    </div>
  );
}

/**
 * ⌘K (docs/redesign Search board): one box for pages, code, tags and commands,
 * and for the owner, questions. Titles and tags match as you type, in the
 * browser; full text, code and meaning arrive from the server a moment later,
 * and the tiers are fused into one ranked list per group.
 */
export default function SearchPalette() {
  const router = useRouter();
  const pathname = usePathname();
  const signedIn = useSignedIn();
  const run = useRunAction();
  const [state, dispatch] = useReducer(paletteReducer, CLOSED);
  const [index, setIndex] = useState<SearchIndex | null>(null);
  const [server, setServer] = useState<{ query: string; response: SearchResponse } | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [question, setQuestion] = useState<AskQuestion | null>(null);
  // The type-ahead runs in the keystroke handler, where it can be timed.
  const [ahead, setAhead] = useState<{ query: string; hits: TypeaheadHit[]; ms: number }>({ query: "", hits: [], ms: 0 });
  const inputRef = useRef<HTMLInputElement>(null);

  const query = state.query.trim();
  const scopes: Scope[] = signedIn ? ["all", "post", "wiki", "code", "cmd", "ask"] : ["all", "post", "wiki", "code", "cmd"];

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        dispatch({ type: "toggle" });
      }
    }
    const onOpen = () => dispatch({ type: "open" });
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-cmdk", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-cmdk", onOpen);
    };
  }, []);

  // Every open revalidates the index: a 304 unless something was published since.
  useEffect(() => {
    if (!state.open) return;
    setRecent(readRecentSearches());
    setQuestion(null);
    getSearchIndex().then(setIndex, () => undefined);
    inputRef.current?.focus();
  }, [state.open]);

  useEffect(() => {
    if (!state.open || !query || state.scope === "ask" || state.scope === "cmd") return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      searchSite(query, controller.signal).then(
        (response) => setServer({ query, response }),
        () => undefined,
      );
    }, SERVER_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [state.open, query, state.scope]);

  const documents = useMemo(() => index?.documents ?? [], [index]);
  const typeahead = useMemo(() => new TypeaheadIndex(documents.map((d) => ({ id: d.slug, title: d.title, tags: d.tags }))), [documents]);
  const tags = useMemo(() => tagCounts(documents), [documents]);
  const tagIndex = useMemo(() => new TypeaheadIndex(tags.map((t) => ({ id: t.tag, title: t.tag, tags: [] }))), [tags]);
  const commands = useMemo(
    () => paletteCommands({ signedIn, pathname, run, navigate: (href) => router.push(href) }),
    [signedIn, pathname, run, router],
  );
  const commandIndex = useMemo(
    () => new TypeaheadIndex(commands.map((c) => ({ id: c.id, title: c.label, tags: c.sub ? [c.sub] : [] }))),
    [commands],
  );

  const groups = useMemo(() => {
    const byId = new Map(commands.map((c) => [c.id, c]));
    const tagById = new Map(tags.map((t) => [t.tag, t]));
    const result = buildGroups({
      query,
      scope: state.scope,
      documents,
      // The index can arrive after a keystroke; then the hits are worked out here.
      typeahead: ahead.query === query ? ahead.hits : query ? typeahead.search(query) : [],
      tags: query ? tagIndex.search(query, 3).flatMap((hit) => tagById.get(hit.id) ?? []) : [],
      server: server?.query === query ? server.response : null,
      commands: query
        ? commandIndex.search(query).flatMap((hit) => byId.get(hit.id) ?? [])
        : commands.filter((c) => !c.typedOnly),
    });
    return result;
  }, [query, state.scope, documents, typeahead, ahead, tags, tagIndex, server, commands, commandIndex]);

  const items = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const selectedIndex = Math.min(state.selected, items.length - 1);
  const selected = items[selectedIndex];

  useEffect(() => {
    document.getElementById(`sp-opt-${selectedIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  function typeQuery(value: string) {
    dispatch({ type: "type", query: value });
    const q = value.trim();
    const started = performance.now();
    const hits = q ? typeahead.search(q) : [];
    setAhead({ query: q, hits, ms: performance.now() - started });
  }

  function close() {
    dispatch({ type: "close" });
  }

  function activate(item: PaletteItem, newTab = false) {
    if (item.type === "command") {
      close();
      item.command.run();
      return;
    }
    rememberSearch(state.query);
    const href =
      item.type === "doc" ? item.doc.href : item.type === "code" ? item.hit.href : `/writing?tag=${encodeURIComponent(item.tag)}`;
    close();
    if (newTab) window.open(href, "_blank", "noopener");
    else router.push(href);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    switch (e.key) {
      case "ArrowDown":
      case "ArrowUp":
        e.preventDefault();
        dispatch({ type: "move", by: e.key === "ArrowDown" ? 1 : -1, count: items.length });
        break;
      case "Enter":
        e.preventDefault();
        if (state.scope === "ask") {
          if (query) {
            setQuestion((q) => ({ id: (q?.id ?? 0) + 1, text: query }));
            typeQuery("");
          }
        } else if (selected) {
          activate(selected, e.metaKey || e.ctrlKey);
        }
        break;
      case "Tab":
        e.preventDefault();
        dispatch({ type: "cycle", scopes, by: e.shiftKey ? -1 : 1 });
        break;
      case "Escape":
        e.preventDefault();
        close();
        break;
      case "?":
        // An empty box and `?` switch to asking, the board's shortcut for it.
        if (!state.query && signedIn) {
          e.preventDefault();
          dispatch({ type: "scope", scope: "ask" });
        }
        break;
    }
  }

  if (!state.open) return null;

  const counts: Record<Scope, number | null> = {
    all: documents.length + (index?.code_blocks ?? 0) + commands.filter((c) => !c.typedOnly).length,
    post: documents.filter((d) => d.kind === "post").length,
    wiki: documents.filter((d) => d.kind === "wiki").length,
    code: index?.code_blocks ?? 0,
    cmd: commands.filter((c) => !c.typedOnly).length,
    ask: null,
  };
  const scopeLabel: Record<Scope, string> = { all: "All", post: "Posts", wiki: "Wiki", code: "Code", cmd: "Commands", ask: "✦ Ask" };
  const asking = state.scope === "ask";
  const countText = asking ? `answering from ${documents.length} pages` : `${items.length} results`;
  let position = -1;

  return (
    <div className="sp-veil" onMouseDown={close}>
      <div className="sp-pal" role="dialog" aria-modal="true" aria-label="Search" onMouseDown={(e) => e.stopPropagation()}>
        <div className="sp-in">
          <SearchIcon />
          <input
            ref={inputRef}
            value={state.query}
            onChange={(e) => typeQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={asking ? "Ask a question…" : "Search posts, wiki, code, commands…"}
            aria-label={asking ? "Ask a question" : "Search"}
            role="combobox"
            aria-expanded="true"
            aria-controls="sp-results"
            aria-activedescendant={!asking && selected ? `sp-opt-${selectedIndex}` : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          <span className="sp-ct">{countText}</span>
          <kbd>esc</kbd>
        </div>
        <div className="sp-scope" role="tablist" aria-label="Search in">
          {scopes.map((scope) => (
            <button
              key={scope}
              type="button"
              role="tab"
              aria-selected={state.scope === scope}
              className={`k-chip sm${state.scope === scope ? " on" : ""}`}
              style={{ "--c": scope === "ask" ? "var(--vio)" : "var(--fg)" } as CSSProperties}
              onClick={() => {
                dispatch({ type: "scope", scope });
                inputRef.current?.focus();
              }}
            >
              {scopeLabel[scope]}
              {counts[scope] !== null && <em>{counts[scope]}</em>}
            </button>
          ))}
        </div>

        {asking ? (
          <AskPanel question={question} hrefOf={(slug) => documents.find((d) => d.slug === slug)?.href} onClose={close} />
        ) : (
          <div className="sp-main">
            <ul id="sp-results" role="listbox" aria-label="Results">
              {!query && recent.length > 0 && (
                <>
                  <li role="presentation">
                    <span className="sp-grp">Recent</span>
                  </li>
                  <li role="presentation">
                    <div className="sp-recent">
                      {recent.map((r) => (
                        <button key={r} type="button" className="k-chip sm" onClick={() => typeQuery(r)}>
                          {r}
                        </button>
                      ))}
                    </div>
                  </li>
                </>
              )}
              {groups.map((group) => (
                <li key={group.key} role="presentation">
                  <span className="sp-grp">
                    {group.label} · {group.items.length}
                  </span>
                  <ul role="group" aria-label={group.label}>
                    {group.items.map((item) => {
                      position += 1;
                      const at = position;
                      const row = rowOf(item);
                      const [before, match, after] = marked(row.title, query);
                      const how = item.type === "doc" ? item.match : null;
                      return (
                        <li key={at} id={`sp-opt-${at}`} role="option" aria-selected={at === selectedIndex}>
                          <button
                            type="button"
                            tabIndex={-1}
                            className={`sp-opt${at === selectedIndex ? " sp-sel" : ""}`}
                            style={{ "--c": row.color } as CSSProperties}
                            onMouseMove={() => at !== selectedIndex && dispatch({ type: "select", index: at })}
                            onClick={(e) => activate(item, e.metaKey || e.ctrlKey)}
                          >
                            <span className="ic">{row.icon}</span>
                            <span className="tx">
                              <span className={item.type === "code" ? "sp-code" : undefined}>
                                {before}
                                {match && <mark>{match}</mark>}
                                {after}
                              </span>
                              {row.sub && <small>{row.sub}</small>}
                            </span>
                            {how && <span className={`k-pill${how === "meaning" ? " c" : ""}`} style={how === "meaning" ? ({ "--c": "var(--fnc)" } as CSSProperties) : undefined}>{how}</span>}
                            {row.meta && <small>{row.meta}</small>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
              {query && items.length === 0 && (
                <li role="presentation">
                  <div className="k-empty sp-none">
                    <h4>Nothing on that yet</h4>
                    <p>{signedIn ? "Try a broader word, or ask: the answer cites the closest paragraphs it can find." : "Try a broader word."}</p>
                    {signedIn && (
                      <button type="button" className="k-btn" style={{ color: "var(--vio)" }} onClick={() => dispatch({ type: "scope", scope: "ask" })}>
                        ✦ Ask instead
                      </button>
                    )}
                  </div>
                </li>
              )}
            </ul>
            <Preview item={selected} />
          </div>
        )}
        <div className="sp-hint">
          {!asking && (
            <span>
              <kbd>↑</kbd> <kbd>↓</kbd> move
            </span>
          )}
          <span>
            <kbd>↵</kbd> {asking ? "ask" : "open"}
          </span>
          <span>
            <kbd>⇥</kbd> scope
          </span>
          {signedIn && !asking && (
            <span>
              <kbd>?</kbd> ask
            </span>
          )}
          <span className="sp-ms">
            {query && !asking ? (ahead.ms < 1 ? "typed ahead in under 1 ms" : `typed ahead in ${Math.round(ahead.ms)} ms`) : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
