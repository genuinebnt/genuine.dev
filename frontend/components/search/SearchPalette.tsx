"use client";

import { copyWithToast } from "../../lib/copyCheck";
import { leaveMotion } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from "react";
import { FestivalLayer } from "../FestivalLayer";
import { SearchRide } from "./SearchRide";
import { SuggestTopic } from "./SuggestTopic";
import { useLayer } from "../../hooks/useLayer";
import { closeTopLayer } from "../../lib/layerHistory";
import { usePhone } from "../../lib/phone";
import { getSearchIndex, searchSite, type SearchIndex, type SearchResponse } from "../../lib/api";
import { useSignedIn } from "../../lib/auth/useSignedIn";
import { actionCommands, runAction } from "../../lib/actions/registry";
import { hashResult, parseHashRequest, runTools, type ToolResult } from "../../lib/tools";
import { showToast } from "../../lib/toast";
import { isEditor, paletteCommands } from "../../lib/search/commands";
import { headingCommands, readPageHeadings, type PageHeading } from "../../lib/search/headings";
import { fuzzyMatch } from "../../lib/search/fuzzy";
import { parseIntent, plainIntent } from "../../lib/search/intent";
import {
  buildGroups,
  commandsFor,
  CLOSED,
  onlyTopic,
  paletteReducer,
  tagCounts,
  scopeCounts,
  tallyText,
  topicHits,
  type Command,
  type PaletteItem,
  type GroupInput,
  type ResultScope,
  type Scope,
} from "../../lib/search/palette";
import { useAgentInsights } from "../../lib/admin/useAgentInsights";
import { readRecentSearches, rememberSearch } from "../../lib/search/recent";
import { readPins, withPinToggled, writePins } from "../../lib/search/pins";
import { mainAction, matchingActions, pinIdOf, pressed, rowActions, talkActions, type RowAction, type RowActionId } from "../../lib/search/rowActions";
import { CARD_NAMES, type PaletteCard } from "../../lib/search/cards";
import { usePaletteCards } from "../../lib/search/usePaletteCards";
import { useAskConversation, type AskAbout } from "../../lib/search/useAskConversation";
import { useEarlierChats } from "../../lib/search/useEarlierChats";
import { useKeptRow } from "../../lib/search/useKeptRow";
import { lookingAt, openOn, pageKind } from "../../lib/agent/looking";
import { titleOf } from "../../lib/agent/fromAnswer";
import { adminList, adminSave } from "../../lib/admin/client";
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
import { findTerms } from "../../lib/search/findInText";
import { OPEN_NOTIFICATIONS_EVENT, readableSlug } from "../../lib/navigation";
import { topicColor } from "../../lib/topic";
import { useRunAction } from "../../lib/useRunAction";
import { useAskPublish } from "../../hooks/useAskPublish";
import { useAiGate } from "../../lib/ai/useAiGate";
import { ActionPanel, ActionRows, Keys } from "./ActionPanel";
import { Icon } from "./icons";
import { capitalised, GroupHead, PaletteRow, rowText, topicOf } from "./PaletteRow";
import { PaletteCards } from "./PaletteCards";
import { Preview } from "./Preview";
import ScheduleForm from "./ScheduleForm";
import { actionsFor, type AgentAction } from "../../lib/agent/actions";
import { useAssistantOn } from "../../lib/agent/available";
import { useReading } from "../../lib/agent/finished/open";
import { handToAssistant, openAssistant } from "../../lib/agent/dock";
import { resumeReading } from "../../lib/resumeReading";
import { KeyHint } from "../KeyHint";
import { usePaletteResize } from "../../hooks/usePaletteResize";
import EmptyState from "../ui/EmptyState";
import Sheet from "../ui/Sheet";
import { Scrim } from "../ui/Scrim";

const loadAskPanel = () => import("./AskPanel").then((module) => module.AskPanel);
/** The owner's answers, which a reader's ⌘K never shows; loaded with the question box, before there is an answer. */
const AskPanel = dynamic(loadAskPanel, { ssr: false });

/** Long enough to skip the keystrokes of a word being typed, short enough to feel live. */
const SERVER_DEBOUNCE_MS = 140;

/** Carries the typed words to the opened page, which marks them (see FindInPost). */
function withSearchMarks(href: string, typed: string): string {
  if (findTerms(typed).length === 0) return href;
  return `${href}${href.includes("?") ? "&" : "?"}hl=${encodeURIComponent(typed.trim())}`;
}

const SCOPE_LABEL: Record<ResultScope, string> = { all: "All", post: "Posts", wiki: "Wiki", code: "Code", cmd: "Commands" };
const RESULT_TABS: ResultScope[] = ["all", "post", "wiki", "code", "cmd"];

/** How much a command's past use lifts it above others that match the query as well. */
const FRECENCY_WEIGHT = 40;

const pageAddress = (href: string) => new URL(href, window.location.origin).href;

