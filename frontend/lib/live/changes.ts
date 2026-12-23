/**
 * What the assistant changes, told to whatever page is open. The server announces each change with the tool that made it
 * (`lib/admin/adminSocket.ts`); {@link TOOL_TOPICS} says which kind of data that tool writes, and a page that shows that kind
 * reads it again (`hooks/useSiteChanges.ts`). A new write tool needs its line here: `changes.test.ts` fails without one.
 */
import { connectAdminEvents, type AdminEvent } from "../admin/adminSocket";

export const TOPICS = [
  "documents",
  "series",
  "ideas",
  "tags",
  "glossary",
  "grammar",
  "guestbook",
  "reviews",
  "media",
  "redirects",
  "settings",
  "newsletter",
  "memory",
  "views",
  "proposals",
  "backups",
  "publishing",
] as const;

export type Topic = (typeof TOPICS)[number];

export type Change = { tool: string; kind: string; id: string };

export const TOOL_TOPICS: Readonly<Record<string, readonly Topic[]>> = {
  "backup.run": ["backups"],
  "calendar.move_post": ["documents"],
  "calendar.set_due": ["documents"],
  "docs.add_change_note": ["documents"],
  "docs.animate_diagram": ["documents"],
  "docs.append_text": ["documents"],
  "docs.change_diagram": ["documents"],
  "docs.delete": ["documents", "series", "tags"],
  "docs.duplicate": ["documents", "series", "tags"],
  "docs.insert_block": ["documents"],
  "docs.insert_demo": ["documents"],
  "docs.insert_diagram": ["documents"],
  "docs.move_block": ["documents"],
  "docs.propose_replace_everywhere": ["documents", "proposals"],
  "docs.propose_replace_text": ["documents", "proposals"],
  "docs.remove_change_note": ["documents"],
  "docs.replace_text": ["documents"],
  "docs.set_directive_args": ["documents"],
  "docs.set_metadata": ["documents", "series", "tags"],
  "docs.set_social": ["documents"],
  "docs.set_status": ["documents", "series", "tags"],
  "docs.split_section": ["documents"],
  "docs.start_draft": ["documents", "series", "tags"],
  "docs.wrap_in_directive": ["documents"],
  "github.sync": ["publishing"],
  "glossary.add": ["glossary"],
  "glossary.delete": ["glossary"],
  "glossary.update": ["glossary"],
  "grammar.add_word": ["grammar"],
  "grammar.remove_word": ["grammar"],
  "grammar.set_rule": ["grammar"],
  "guestbook.approve": ["guestbook"],
  "guestbook.delete": ["guestbook"],
  "ideas.add": ["ideas"],
  "ideas.delete": ["ideas"],
  "ideas.make_draft": ["ideas", "documents"],
  "ideas.update": ["ideas"],
  "inbox.proposal": ["proposals"],
  "library.save_view": ["views"],
  "media.add_attached": ["media"],
  "media.delete": ["media"],
  "memory.remember": ["memory"],
  "newsletter.send_test": ["newsletter"],
  // The bell has an event of its own for this.
  "notifications.mark_read": [],
  "redirects.delete": ["redirects"],
  "redirects.set": ["redirects"],
  "reviews.create_link": ["reviews"],
  "reviews.reply": ["reviews"],
  "reviews.resolve_comment": ["reviews"],
  "reviews.revoke_link": ["reviews"],
  "sample.set_shown": ["documents", "series", "glossary", "settings"],
  "series.create": ["series", "documents"],
  "series.delete": ["series", "documents"],
  "series.from_template": ["series", "documents"],
  "series.set_parts": ["series", "documents"],
  "series.update": ["series", "documents"],
  "settings.set_digest": ["settings", "newsletter"],
  "settings.set_featured": ["settings"],
  "settings.set_fonts": ["settings"],
  "settings.set_layout": ["settings"],
  "settings.set_navigation": ["settings"],
  "settings.set_notice": ["settings"],
  "settings.set_profile": ["settings"],
  "settings.set_search": ["settings"],
  "settings.set_theme": ["settings"],
  "settings.set_topic": ["settings"],
  "settings.set_writing_goal": ["settings"],
  "tags.merge": ["tags", "documents"],
  "tags.remove": ["tags", "documents"],
  // What these change lives in the browser, and the action that makes the change shows it.
  "ui.move_view": [],
  "ui.set_grammar": [],
  "ui.set_typewriter": [],
};

/** Changes this close together are one read: a run often makes several. */
const GATHER_MS = 250;
/** How long what changed stays marked. */
const MARK_MS = 6_000;

type Subscriber = { topics: readonly Topic[]; run: (changes: Change[]) => void; waiting: Change[] | null; timer: ReturnType<typeof setTimeout> | null };

const subscribers = new Set<Subscriber>();
let disconnect: (() => void) | null = null;

const marks = new Map<string, ReturnType<typeof setTimeout>>();
const markListeners = new Set<() => void>();
let marked = 0;

function announceMarks() {
  marked += 1;
  markListeners.forEach((listener) => listener());
}

function mark(id: string) {
  clearTimeout(marks.get(id));
  marks.set(
    id,
    setTimeout(() => {
      marks.delete(id);
      announceMarks();
    }, MARK_MS),
  );
}

function deliver(subscriber: Subscriber) {
  subscriber.timer = null;
  // A hidden tab reads when it is looked at, so what changed is also marked while the owner can see it.
  if (document.hidden || subscriber.waiting === null) return;
  const changes = subscriber.waiting;
  subscriber.waiting = null;
  changes.forEach((change) => mark(change.id));
  if (changes.length > 0) announceMarks();
  subscriber.run(changes);
}

function gather(subscriber: Subscriber) {
  subscriber.timer ??= setTimeout(() => deliver(subscriber), GATHER_MS);
}

function onEvent(event: AdminEvent) {
  if (event.type !== "changed" && event.type !== "resync") return;
  subscribers.forEach((subscriber) => {
    if (event.type === "changed") {
      const { tool, kind, id } = event;
      // A tool this page was built before is read as a change of anything.
      const topics = TOOL_TOPICS[tool];
      if (topics && !topics.some((topic) => subscriber.topics.includes(topic))) return;
      (subscriber.waiting ??= []).push({ tool, kind, id });
    } else {
      subscriber.waiting ??= [];
    }
    gather(subscriber);
  });
}

function onVisible() {
  if (!document.hidden) subscribers.forEach((subscriber) => subscriber.waiting !== null && gather(subscriber));
}

/** Calls `run` with what changed, whenever the assistant changes data of one of these kinds. Returns what stops it. */
export function onSiteChange(topics: readonly Topic[], run: (changes: Change[]) => void): () => void {
  const subscriber: Subscriber = { topics, run, waiting: null, timer: null };
  subscribers.add(subscriber);
  if (subscribers.size === 1) {
    disconnect = connectAdminEvents({ onEvent });
    document.addEventListener("visibilitychange", onVisible);
  }
  return () => {
    if (subscriber.timer !== null) clearTimeout(subscriber.timer);
    subscribers.delete(subscriber);
    if (subscribers.size > 0) return;
    disconnect?.();
    disconnect = null;
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/** Whether the assistant changed the item with any of these ids (or slugs) a moment ago. */
export const justChanged = (...ids: (string | null | undefined)[]): boolean => ids.some((id) => id != null && marks.has(id));

export const subscribeMarks = (listener: () => void) => {
  markListeners.add(listener);
  return () => void markListeners.delete(listener);
};

/** Counts the times the marks changed: what a component re-renders on. */
export const marksVersion = () => marked;
