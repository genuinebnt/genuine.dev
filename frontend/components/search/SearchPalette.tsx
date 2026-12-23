"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from "react";
import { SuggestTopic } from "./SuggestTopic";
import { useLayer } from "../../hooks/useLayer";
import { closeTopLayer } from "../../lib/layerHistory";
import { usePhone } from "../../lib/phone";
import { getSearchIndex, searchSite, type SearchIndex, type SearchResponse } from "../../lib/api";
import { useSignedIn } from "../../lib/auth/useSignedIn";
import { runAction } from "../../lib/actions/registry";
import { hashResult, parseHashRequest, runTools, type ToolKind, type ToolResult } from "../../lib/tools";
import { showToast } from "../../lib/toast";
import { isEditor, paletteCommands } from "../../lib/search/commands";
import { headingCommands, readPageHeadings, type PageHeading } from "../../lib/search/headings";
import { fuzzyMatch, highlightRuns } from "../../lib/search/fuzzy";
import { parseIntent } from "../../lib/search/intent";
import {
  buildGroups,
  commandGroup,
  commandsFor,
  CLOSED,
  onlyTopic,
  paletteReducer,
  tagCounts,
  scopeCounts,
  scopeOfGroup,
  tallyText,
  type CountedScope,
  type PaletteGroup,
  topicHits,
  type Command,
  type PaletteItem,
  type GroupInput,
  type Scope,
} from "../../lib/search/palette";
import { useAgentInsights } from "../../lib/admin/useAgentInsights";
import { readRecentSearches, rememberSearch } from "../../lib/search/recent";
import { readPins, withPinToggled, writePins } from "../../lib/search/pins";
import { useSiteShape } from "../../lib/search/useSiteShape";
import { useSettingsFacts } from "../../lib/search/useSettingsFacts";
import { useLifecycleItems } from "../../lib/search/useLifecycleItems";
import { useWorkflowItems } from "../../lib/search/useWorkflowItems";
import { workflowCommands } from "../../lib/search/workflowCommands";
import { startWorkflow } from "../../lib/admin/workflowRun";
import { applyLifecycle, lifecycleCommands } from "../../lib/search/lifecycle";
import { useSavedPosts } from "../../lib/savedPosts";
import { frecency, readUsage, recordUse, topUsed, type UsageEntry } from "../../lib/search/usage";
import { TypeaheadIndex, type TypeaheadHit } from "../../lib/search/typeahead";
import { parseSnippet } from "../../lib/searchSnippet";
import { findTerms } from "../../lib/search/findInText";
import { readableSlug } from "../../lib/navigation";
import { deriveTopic, topicColor } from "../../lib/topic";
import { useRunAction } from "../../lib/useRunAction";
import { useAskPublish } from "../../hooks/useAskPublish";
import { useAiGate } from "../../lib/ai/useAiGate";
import { AskPanel, type AskQuestion } from "./AskPanel";
import { InlineAnswer, type InlineAsk } from "./InlineAnswer";
import { actionsFor, type AgentAction } from "../../lib/agent/actions";
import { useAssistantOn } from "../../lib/agent/available";
import { askAssistant } from "../../lib/agent/ask";
import { dockAvailable, openAssistant } from "../../lib/agent/dock";
import { sourcesOf } from "../../lib/agent/sources";
import { aiErrorMessage } from "../../lib/editor/aiErrorMessage";
import { KeyHint } from "../KeyHint";
import { usePaletteResize } from "../../hooks/usePaletteResize";
import EmptyState from "../ui/EmptyState";
import Sheet from "../ui/Sheet";
import TopicChip from "../ui/TopicChip";

/** Long enough to skip the keystrokes of a word being typed, short enough to feel live. */
const SERVER_DEBOUNCE_MS = 140;

const KIND_LABEL: Record<string, string> = { post: "Post", wiki: "Wiki", page: "Page" };
const KIND_ICON: Record<string, string> = { post: "P", wiki: "W", page: "□" };
const TOOL_ICON: Record<ToolKind, string> = { calc: "=", convert: "⇄", date: "◷", zone: "◷", base: "0x", colour: "", text: "Aa", encode: "{}" };
const TOOL_LABEL: Record<ToolKind, string> = { calc: "Calculator", convert: "Conversion", date: "Date", zone: "Time zone", base: "Number base", colour: "Colour", text: "Text", encode: "Encoding" };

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