/**
 * ⌘K (docs/redesign/Refresh54-Palette-one-window.html): one box for pages, code, tags and commands. Titles and tags match as you
 * type, in the browser; full text, code and meaning arrive from the server a moment later and are listed below, so no row moves
 * once it is shown. A second ⌘K lists what can be done with the selected row, and the owner's ⇥ asks the assistant in the same window.
 */
export default function SearchPalette({
  openedByLauncher,
  typedEarly,
  onListening,
}: {
  openedByLauncher: boolean;
  /** What was typed after ⌘K while this script was on its way; empty the second time it is asked. */
  typedEarly: () => string;
  onListening: (listening: boolean) => void;
}) {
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
  const talk = useAskConversation();
  // A question on its way: sent once the site has said the assistant can answer and any answer in progress is in.
  const [waiting, setWaiting] = useState<string | null>(null);
  // The type-ahead runs in the keystroke handler, where it can be timed.
  const [ahead, setAhead] = useState<{ query: string; hits: TypeaheadHit[]; ms: number; /** Typed before the titles had arrived. */ early: boolean }>({ query: "", hits: [], ms: 0, early: false });
  const inputRef = useRef<HTMLInputElement>(null);
  // How far ↑ has gone back through the past searches; null while the words are the reader's own.
  const [back, setBack] = useState<number | null>(null);
  // The row "Ask AI about it" was chosen for; null asks about the page behind the palette.
  // The card ← and → have gone to; null while a row is the selected one.
  const [cardAt, setCardAt] = useState<number | null>(null);
  const [askedRow, setAskedRow] = useState<AskAbout | null>(null);
  const [pageLeftOut, setPageLeftOut] = useState(false);

  const asking = state.scope === "ask";
  const intent = useMemo(() => (asking ? plainIntent(state.query) : parseIntent(state.query, new Date(), signedIn)), [asking, state.query, signedIn]);
  const query = intent.text;
  const editing = signedIn && isEditor(pathname);
  const insertable = editing;
  // Recomputed per keystroke: cheap, and the clock is read once per answer.
  const tools = useMemo(() => {
    if (!state.open || asking || intent.commandsOnly) return null;
    return runTools(state.query, { now: new Date(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, uuid: () => crypto.randomUUID() });
  }, [state.open, asking, state.query, intent.commandsOnly]);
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
  useEffect(() => void (asking && loadAskPanel()), [asking]);

  useLayoutEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (pressed("⌘K", e)) {
        e.preventDefault();
        dispatch({ type: "toggle" });
      }
    }
    const onOpen = () => dispatch({ type: "open" });
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-cmdk", onOpen);
    onListening(true);
    const early = typedEarly();
    if (early) dispatch({ type: "type", query: early });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-cmdk", onOpen);
      onListening(false);
    };
  }, [onListening, typedEarly]);

  const { reset: endTalk, putAway, send: sendQuestion, sending, active: talking } = talk;
  // The assistant's words half typed when the palette closed, and whether they were for the conversation or for a new one.
  const halfTyped = useRef({ words: "", inTalk: false });
  useEffect(() => {
    // Words that wait for the conversation are not lost while only the list is on screen.
    if (state.open && asking && (state.query || halfTyped.current.inTalk === talking)) halfTyped.current = { words: state.query, inTalk: talking };
  }, [state.open, asking, state.query, talking]);

  // Closing puts the conversation away as it is. The next question starts another, unless the owner goes on with this one.
  useEffect(() => {
    if (state.open) return;
    putAway();
    setWaiting(null);
    setTopicChoice(null);
    setBack(null);
    setCardAt(null);
    setAskedRow(null);
    setPageLeftOut(false);
  }, [state.open, putAway]);

  // What a question is about besides its words, shown as a chip in the bar that can be taken off.
  const here = index?.documents.find(({ slug }) => slug === readableSlug(pathname))?.title;
  const about = useMemo<AskAbout | null>(() => {
    if (askedRow) return askedRow;
    const kind = pageKind(pathname);
    if (pageLeftOut) return null;
    const label = kind === "editor" ? "This draft" : pathname.startsWith("/writing/") && kind === "reader" ? "This post" : "This page";
    return { label, sentence: lookingAt(pathname, here, "").sentence, open: openOn(pathname), page: true };
  }, [askedRow, pageLeftOut, pathname, here]);

  useEffect(() => {
    if (!waiting || !asking || !askGate.ready || sending) return;
    setWaiting(null);
    void sendQuestion(waiting, { about });
  }, [waiting, asking, askGate.ready, sending, sendQuestion, about]);

  // The titles come with the palette's script, while the page is idle, so the first search of a visit has them from its first letter.
  useEffect(() => {
    if (!openedByLauncher) getSearchIndex().then(setIndex, () => undefined);
  }, [openedByLauncher]);

  // Every open revalidates the index: a 304 unless something was published since.
  useEffect(() => {
    if (!state.open) return;
    setRecent(readRecentSearches());
    setUsage({ entries: readUsage(), now: Date.now() });
    setPins(readPins());
    setHeadings(readableSlug(pathname) ? readPageHeadings() : []);
    getSearchIndex().then(setIndex, () => undefined);
  }, [state.open, pathname]);

  const phone = usePhone();
  // On a phone the sheet is the layer.
  useLayer(state.open && !phone, close);
  // Turning the phone swaps the sheet for the panel or back, which draws the field again. Before the paint, so a
  // key pressed as the box appears lands in it.
  useLayoutEffect(() => {
    if (state.open) inputRef.current?.focus();
  }, [state.open, phone]);

  // "Try again" and an answered change take the focus with them when they go. A phone is left alone: focus there raises the keyboard.
  const asked = talk.turns.length;
  const changesWaiting = talk.waiting.length;
  useEffect(() => {
    if (state.open && !phone) inputRef.current?.focus();
  }, [asked, changesWaiting, state.open, phone]);

  // A post read with its changes in it lies over the page, so the palette makes way.
  const readingPost = useReading() !== null;
  useEffect(() => {
    if (readingPost) dispatch({ type: "close" });
  }, [readingPost]);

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
  const nextUp = useAgentInsights("palette", { enabled: signedIn && state.open && asking });
  const { navigation, summary } = useSiteShape(state.open);
  const { cards, hidden: hiddenCards, toggle: toggleCard } = usePaletteCards(state.open, signedIn, documents);
  const settingsFacts = useSettingsFacts(state.open, signedIn);
  const saved = useSavedPosts();
  const agent = useMemo(
    () =>
      signedIn && assistantOn
        ? {
            actions: actionsFor(pathname),
            ask: (action: AgentAction) => (action.ask ? dispatch({ type: "type", query: action.prompt }) : setWaiting(action.prompt)),
            open: (action: AgentAction) => openAssistant({ prompt: action.prompt }),
          }
        : null,
    [signedIn, assistantOn, pathname],
  );
  // Read as the palette opens: what can be done depends on the draft and the chat as they are then.
  const onScreen = useMemo(() => (state.open && signedIn ? actionCommands() : []), [state.open, signedIn]);
  const commands = useMemo(
    () => [
      ...paletteCommands({ signedIn, pathname, topics, run, navigate: (href) => router.push(href), agent, navigation, summary, saved, settingsFacts, actions: onScreen, schedule: () => dispatch({ type: "schedule" }) }),
      ...headingCommands(headings),
      ...hiddenCards.map((id): Command => ({ id: `card-${id}`, section: "site", label: `Show the “${CARD_NAMES[id]}” card here`, keywords: ["hidden", "widget", "cards"], typedOnly: true, stays: true, run: () => toggleCard(id) })),
    ],
    [hiddenCards, toggleCard, signedIn, pathname, topics, run, router, headings, agent, navigation, summary, saved, settingsFacts, onScreen],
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
  // "What should I do next?": the engine's top findings, offered in the assistant while nothing is typed (board 38 N).
  const nextRows = useMemo<Command[]>(() => {
    if (!asking || query || nextUp.state.mode !== "agent") return [];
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
  }, [asking, query, nextUp, router]);

  // "publish …", "unpublish …", "schedule … friday 9am": the documents the verb applies to, above the search results.
  const lifecycleItems = useLifecycleItems(state.open && (!!intent.lifecycle || state.scheduling));
  const { chats, archive } = useEarlierChats(state.open && asking, talk.thread);
  const kept = useKeptRow(talk.kept, chats, state.open && asking && !talking);
  const keptId = talk.kept?.id;
  const earlier = useMemo(() => chats.filter(({ id }) => id !== keptId), [chats, keptId]);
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
    const typedNow = ahead.query === query;
    const early = typedNow && ahead.early;
    return {
      query,
      scope,
      filter: { kind: intent.kind, tag: intent.tag, since: intent.since },
      recentDocs: topUsed(entries, "doc:", now, 4).map((id) => id.slice(4)),
      // More than are shown, because the assistant's own are left out of the results.
      recentCommands: topUsed(entries, "cmd:", now, 20).map((id) => id.slice(4)),
      pinned: pins,
      pinnable: commands,
      documents,
      // Words that came back without a keystroke (↑, or leaving the assistant) are looked up here.
      typeahead: typedNow ? ahead.hits : query ? typeahead.search(query) : [],
      lateTypeahead: early ? typeahead.search(query) : [],
      tags: query && !early ? tagIndex.search(query, 3).flatMap((hit) => tagById.get(hit.id) ?? []) : [],
      server: server?.query === query ? server.response : null,
      commands: [...nextRows, ...lifecycleRows, ...workflowRows, ...found.commands],
      chats: earlier,
      kept,
      tools: scope === "all" ? toolAnswer : null,
    };
  }, [earlier, kept, query, scope, intent, usage, pins, commands, documents, typeahead, ahead, tags, tagIndex, server, found, nextRows, lifecycleRows, workflowRows, toolAnswer]);
  // Words typed in the assistant are the question, so what it offers to do is listed only before anything is typed or asked.
  // Its findings need no model, so they stay while it can't answer; its actions do not.
  const allGroups = useMemo(() => {
    if (asking && (query || talking)) return [];
    // What it offers is about the page behind the palette, so not where the question is about a row.
    return buildGroups(groupInput).filter(({ key }) => (key !== "cmd-agent" || askGate.ready) && (!askedRow || key === "earlier"));
  }, [asking, query, talking, askGate.ready, groupInput, askedRow]);
  // What each tab would list for the words typed; with nothing typed there is nothing to count.
  const typed = state.query.trim() !== "";
  const counts = useMemo(() => (typed && !asking ? scopeCounts({ ...groupInput, tools: toolAnswer }) : null), [typed, asking, groupInput, toolAnswer]);

  // The topic row (board 42, M451): under a typed query, the topics the results belong to; a chosen one narrows the list to its documents.
  const topicHitList = useMemo(() => (query && !asking ? topicHits(allGroups, topicOf) : []), [query, asking, allGroups]);
  const activeTopic = topicChoice && topicHitList.some((hit) => hit.topic === topicChoice) ? topicChoice : null;
  const groups = useMemo(() => (activeTopic ? onlyTopic(allGroups, activeTopic, topicOf) : allGroups), [allGroups, activeTopic]);
  const items = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const selectedIndex = Math.min(state.selected, items.length - 1);
  const bare = !asking && !typed && !state.scheduling;
  const card = bare && cardAt !== null ? cards.at(cardAt) : undefined;
  const selected = useMemo<PaletteItem | undefined>(() => (card ? { type: "card", card } : items.at(selectedIndex)), [card, items, selectedIndex]);

  // What can be done in the conversation, or with the selected row. The keys of each work with the list closed too.
  const inTalk = asking && talking;
  const lastTurn = talk.turns.at(-1);
  const answer = inTalk && !sending && changesWaiting === 0 ? lastTurn?.view.text || null : null;
  const started = talk.thread !== null;
  const selectedPin = selected ? pinIdOf(selected) : null;
  const pinned = selectedPin !== null && pins.includes(selectedPin);
  const actions = useMemo<RowAction[]>(() => {
    if (inTalk) return talkActions({ answered: answer !== null, answering: sending, started, insertable });
    return selected ? rowActions(selected, { signedIn, canAsk: askGate.ready, insertable, pinned }) : [];
  }, [inTalk, answer, sending, started, insertable, selected, signedIn, askGate.ready, pinned]);
  // ⌘K with nothing to act on opens nothing: the keyboard stays with the results.
  const nothingToDo = state.actions !== null && actions.length === 0;
  useEffect(() => {
    if (nothingToDo) dispatch({ type: "back" });
  }, [nothingToDo]);
  // The rows ⌥1 to ⌥9 open: the pins, or the earlier chats.
  const numbered = useMemo(() => (groups.find(({ key }) => key === (asking ? "earlier" : "pinned"))?.items ?? []).slice(0, 9), [groups, asking]);
  const listed = matchingActions(actions, state.actions?.query ?? "");

  useEffect(() => {
    document.getElementById(`sp-opt-${selectedIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  function typeQuery(value: string) {
    if (asking) {
      dispatch({ type: "type", query: value });
      return;
    }
    const read = parseIntent(value, new Date(), signedIn);
    // `!` goes to the assistant, and what follows it is the question.
    if (read.ask) {
      dispatch({ type: "toggleAssistant" });
      dispatch({ type: "type", query: read.text });
      return;
    }
    dispatch({ type: "type", query: value });
    const q = read.text;
    const started = performance.now();
    const hits = q ? typeahead.search(q) : [];
    setAhead({ query: q, hits, ms: performance.now() - started, early: index === null });
  }

  function close() {
    dispatch({ type: "close" });
  }

  /** ⇥ and Ask AI: words already typed are asked straight away, and going back brings the search back. */
  function toggleAssistant() {
    const words = state.query.trim();
    if (!asking) setWaiting(words || null);
    setAskedRow(null);
    dispatch({ type: "toggleAssistant" });
    if (!asking && !words) bringBack(talking);
  }

  /** Puts words left half typed back in the box: the conversation's in the conversation, a new question's outside it. */
  function bringBack(inTalk: boolean) {
    const { words, inTalk: theirs } = halfTyped.current;
    if (words && theirs === inTalk) dispatch({ type: "type", query: words });
  }

  function goOn() {
    talk.goOn();
    bringBack(true);
  }

  /** One step back: from the actions, the assistant or the words, and out of the palette once there is nothing left to go back from. */
  function stepBack() {
    if (asking && !state.actions) setAskedRow(null);
    setBack(null);
    dispatch({ type: "back" });
  }

  function askTyped() {
    if (!query || sending) return;
    setWaiting(query);
    dispatch({ type: "type", query: "" });
  }

  function reword(question: string) {
    dispatch({ type: "type", query: question });
    inputRef.current?.focus();
  }

  const openPage = (href: string) => void closeTopLayer().then(() => router.push(href));

  /** Hands the conversation to the assistant's own window, where it goes on from here. */
  function openInChat() {
    const thread = talk.thread ?? talk.kept?.id;
    if (!thread) return;
    endTalk();
    close();
    handToAssistant({ thread }, pathname, openPage);
  }

  const copy = (text: string) => void copyWithToast(text, "Copied", text.length > 60 ? `${text.slice(0, 60)}…` : text);

  /** Where a row leads; null for one that does something instead. */
  function addressOf(item: PaletteItem): string | null {
    if (item.type === "doc") return withSearchMarks(item.doc.href, state.query);
    if (item.type === "code") return item.hit.href;
    return item.type === "tag" ? `/writing?tag=${encodeURIComponent(item.tag)}` : null;
  }

  function openCard({ id, href }: PaletteCard) {
    const slug = id === "continue" && href ? readableSlug(href) : null;
    if (slug) resumeReading(slug);
    if (href) openPage(href);
    else void closeTopLayer().then(() => window.dispatchEvent(new Event(OPEN_NOTIFICATIONS_EVENT)));
  }

  /** What ↵ or a press does with a row; with ⌘ it opens beside this page, or writes a result into the post being edited. */
  function activate(item: PaletteItem, newTab = false) {
    if (item.type === "chat") {
      void talk.open(item.chat.id, item.chat.title);
      return;
    }
    if (item.type === "kept") return goOn();
    if (item.type === "card") {
      openCard(item.card);
      return;
    }
    if (item.type === "command") {
      recordUse(`cmd:${item.command.id}`);
      if (item.command.stays) item.command.run();
      // Commands navigate; the palette's history entry is gone first so the page it opens is not the one popped.
      else void closeTopLayer().then(() => item.command.run());
      return;
    }
    rememberSearch(state.query);
    if (item.type === "tool") {
      close();
      if (newTab && insertable) runAction("editor.putIn", { markdown: item.tool.copy });
      else copy(item.tool.copy);
      return;
    }
    if (item.type === "doc") recordUse(`doc:${item.doc.slug}`);
    const href = addressOf(item) as string;
    if (newTab) {
      close();
      window.open(href, "_blank", "noopener");
    } else openPage(href);
  }

  /** Takes a published document down, with Undo in the toast. */
  async function unpublish(slug: string, title: string) {
    close();
    const item = await adminList().then((list) => list.find((one) => one.slug === slug), () => undefined);
    if (item) await applyLifecycle(item, "draft", null, askPublish);
    else showToast({ tone: "error", text: `Could not unpublish “${title}”`, detail: "Try it from the Library." });
  }

  function newDraftFrom(content: string) {
    const question = lastTurn?.question ?? "";
    adminSave({ slug: "", kind: "post", title: titleOf(question, content), summary: "", status: "draft", scheduled_at: null, body: content, cover_image: null, series: null, metadata: {} }).then(
      ({ slug }) => openPage(`/admin/edit/${slug}`),
      () => talk.fail({ id: "draft_not_made" }),
    );
  }

  function onTalk(id: RowActionId, content: string) {
    switch (id) {
      case "chat":
        return openInChat();
      case "stop":
        return talk.stop();
      case "copy":
        return copy(content);
      case "insert":
        close();
        return void runAction("editor.putIn", { markdown: content });
      case "draft":
        return newDraftFrom(content);
      case "again":
        return talk.again();
      case "again-small":
        return talk.again({ smallModel: true });
      case "new-chat":
        return endTalk();
    }
  }

  function onRow(id: RowActionId, item: PaletteItem) {
    switch (id) {
      case "open":
      case "run":
      case "copy":
        return activate(item);
      case "new-tab":
      case "insert":
        return activate(item, true);
      case "copy-link":
        return copy(pageAddress(item.type === "doc" ? item.doc.href : (addressOf(item) ?? pathname)));
      case "pin":
        return togglePin(pinIdOf(item) as string);
      case "hide":
        setCardAt(null);
        return item.type === "card" ? toggleCard(item.card.id) : undefined;
      case "chat":
        return openInChat();
      case "archive":
        return item.type === "chat" ? archive(item.chat.id) : undefined;
    }
    if (item.type !== "doc") return;
    const { slug, title, kind } = item.doc;
    if (id === "edit") openPage(`/admin/edit/${slug}`);
    else if (id === "unpublish") void unpublish(slug, title);
    else if (id === "ask") {
      // Another subject, so another chat.
      putAway();
      setAskedRow({ label: title, sentence: `The owner asks about the ${kind} “${title}” (slug: ${slug}). Answer about that ${kind}; read it first if you need to.`, open: { document: slug }, page: false });
      dispatch({ type: "toggleAssistant" });
    }
  }

  function perform({ id }: RowAction) {
    if (state.actions) dispatch({ type: "back" });
    if (inTalk) onTalk(id, answer ?? "");
    else if (selected) onRow(id, selected);
  }

  /** Pins or unpins the place a row opens. */
  function togglePin(id: string) {
    const next = withPinToggled(pins, id);
    setPins(next);
    writePins(next);
  }

  /** Goes to an older (1) or newer (-1) search, and past the newest to an empty box. */
  function recall(by: 1 | -1) {
    const at = (back ?? -1) + by;
    if (at >= recent.length) return;
    typeQuery(at < 0 ? "" : recent[at]);
    setBack(at < 0 ? null : at);
  }

  function onActionsKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") dispatch({ type: "move", by: e.key === "ArrowDown" ? 1 : -1, count: listed.length });
    else if (e.key === "Escape" || (e.key === "Backspace" && !state.actions?.query)) stepBack();
    else if (e.key === "Tab") return e.preventDefault();
    else {
      const chosen = e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.altKey ? listed.at(state.actions?.selected ?? 0) : actions.find(({ keys }) => keys && pressed(keys, e));
      if (!chosen) return;
      perform(chosen);
    }
    e.preventDefault();
    e.stopPropagation();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    if (onResizeKey(e)) {
      e.preventDefault();
      return;
    }
    // ↵ alone is not taken here: with words in the assistant's box it asks them.
    const action = actions.find(({ keys }) => keys && keys !== "↵" && pressed(keys, e));
    if (action) {
      e.preventDefault();
      perform(action);
      return;
    }
    const digit = /^Digit([1-9])$/.exec(e.code)?.[1];
    if (digit && e.altKey) {
      const row = numbered[Number(digit) - 1];
      if (!row) return;
      e.preventDefault();
      activate(row);
      return;
    }
    switch (e.key) {
      case "ArrowLeft":
      case "ArrowRight":
        // An empty box has no text for them to move through.
        if (!bare || cards.length === 0) break;
        e.preventDefault();
        setCardAt((at) => (at === null ? (e.key === "ArrowRight" ? 0 : cards.length - 1) : (at + (e.key === "ArrowRight" ? 1 : -1) + cards.length) % cards.length));
        break;
      case "ArrowDown":
      case "ArrowUp": {
        e.preventDefault();
        if (card) {
          setCardAt(null);
          break;
        }
        const by = e.key === "ArrowDown" ? 1 : -1;
        if (by === -1 && inTalk && !state.query && lastTurn) dispatch({ type: "type", query: lastTurn.question });
        else if (!asking && selectedIndex <= 0 && (by === -1 ? !state.query || back !== null : back !== null)) recall(by === -1 ? 1 : -1);
        else dispatch({ type: "move", by, count: items.length });
        break;
      }
      case "Enter":
        e.preventDefault();
        if (asking && query) askTyped();
        else if (selected) activate(selected);
        break;
      case "Tab":
        e.preventDefault();
        // The owner's ⇥ is the way to the assistant and back, so their results tabs turn with ⇧⇥; a reader has only the tabs.
        if (signedIn && !e.shiftKey) toggleAssistant();
        else dispatch({ type: "cycle", scopes: RESULT_TABS, by: signedIn || !e.shiftKey ? 1 : -1 });
        break;
      case "Escape":
        e.preventDefault();
        // The sheet and other layers close on Escape as well; here it goes back one step.
        e.stopPropagation();
        stepBack();
        break;
      case "Backspace":
        if (asking && !state.query) {
          e.preventDefault();
          stepBack();
        }
        break;
      case "?":
        // An empty box and `?` switch to asking.
        if (!state.query && signedIn && !asking) {
          e.preventDefault();
          toggleAssistant();
        }
        break;
    }
  }

  /** Keys pressed after a click beside the box still reach it; those with ⌘, ⌃ or ⌥ are left to the text selected in an answer. */
  function onPaletteKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.defaultPrevented || state.scheduling || e.target instanceof HTMLInputElement) return;
    if (e.key !== "Escape" && (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey || e.key === "Shift")) return;
    // The page's own one-letter keys are not meant while the window is over it.
    e.stopPropagation();
    inputRef.current?.focus();
    if (e.key !== "Escape") return onKeyDown(e);
    e.preventDefault();
    // From the field a change is reworded in, back to the box and no further.
    if (!(e.target instanceof HTMLTextAreaElement)) stepBack();
  }

  if (!state.open && !phone) return null;

  const searching = typed && !asking;
  // The pane says what a row has no room for; before anything is typed the rows are places the reader knows.
  const beside = searching && !phone && selected !== undefined;
  const nothing = !asking && query !== "" && items.length === 0;
  const main: { label: string; keys: string; run: () => void } | null =
    asking && query
      ? sending
        ? null
        : { label: "Ask", keys: "↵", run: askTyped }
      : inTalk
        ? sending && changesWaiting === 0
          ? { label: "Stop", keys: "", run: talk.stop }
          : null
        : selected
          ? { label: mainAction(selected).label, keys: "↵", run: () => activate(selected) }
          : null;

  const field = (
    <div className="sp-in">
      {asking ? (
        <button type="button" className="sp-back" aria-label="Back to the results" onClick={stepBack}>
          <Icon name="back" />
        </button>
      ) : (
        <Icon name="find" />
      )}
      <input
        {...fieldProps("search")}
        ref={inputRef}
        value={state.query}
        onChange={(e) => {
          setBack(null);
          typeQuery(e.target.value);
        }}
        onKeyDown={onKeyDown}
        placeholder={asking ? (talking ? "Ask a follow-up…" : phone ? "Ask anything…" : "Ask anything about the site…") : phone ? "Search…" : "Search posts, pages and commands…"}
        aria-label={asking ? "Ask a question" : "Search"}
        role="combobox"
        aria-expanded="true"
        aria-controls="sp-results"
        aria-activedescendant={card ? `sp-fact-${cardAt}` : selected ? `sp-opt-${selectedIndex}` : undefined}
      />
      {asking
        ? about && (
            <button type="button" className="sp-about" data-tip="Goes with your question. Press to leave it out." onClick={() => (askedRow ? setAskedRow(null) : setPageLeftOut(true))} aria-label={`Leave out ${about.label}`}>
              <Icon name="doc" />
              <span>{about.label}</span>
              <Icon name="close" />
            </button>
          )
        : signedIn && (
            <button type="button" className="sp-ask" data-tip={askGate.reason ?? undefined} onClick={toggleAssistant}>
              <Icon name="spark" />
              Ask AI {!phone && <KeyHint>⇥</KeyHint>}
            </button>
          )}
      {phone && !asking && (
        <button type="button" className="sp-x" aria-label="Close search" onClick={close}>
          <Icon name="close" />
        </button>
      )}
      <SearchRide typed={state.query.length} />
    </div>
  );

  let position = -1;
  const rows = groups.map((group) => (
    <li key={group.key} role="presentation">
      <GroupHead group={group} onOpen={(tab) => dispatch({ type: "scope", scope: tab })} />
      <ul role="group" aria-label={group.label}>
        {group.items.map((item) => {
          position += 1;
          const digit = numbered.indexOf(item) + 1;
          return (
            <PaletteRow
              key={position}
              item={item}
              index={position}
              selected={!card && position === selectedIndex}
              query={query}
              marks={item.type === "command" ? found.marks.get(item.command.id) : undefined}
              phone={phone}
              beside={beside}
              digit={digit || undefined}
              onSelect={(index) => {
                setCardAt(null);
                dispatch({ type: "select", index });
              }}
              onOpen={activate}
              onActions={(index) => {
                setCardAt(null);
                dispatch({ type: "select", index });
                dispatch({ type: "toggle" });
              }}
            />
          );
        })}
      </ul>
    </li>
  ));

  const tabs = searching && items.length > 0 && (
    <div className="sp-scope">
      <div role="tablist" aria-label="Search in">
        {RESULT_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={scope === tab}
            className={scope === tab ? "on" : undefined}
            onClick={() => {
              dispatch({ type: "scope", scope: tab });
              inputRef.current?.focus();
            }}
          >
            {SCOPE_LABEL[tab]}
            {counts && <em>{tallyText(counts[tab])}</em>}
          </button>
        ))}
      </div>
      {(scope === "all" || scope === "post" || scope === "wiki") && topicHitList.length > 0 && (
        <div role="group" aria-label="Topic">
          {topicHitList.map(({ topic }) => (
            <button key={topic} type="button" className={`t${activeTopic === topic ? " on" : ""}`} aria-pressed={activeTopic === topic} style={{ "--c": topicColor(topic) } as CSSProperties} onClick={() => setTopicChoice(activeTopic === topic ? null : topic)}>
              {capitalised(topic)}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const body =
    asking && !askGate.ready ? (
      <div className="sp-main">
        <ul id="sp-results" className="sp-hits" role="listbox" aria-label="What the assistant can do">
          <li role="presentation">
            <EmptyState
              className="sp-none"
              title={askGate.state === "checking" ? "Checking the assistant…" : "The assistant can't answer yet"}
              text={askGate.reason ?? "One moment."}
              action={
                askGate.state === "checking" ? undefined : (
                  <button type="button" className="k-btn" onClick={() => openPage(askGate.settings)}>
                    Open Settings → AI
                  </button>
                )
              }
            />
          </li>
          {rows}
        </ul>
      </div>
    ) : asking && (talking || talk.loading || talk.error) ? (
      <AskPanel talk={talk} pages={documents} onOpenPage={openPage} onReword={reword} />
    ) : (
      <div data-own-motion="" className={`sp-main${beside ? " pv" : ""}${bare && cards.length > 0 ? " has-cards" : ""}`}>
        {bare && cards.length > 0 && (
          <PaletteCards
            cards={cards}
            selected={cardAt}
            phone={phone}
            onSelect={setCardAt}
            onOpen={openCard}
            onActions={(index) => {
              setCardAt(index);
              dispatch({ type: "toggle" });
            }}
          />
        )}
        <ul id="sp-results" className="sp-hits" role="listbox" aria-label={asking ? "What the assistant can do" : "Results"}>
          {askedRow && !query && (
            <li role="presentation">
              <p className="sp-act-none">Type what you want to know about “{askedRow.label}”.</p>
            </li>
          )}
          {rows}
          {server?.query === query && server.response.close_matches && items.length > 0 && (
            <li role="presentation">
              <small className="sp-close">No exact match for “{query}”. Showing close ones.</small>
            </li>
          )}
          {nothing && (
            <li role="presentation">
              <EmptyState
                className="sp-none"
                title={`Nothing on “${query}” yet`}
                text={askGate.ready ? "Try a broader word, or let the assistant look." : "Try a broader word."}
                action={
                  <div className="sp-none-acts">
                    {askGate.ready && (
                      <button type="button" className="sp-ask" onClick={toggleAssistant}>
                        <Icon name="spark" />
                        Ask AI {!phone && <KeyHint>⇥</KeyHint>}
                      </button>
                    )}
                    <SuggestTopic query={query} />
                  </div>
                }
              />
            </li>
          )}
        </ul>
        {beside && <Preview item={selected} />}
        {nothing && <FestivalLayer behind />}
      </div>
    );

  const total = activeTopic || !counts ? { count: items.length, more: false } : counts[state.scope === "ask" ? "all" : state.scope];
  const foot = (!phone || inTalk) && (
    <div className="sp-foot">
      <span className="sp-foot-l">
        {inTalk && changesWaiting > 0 ? (
          "Waits for your yes"
        ) : phone && sending ? null : asking ? (
          <>
            <Icon name="chat" />
            {talking ? "Saved in History" : `Answers from ${documents.length} pages`}
          </>
        ) : searching ? (
          `${tallyText(total)} ${total.count === 1 ? "result" : "results"} in ${ahead.ms < 1 ? "under 1" : Math.round(ahead.ms)} ms`
        ) : (
          <>
            <KeyHint>&gt;</KeyHint> commands <KeyHint>#</KeyHint> tag <KeyHint>@</KeyHint> series{signedIn && <> <KeyHint>/</KeyHint> settings</>} <KeyHint>=</KeyHint> calculate
          </>
        )}
      </span>
      {main && (
        <button type="button" onClick={main.run}>
          {main.label} {!phone && main.keys && <Keys of={main.keys} />}
        </button>
      )}
      {inTalk && started && (
        <button type="button" onClick={openInChat}>
          Open in the chat {!phone && <Keys of="⌥J" />}
        </button>
      )}
      {actions.length > 0 && (
        <button type="button" className={`m${state.actions ? " on" : ""}`} aria-haspopup="dialog" aria-expanded={state.actions !== null} onClick={() => dispatch({ type: "toggle" })}>
          Actions {!phone && <Keys of="⌘K" />}
        </button>
      )}
    </div>
  );

  const actionsTitle = inTalk ? "This conversation" : selected ? rowText(selected).title : "";
  const form = state.scheduling && (
    <ScheduleForm
      items={lifecycleItems}
      phone={phone}
      onBack={stepBack}
      onSchedule={(item, at) => {
        close();
        void applyLifecycle(item, "scheduled", at.toISOString(), askPublish);
      }}
    />
  );
  const content = (
    <>
      {tabs}
      {intent.reading.length > 0 && !(intent.tag && toolAnswer) && (
        <p className="sp-reading">
          Read as <b>{intent.reading.join(" · ")}</b>
          {query && <> about “{query}”</>}
        </p>
      )}
      {body}
      {foot}
    </>
  );

  if (phone) {
    return (
      <>
        <Sheet open={state.open} onClose={close} title="Search" head={form ? <></> : field} className="sp-sheet">
          {form || content}
        </Sheet>
        <Sheet open={state.open && state.actions !== null && actions.length > 0} onClose={() => state.actions && dispatch({ type: "back" })} title={actionsTitle} className="sp-sheet-acts">
          <ActionRows actions={actions} selected={-1} onPick={perform} keys={false} />
        </Sheet>
      </>
    );
  }
  return (
    <Scrim ref={leaveMotion} className="sp-veil" onClose={close}>
      <div ref={paletteRef} className={`sp-pal${state.actions ? " acting" : ""}`} style={paletteStyle} role="dialog" aria-modal="true" aria-label="Search" tabIndex={-1} onKeyDown={onPaletteKeyDown}>
        {form || (
          <>
            {field}
            {content}
          </>
        )}
        {state.actions && actions.length > 0 && (
          <ActionPanel
            title={actionsTitle}
            actions={listed}
            query={state.actions.query}
            selected={Math.min(state.actions.selected, listed.length - 1)}
            results={inputRef}
            onType={(words) => dispatch({ type: "type", query: words })}
            onSelect={(index) => dispatch({ type: "select", index })}
            onKeyDown={onActionsKeyDown}
            onPick={perform}
            onClose={() => dispatch({ type: "back" })}
          />
        )}
        {(["w", "e", "s", "sw", "se"] as const).map((edge) => (
          <span key={edge} className={`sp-rz ${edge}`} data-edge={edge} aria-hidden="true" onPointerDown={startDrag} onDoubleClick={resetSize} />
        ))}
        <span ref={sizeChipRef} className="sp-size" aria-hidden="true" />
      </div>
      <FestivalLayer />
    </Scrim>
  );
}