/** Carries the typed words to the opened page, which marks them (see FindInPost). */
function withSearchMarks(href: string, typed: string): string {
  if (findTerms(typed).length === 0) return href;
  return `${href}${href.includes("?") ? "&" : "?"}hl=${encodeURIComponent(typed.trim())}`;
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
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

/** A command's label with the characters the query matched marked. */
function MarkedRuns({ text, at }: { text: string; at: number[] }) {
  return (
    <>
      {highlightRuns(text, at).map((run, i) => (run.hit ? <mark key={i}>{run.text}</mark> : run.text))}
    </>
  );
}

/** How much a command's past use lifts it above others that match the query as well. */
const FRECENCY_WEIGHT = 40;

/** What a row shows: icon, title, the line under it, the match pill and the meta at the end. */
/** What a row is pinned as, or null for a row that is not a place (an answer, a tool result, a heading, a publishing action). */
function pinIdOf(item: PaletteItem): string | null {
  if (item.type === "doc") return `doc:${item.doc.slug}`;
  if (item.type !== "command") return null;
  return ["ask", "change", "headings"].includes(item.command.section) ? null : `cmd:${item.command.id}`;
}

/** `keys` is what to press instead of the row, so a phone leaves it out; `meta` is a fact about it. */
function rowOf(item: PaletteItem): { icon: string; color: string; title: string; sub: string; meta?: string; keys?: string } {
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
      return { icon: "⌘", color: "var(--mut)", title: item.command.label, sub: item.command.sub ?? "", keys: item.command.keys };
    case "tool":
      return { icon: TOOL_ICON[item.tool.kind], color: "var(--acc)", title: item.tool.title, sub: item.tool.sub, keys: "↵ copy" };
  }
}

function Preview({ item, insertable }: { item: PaletteItem | undefined; insertable: boolean }) {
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
    case "tool":
      kind = TOOL_LABEL[item.tool.kind];
      title = item.tool.title;
      color = "var(--acc)";
      body = item.tool.sub;
      facts = item.tool.facts ?? [];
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
      <div className="sp-prev-keys k-hint">
        {item.type === "tool" ? (
          <>
            <KeyHint>↵</KeyHint> copy{insertable && <> · <KeyHint>⌘↵</KeyHint> insert into the post</>}
          </>
        ) : (
          <>
            <KeyHint>↵</KeyHint> open{item.type === "doc" || item.type === "code" ? <> · <KeyHint>⌘↵</KeyHint> new tab</> : null}
          </>
        )}
      </div>
    </div>
  );
}

/** What a group is and how much of it is here: "Posts · 5 of 11" opens the tab that lists the rest. */
function GroupHead({ group, onOpen }: { group: PaletteGroup; onOpen: (tab: CountedScope) => void }) {
  const tab = scopeOfGroup(group.key);
  if (group.found === undefined || tab === null) return <span className="sp-grp">{group.label} · {group.items.length}</span>;
  return (
    <button type="button" className="sp-grp" tabIndex={-1} onClick={() => onOpen(tab)}>
      {group.label} · {group.items.length} of {group.found}
    </button>
  );
}

/**
 * ⌘K (docs/redesign Search board): one box for pages, code, tags and commands,
 * and for the owner, questions. Titles and tags match as you type, in the
 * browser; full text, code and meaning arrive from the server a moment later,
 * and the tiers are fused into one ranked list per group.
 */
export default function SearchPalette({ openedByLauncher, onMounted }: { openedByLauncher: boolean; onMounted: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const signedIn = useSignedIn();
  const run = useRunAction();
  const [state, dispatch] = useReducer(paletteReducer, CLOSED, (closed) => (openedByLauncher ? paletteReducer(closed, { type: "open" }) : closed));
  const [index, setIndex] = useState<SearchIndex | null>(null);
  const [server, setServer] = useState<{ query: string; response: SearchResponse } | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [topicChoice, setTopicChoice] = useState<string | null>(null);
  // Read when the palette opens, with that moment, so ranking does not shift while it is open.
  const [usage, setUsage] = useState<{ entries: UsageEntry[]; now: number }>({ entries: [], now: 0 });
  const [pins, setPins] = useState<string[]>([]);
  // Read from the page when the palette opens, so the list matches what is on screen.
  const [headings, setHeadings] = useState<PageHeading[]>([]);
  const [question, setQuestion] = useState<AskQuestion | null>(null);
  // A question asked from the Ask row of All: its answer sits under that row, and the results stay below it.
  const [inline, setInline] = useState<InlineAsk | null>(null);
  const inlineRun = useRef<AbortController | null>(null);
  // The type-ahead runs in the keystroke handler, where it can be timed.
  const [ahead, setAhead] = useState<{ query: string; hits: TypeaheadHit[]; ms: number }>({ query: "", hits: [], ms: 0 });
  const inputRef = useRef<HTMLInputElement>(null);

  const intent = useMemo(() => parseIntent(state.query, new Date(), signedIn), [state.query, signedIn]);
  const query = intent.text;
  const editing = signedIn && isEditor(pathname);
  const insertable = editing;
  // Recomputed per keystroke: cheap, and the clock is read once per answer.
  const tools = useMemo(() => {
    if (!state.open || intent.commandsOnly) return null;
    return runTools(state.query, { now: new Date(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, uuid: () => crypto.randomUUID() });
  }, [state.open, state.query, intent.commandsOnly]);
  // Hashes are the one utility that waits (Web Crypto is asynchronous).
  const [hashed, setHashed] = useState<{ query: string; result: ToolResult } | null>(null);
  useEffect(() => {
    const request = state.open ? parseHashRequest(state.query.replace(/^\s*=/, "")) : null;
    if (!request) return;
    let current = true;
    void hashResult(request, (algorithm, data) => crypto.subtle.digest(algorithm, data)).then((result) => current && setHashed({ query: state.query, result }));
    return () => {
      current = false;
    };
  }, [state.open, state.query]);
  const toolAnswer = useMemo(() => {
    if (hashed && hashed.query === state.query) return { results: [hashed.result], forced: state.query.trimStart().startsWith("="), commandLike: true };
    return tools;
  }, [tools, hashed, state.query]);
  // A leading `>` is the commands scope typed from the keyboard.
  const scope: Scope = intent.commandsOnly ? "cmd" : state.scope;
  const askGate = useAiGate("agent", signedIn);
  const scopes: Scope[] = askGate.ready ? ["all", "post", "wiki", "code", "cmd", "ask"] : ["all", "post", "wiki", "code", "cmd"];
  // The Ask tab stays visible to the owner while AI can't answer, disabled with the reason.
  const tabs: Scope[] = signedIn ? [...scopes.filter((tab) => tab !== "ask"), "ask"] : scopes;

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
    onMounted();
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-cmdk", onOpen);
    };
  }, [onMounted]);

  // Every open revalidates the index: a 304 unless something was published since.
  useEffect(() => {
    if (!state.open) return;
    setRecent(readRecentSearches());
    setUsage({ entries: readUsage(), now: Date.now() });
    setPins(readPins());
    setQuestion(null);
    setHeadings(readableSlug(pathname) ? readPageHeadings() : []);
    getSearchIndex().then(setIndex, () => undefined);
  }, [state.open, pathname]);

  const phone = usePhone();
  // On a phone the sheet is the layer.
  useLayer(state.open && !phone, close);
  // Turning the phone swaps the sheet for the panel or back, which draws the field again.
  useEffect(() => {
    if (state.open) inputRef.current?.focus();
  }, [state.open, phone]);

  const { palette: paletteRef, chip: sizeChipRef, style: paletteStyle, startDrag, reset: resetSize, onKey: onResizeKey } = usePaletteResize();

  // Pages read are the palette's "Recent" before anything is typed, however the reader got there.
  useEffect(() => {
    const slug = readableSlug(pathname);
    if (slug) recordUse(`doc:${slug}`);
  }, [pathname]);

  useEffect(() => {
    if (!state.open || !query || scope === "ask" || scope === "cmd") return;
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
  }, [state.open, query, scope]);

  const documents = useMemo(() => index?.documents ?? [], [index]);
  const typeahead = useMemo(() => new TypeaheadIndex(documents.map((d) => ({ id: d.slug, title: d.title, tags: [...d.tags, ...(d.series ? [d.series] : []), ...(d.headings ?? [])] }))), [documents]);
  const tags = useMemo(() => tagCounts(documents), [documents]);
  const tagIndex = useMemo(() => new TypeaheadIndex(tags.map((t) => ({ id: t.tag, title: t.tag, tags: [] }))), [tags]);
  const topics = useMemo(() => [...new Set(documents.map(topicOf).filter(Boolean))].sort(), [documents]);
  const assistantOn = useAssistantOn();
  const nextUp = useAgentInsights("palette", undefined, signedIn && state.open);
  const { navigation, summary } = useSiteShape(state.open);
  const settingsFacts = useSettingsFacts(state.open, signedIn);
  const saved = useSavedPosts();
  const agent = useMemo(
    () => (signedIn && assistantOn ? { actions: actionsFor(pathname), open: (action: AgentAction) => openAssistant(action.ask ? { draft: action.prompt } : { prompt: action.prompt }) } : null),
    [signedIn, assistantOn, pathname],
  );
  const commands = useMemo(
    () => [
      ...paletteCommands({ signedIn, pathname, topics, run, navigate: (href) => router.push(href), agent, navigation, summary, saved, settingsFacts }),
      ...headingCommands(headings),
    ],
    [signedIn, pathname, topics, run, router, headings, agent, navigation, summary, saved, settingsFacts],
  );
  const commandIndex = useMemo(
    () => new TypeaheadIndex(commands.map((c) => ({ id: c.id, title: c.label, tags: [c.sub ?? "", ...(c.keywords ?? [])].filter(Boolean) }))),
    [commands],
  );

  /** Commands the query finds, best first: fuzzy on the label, then its keywords, then typos; past use breaks ties. */
  const found = useMemo(() => {
    const { entries, now } = usage;
    const byId = new Map(entries.map((u) => [u.id, u]));
    const lift = (id: string) => frecency(byId.get(`cmd:${id}`), now) * FRECENCY_WEIGHT;
    // `/` and `@` list their whole family, including the commands that otherwise wait for a search.
    const pool = commandsFor(commands, intent.commandFilter);
    if (!query) return { commands: intent.commandFilter ? pool : pool.filter((c) => !c.typedOnly), marks: new Map<string, number[]>() };
    const marks = new Map<string, number[]>();
    const scored = new Map<string, number>();
    for (const command of pool) {
      const byLabel = fuzzyMatch(query, command.label);
      const byWords = byLabel ?? fuzzyMatch(query, [command.sub ?? "", ...(command.keywords ?? [])].join(" "));
      if (!byWords) continue;
      if (byLabel) marks.set(command.id, byLabel.at);
      scored.set(command.id, byWords.score - (byLabel ? 0 : 400) + lift(command.id));
    }
    const byCommandId = new Map(pool.map((c) => [c.id, c]));
    for (const hit of commandIndex.search(query)) if (!scored.has(hit.id) && byCommandId.has(hit.id)) scored.set(hit.id, hit.score);
    const ranked = [...scored].sort(([, a], [, b]) => b - a).flatMap(([id]) => byCommandId.get(id) ?? []);
    return { commands: ranked, marks };
  }, [query, commands, commandIndex, usage, intent.commandFilter]);
  // What is typed can always be asked instead (board 16): the first row of All, for the owner, while the assistant can answer.
  // When it can't answer, the row is still there and says why, so a press is never silent: it opens Settings → AI.
  // "What should I do next?": the engine's top findings, offered while nothing is typed (board 38 N).
  const nextRows = useMemo<Command[]>(() => {
    if (query || scope !== "all" || nextUp.state.mode !== "agent") return [];
    return nextUp.state.data.insights.flatMap((insight): Command[] => {
      const action = insight.action;
      if (!action) return [];
      return [
        {
          id: `insight-${insight.key}`,
          section: "next",
          label: insight.headline,
          sub: action.label,
          run: () => {
            void nextUp.answer(insight, "acted");
            router.push(action.href);
          },
        },
      ];
    });
  }, [query, scope, nextUp, router]);
  const askRow: Command[] = useMemo(() => {
    if (!query || (scope !== "all" && !intent.ask) || !signedIn || askGate.state === "checking") return [];
    if (askGate.ready) return [{ id: "ask-query", section: "ask", label: `Ask: ${query}`, run: () => undefined }];
    return [{ id: "ask-off", section: "ask", label: `Ask: ${query}`, sub: `${askGate.reason ?? "The assistant can't answer right now."} Press to open Settings → AI.`, run: () => undefined }];
  }, [query, scope, intent.ask, signedIn, askGate.ready, askGate.state, askGate.reason]);

  // "publish …", "unpublish …", "schedule … friday 9am": the documents the verb applies to, above the search results.
  const lifecycleItems = useLifecycleItems(state.open && !!intent.lifecycle);
  const askPublish = useAskPublish();
  const workflowItems = useWorkflowItems(state.open && !!intent.run);
  const workflowRows = useMemo(() => (intent.run ? workflowCommands(intent.run.text, workflowItems, (name) => void startWorkflow(name)) : []), [intent.run, workflowItems]);
  const lifecycleRows = useMemo(
    () => (intent.lifecycle ? lifecycleCommands(intent.lifecycle, lifecycleItems, new Date(), (item, next, at) => void applyLifecycle(item, next, at, askPublish)) : []),
    [intent.lifecycle, lifecycleItems, askPublish],
  );

  const groupInput = useMemo<GroupInput>(() => {
    const tagById = new Map(tags.map((t) => [t.tag, t]));
    const { entries, now } = usage;
    return {
      query,
      scope,
      filter: { kind: intent.kind, tag: intent.tag, since: intent.since },
      recentDocs: topUsed(entries, "doc:", now, 4).map((id) => id.slice(4)),
      recentCommands: topUsed(entries, "cmd:", now, 3).map((id) => id.slice(4)),
      pinned: pins,
      pinnable: commands,
      documents,
      // The index can arrive after a keystroke; then the hits are worked out here.
      typeahead: ahead.query === query ? ahead.hits : query ? typeahead.search(query) : [],
      tags: query ? tagIndex.search(query, 3).flatMap((hit) => tagById.get(hit.id) ?? []) : [],
      server: server?.query === query ? server.response : null,
      commands: [...askRow, ...nextRows, ...lifecycleRows, ...workflowRows, ...found.commands],
      tools: scope === "all" ? toolAnswer : null,
    };
  }, [query, scope, intent, usage, pins, commands, documents, typeahead, ahead, tags, tagIndex, server, found, askRow, nextRows, lifecycleRows, workflowRows, toolAnswer]);
  // `!` is a question, not a search: the Ask row alone.
  const allGroups = useMemo(() => (intent.ask ? commandGroup("cmd-ask", "Ask", askRow) : buildGroups(groupInput)), [intent.ask, askRow, groupInput]);
  // What each tab would list for the words typed; with nothing typed there is nothing to count.
  const typed = state.query.trim() !== "";
  const counts = useMemo(() => (typed && !intent.ask ? scopeCounts({ ...groupInput, tools: toolAnswer }) : null), [typed, intent.ask, groupInput, toolAnswer]);

  // The topic row (board 42, M451): under a typed query, the topics the results belong to; a chosen one narrows the list to its documents.
  const topicHitList = useMemo(() => (query ? topicHits(allGroups, topicOf) : []), [query, allGroups]);
  const activeTopic = topicChoice && topicHitList.some((hit) => hit.topic === topicChoice) ? topicChoice : null;
  const groups = useMemo(() => (activeTopic ? onlyTopic(allGroups, activeTopic, topicOf) : allGroups), [allGroups, activeTopic]);
  const items = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const selectedIndex = Math.min(state.selected, items.length - 1);
  const selected = items[selectedIndex];

  useEffect(() => {
    document.getElementById(`sp-opt-${selectedIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  function typeQuery(value: string) {
    dispatch({ type: "type", query: value });
    const q = parseIntent(value).text;
    const started = performance.now();
    const hits = q ? typeahead.search(q) : [];
    setAhead({ query: q, hits, ms: performance.now() - started });
  }

  function close() {
    inlineRun.current?.abort();
    setInline(null);
    setTopicChoice(null);
    dispatch({ type: "close" });
  }

  /** Asks the assistant what was typed and shows the answer under the Ask row, with the pages it used as sources. */
  function askInline(text: string) {
    const asked = text.trim();
    if (!asked || (inline?.phase === "asking" && inline.query === asked)) return;
    inlineRun.current?.abort();
    const run = new AbortController();
    inlineRun.current = run;
    const id = (inline?.id ?? 0) + 1;
    setInline({ id, query: asked, phase: "asking" });
    const open = window.__getEditorDoc?.();
    askAssistant(asked, { thread: null, context: open ? { text: `Title: ${open.title}\n\n${open.body}`, outside: open.outside } : undefined, signal: run.signal })
      .then((answer) => {
        if (run.signal.aborted) return;
        const pages = documents.map((doc) => ({ title: doc.title, href: doc.href }));
        setInline({ id, query: asked, phase: "done", text: answer.text, thread: answer.thread, sources: sourcesOf(answer.text, pages) });
      })
      .catch((error: unknown) => {
        if (run.signal.aborted) return;
        setInline({ id, query: asked, phase: "failed", error: aiErrorMessage(error) });
      });
  }

  /** The answer shown for what is typed now: typing something else puts it away. */
  const askedText = intent.ask ? intent.text : state.query.trim();
  const inlineShown = inline && inline.query === askedText && (scope === "all" || intent.ask) ? inline : null;
  const panelThread = inlineShown?.phase === "done" && inlineShown.thread && dockAvailable(pathname) ? inlineShown.thread : null;
  function openInPanel() {
    if (!panelThread) return;
    close();
    openAssistant({ thread: panelThread });
  }

  function activate(item: PaletteItem, newTab = false) {
    if (item.type === "tool") {
      rememberSearch(state.query);
      close();
      // ⌘↵ writes the answer into the post being edited; anywhere else it is just copied.
      if (newTab && insertable) runAction("editor.insertMarkdown", { source: item.tool.copy });
      else {
        const shown = item.tool.copy.length > 60 ? `${item.tool.copy.slice(0, 60)}…` : item.tool.copy;
        navigator.clipboard.writeText(item.tool.copy).then(
          () => showToast({ text: "Copied", detail: shown }),
          () => showToast({ tone: "error", text: "Could not copy", detail: "The browser blocked clipboard access." }),
        );
      }
      return;
    }
    if (item.type === "command" && item.command.id === "ask-off") {
      void closeTopLayer().then(() => router.push("/admin/settings/ai"));
      return;
    }
    if (item.type === "command" && item.command.section === "ask") {
      // Asking stays in the palette: the answer arrives under the Ask row, and ✦ Ask is still one ⇥ away for a conversation.
      askInline(askedText);
      return;
    }
    if (item.type === "command") {
      recordUse(`cmd:${item.command.id}`);
      // Commands navigate; the palette's history entry is gone first so the page it opens is not the one popped.
      void closeTopLayer().then(() => item.command.run());
      return;
    }
    rememberSearch(state.query);
    if (item.type === "doc") recordUse(`doc:${item.doc.slug}`);
    const href =
      item.type === "doc" ? withSearchMarks(item.doc.href, state.query) : item.type === "code" ? item.hit.href : `/writing?tag=${encodeURIComponent(item.tag)}`;
    if (newTab) {
      close();
      window.open(href, "_blank", "noopener");
    } else void closeTopLayer().then(() => router.push(href));
  }

  /** Pins or unpins the place a row opens. */
  function togglePin(id: string) {
    const next = withPinToggled(pins, id);
    setPins(next);
    writePins(next);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (onResizeKey(e)) {
      e.preventDefault();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d" && selected && pinIdOf(selected)) {
      e.preventDefault();
      togglePin(pinIdOf(selected) as string);
      return;
    }
    switch (e.key) {
      case "ArrowDown":
      case "ArrowUp":
        e.preventDefault();
        dispatch({ type: "move", by: e.key === "ArrowDown" ? 1 : -1, count: items.length });
        break;
      case "Enter":
        e.preventDefault();
        if (scope === "ask") {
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
        // With an answer showing, ⇥ carries it to the panel (board 20); otherwise it moves between scopes.
        if (panelThread && !e.shiftKey) openInPanel();
        else dispatch({ type: "cycle", scopes, by: e.shiftKey ? -1 : 1 });
        break;
      case "Escape":
        e.preventDefault();
        close();
        break;
      case "?":
        // An empty box and `?` switch to asking, the board's shortcut for it.
        if (!state.query && askGate.ready) {
          e.preventDefault();
          dispatch({ type: "scope", scope: "ask" });
        }
        break;
    }
  }

  if (!state.open && !phone) return null;

  const scopeLabel: Record<Scope, string> = { all: "All", post: "Posts", wiki: "Wiki", code: "Code", cmd: "Commands", ask: "✦ Ask" };
  const asking = scope === "ask";
  const total = activeTopic || asking || !counts ? { count: items.length, more: false } : counts[scope];
  const countText = asking ? `answering from ${documents.length} pages` : typed ? `${tallyText(total)} ${total.count === 1 ? "result" : "results"}` : null;
  let position = -1;

  const field = (
    <div className="sp-in">
      <SearchIcon />
      <input {...fieldProps("search")}
        ref={inputRef}
        value={state.query}
        onChange={(e) => typeQuery(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={asking ? "Ask a question…" : phone ? "Search or calculate…" : "Search, calculate, convert, dates, colours…"}
        aria-label={asking ? "Ask a question" : "Search"}
        role="combobox"
        aria-expanded="true"
        aria-controls="sp-results"
        aria-activedescendant={!asking && selected ? `sp-opt-${selectedIndex}` : undefined}
      />
      {countText && <span className="sp-ct">{countText}</span>}
      <button type="button" className="sp-x" aria-label="Close search" onClick={close}>
        <KeyHint>esc</KeyHint>
        <CloseIcon />
      </button>
    </div>
  );
  const results = (
    <>
      <div className="sp-scope" role="tablist" aria-label="Search in">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={scope === tab}
            data-tip={tab === "ask" ? (askGate.reason ?? undefined) : undefined}
            className={`k-chip sm${scope === tab ? " on" : ""}${tab === "ask" && !askGate.ready ? " off" : ""}`}
            style={{ "--c": tab === "ask" ? "var(--vio)" : "var(--fg)" } as CSSProperties}
            onClick={() => {
              dispatch({ type: "scope", scope: tab });
              inputRef.current?.focus();
            }}
          >
            {scopeLabel[tab]}
            {counts && tab !== "ask" && <em>{tallyText(counts[tab])}</em>}
          </button>
        ))}
      </div>
      {!asking && (scope === "all" || scope === "post" || scope === "wiki") && topicHitList.length > 0 && (
        <div className="sp-topics" role="group" aria-label="Topic">
          <span className="sp-tl">Topic</span>
          <TopicChip label="All" color="var(--fg)" selected={activeTopic === null} onClick={() => setTopicChoice(null)} />
          {topicHitList.map(({ topic }) => (
            <TopicChip
              key={topic}
              label={topic.charAt(0).toUpperCase() + topic.slice(1)}
              color={topicColor(topic)}
              selected={activeTopic === topic}
              onClick={() => setTopicChoice(activeTopic === topic ? null : topic)}
            />
          ))}
        </div>
      )}
      {intent.reading.length > 0 && !(intent.tag && toolAnswer) && (
        <p className="sp-reading">
          Read as <b>{intent.reading.join(" · ")}</b>
          {query && <> about “{query}”</>}
        </p>
      )}

      {asking && !askGate.ready ? (
        <EmptyState
          className="sp-none"
          title={askGate.state === "checking" ? "Checking the assistant…" : "The assistant can't answer yet"}
          text={askGate.reason ?? "One moment."}
          action={
            askGate.state === "checking" ? undefined : (
              <Link
                className="k-btn"
                href="/admin/settings/ai"
                onClick={(event) => {
                  event.preventDefault();
                  void closeTopLayer().then(() => router.push("/admin/settings/ai"));
                }}
              >
                Open Settings → AI
              </Link>
            )
          }
        />
      ) : asking ? (
        <AskPanel question={question} onClose={close} />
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
                <GroupHead group={group} onOpen={(tab) => dispatch({ type: "scope", scope: tab })} />
                <ul role="group" aria-label={group.label}>
                  {group.items.map((item) => {
                    position += 1;
                    const at = position;
                    const row = rowOf(item);
                    // A phone has no room beside the title, so the row's fact leads the line under it.
                    const below = phone ? [row.meta, row.sub].filter(Boolean).join(" · ") : row.sub;
                    const aside = phone ? null : (row.meta ?? row.keys);
                    const [before, match, after] = marked(row.title, query);
                    const commandMarks = item.type === "command" ? found.marks.get(item.command.id) : undefined;
                    const how = item.type === "doc" ? item.match : null;
                    const pinId = pinIdOf(item);
                    const isPinned = pinId !== null && pins.includes(pinId);
                    return (
                      <li key={at} id={`sp-opt-${at}`} role="option" aria-selected={at === selectedIndex} className={pinId ? "sp-pinnable" : undefined}>
                        <button
                          type="button"
                          tabIndex={-1}
                          className={`sp-opt${at === selectedIndex ? " sp-sel" : ""}`}
                          style={{ "--c": row.color } as CSSProperties}
                          onMouseMove={() => at !== selectedIndex && dispatch({ type: "select", index: at })}
                          onClick={(e) => activate(item, e.metaKey || e.ctrlKey)}
                        >
                          {item.type === "tool" && item.tool.swatch ? <span className="ic tl-swatch" style={{ "--sw": item.tool.swatch } as CSSProperties} /> : <span className="ic">{row.icon}</span>}
                          <span className="tx">
                            <span className={item.type === "code" ? "sp-code" : undefined}>
                              {commandMarks ? (
                                <MarkedRuns text={row.title} at={commandMarks} />
                              ) : (
                                <>
                                  {before}
                                  {match && <mark>{match}</mark>}
                                  {after}
                                </>
                              )}
                            </span>
                            {below && <small>{below}</small>}
                          </span>
                          {how && !phone && <span className={`k-pill${how === "meaning" ? " c" : ""}`} style={how === "meaning" ? ({ "--c": "var(--fnc)" } as CSSProperties) : undefined}>{how}</span>}
                          {aside && <small>{aside}</small>}
                        </button>
                        {pinId && (
                          <button
                            type="button"
                            tabIndex={-1}
                            className={`sp-pin${isPinned ? " on" : ""}`}
                            aria-pressed={isPinned}
                            aria-label={isPinned ? `Unpin ${row.title}` : `Pin ${row.title}`}
                            data-tip={isPinned ? "Unpin" : "Pin to the top"}
                            onClick={() => togglePin(pinId)}
                          >
                            <svg viewBox="0 0 16 16" fill={isPinned ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
                              <path d="M8 1.6l1.9 4.1 4.5.5-3.3 3.1.9 4.4L8 11.4l-4 2.3.9-4.4L1.6 6.2l4.5-.5z" />
                            </svg>
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {group.key === "cmd-ask" && inlineShown && (
                  <InlineAnswer
                    ask={inlineShown}
                    onOpenPanel={panelThread ? openInPanel : null}
                    onOpen={(href) => {
                      void closeTopLayer().then(() => router.push(href));
                    }}
                  />
                )}
              </li>
            ))}
            {server?.query === query && server.response.close_matches && items.length > 0 && (
              <li role="presentation">
                <small className="sp-close">No exact match for “{query}”. Showing close ones.</small>
              </li>
            )}
            {query && items.length === 0 && (
              <li role="presentation">
                <EmptyState
                  className="sp-none"
                  title="Nothing on that yet"
                  text={askGate.ready ? "Try a broader word, or ask: the assistant searches your posts to answer." : "Try a broader word."}
                  action={
                    <div style={{ display: "flex", gap: 8 }}>
                      {askGate.ready && (
                        <button type="button" className="k-btn" style={{ color: "var(--vio)" }} onClick={() => dispatch({ type: "scope", scope: "ask" })}>
                          ✦ Ask instead
                        </button>
                      )}
                      <SuggestTopic query={query} />
                    </div>
                  }
                />
              </li>
            )}
          </ul>
          <Preview item={selected} insertable={insertable} />
        </div>
      )}
      <div className="sp-hint">
        {!asking && (
          <KeyHint as="span">
            <KeyHint>↑</KeyHint> <KeyHint>↓</KeyHint> move
          </KeyHint>
        )}
        <KeyHint as="span">
          <KeyHint>↵</KeyHint> {asking ? "ask" : "open"}
        </KeyHint>
        {!asking && (
          <KeyHint as="span">
            <KeyHint>⌘D</KeyHint> pin
          </KeyHint>
        )}
        <KeyHint as="span">
          <KeyHint>⇥</KeyHint> {panelThread && !asking ? "open in panel" : "scope"}
        </KeyHint>
        {!asking && (
          <KeyHint as="span">
            <KeyHint>&gt;</KeyHint> commands · <KeyHint>#</KeyHint> tag · <KeyHint>@</KeyHint> series{signedIn && <> · <KeyHint>/</KeyHint> settings</>} · <KeyHint>=</KeyHint> tools
          </KeyHint>
        )}
        {signedIn && !asking && (
          <KeyHint as="span">
            <KeyHint>?</KeyHint> <KeyHint>!</KeyHint> ask
          </KeyHint>
        )}
        <span className="sp-ms">
          {query && !asking ? (ahead.ms < 1 ? "typed ahead in under 1 ms" : `typed ahead in ${Math.round(ahead.ms)} ms`) : ""}
        </span>
      </div>
    </>
  );
  if (phone) {
    return (
      <Sheet open={state.open} onClose={close} title="Search" head={field} className="sp-sheet">
        {results}
      </Sheet>
    );
  }
  return (
    <div ref={leaveMotion} className="sp-veil" onMouseDown={close}>
      <div ref={paletteRef} className="sp-pal" style={paletteStyle} role="dialog" aria-modal="true" aria-label="Search" onMouseDown={(e) => e.stopPropagation()}>
        {field}
        {results}
        {(["w", "e", "s", "sw", "se"] as const).map((edge) => (
          <span key={edge} className={`sp-rz ${edge}`} data-edge={edge} aria-hidden="true" onPointerDown={startDrag} onDoubleClick={resetSize} />
        ))}
        <span ref={sizeChipRef} className="sp-size" aria-hidden="true" />
      </div>
    </div>
  );
}
