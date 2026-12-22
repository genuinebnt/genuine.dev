import type { DocStatus } from "../lifecycle";
import type { SeriesPlacement } from "../api";

export type DocMetadata = Record<string, unknown>;

/** Something cut from a document: its Markdown, the heading it stood under, the opening of the block it followed, and what cut it when that was not the author. */
export type CuttingBody = { markdown: string; section: string; after: string; origin: string | null };
export type CuttingItem = CuttingBody & { id: string; cut_at: string };

/** Lightweight revision row for the History list. `created_at` is Unix seconds. */
export type RevisionItem = {
  id: string;
  title: string;
  status: string;
  created_at: number;
  /** What the author called this version. */
  name: string | null;
  /** "assistant" for an edit the assistant made. */
  author: "you" | "assistant";
  source: RevisionSource;
  /** The assistant's run that made it, when one did. */
  run_id: string | null;
  /** Words in the version's text, for the change from the version before. */
  words: number;
};

/** Full revision snapshot — enough to diff and restore. */
export type RevisionDetail = {
  id: string;
  title: string;
  summary: string | null;
  body_markdown: string;
  cover_image: string | null;
  status: string;
  metadata: DocMetadata;
  created_at: number;
  name: string | null;
  author: "you" | "assistant";
  source: RevisionSource;
  run_id: string | null;
};

/** One Library row; times are RFC 3339. */
export type AdminItem = {
  slug: string;
  title: string;
  kind: string;
  status: DocStatus;
  published_at: string | null;
  scheduled_at: string | null;
  updated_at: string;
  reading_min: number;
  series: SeriesPlacement | null;
  metadata: DocMetadata;
};

export type DocumentViews = {
  /** `read_to_end` is a whole percent of measured views, `null` before any view reports its depth. */
  documents: { slug: string; views: number; views_30d: number; read_to_end: number | null }[];
  views_30d: number;
  views_previous_30d: number;
};

/** A busy reading hour: ISO weekday (1 = Monday) and hour, both UTC. */
export type PublishingSlot = { weekday: number; hour: number; lift_percent: number };

export type EditDoc = {
  slug: string;
  kind: string;
  title: string;
  summary: string | null;
  status: DocStatus;
  scheduled_at: string | null;
  body_markdown: string;
  cover_image: string | null;
  series: SeriesPlacement | null;
  metadata: DocMetadata;
  /** Whether Home's featured list holds the document. */
  featured: boolean;
  /** The saved state this copy is; the save sends it back as `If-Match`. Absent on a new document. */
  version?: string;
  /** When the document was last saved. Absent on a new document. */
  updated_at?: string;
  /** When the owner's pending changes on this live post were last autosaved; present only while the text above is that working copy. */
  working_copy_at?: string;
};

/** How a version came to be: the owner pressed Save, the editor saved a draft by itself, the owner restored an earlier version, or the assistant made it. */
export type RevisionSource = "owner" | "autosave" | "restore" | "agent";

export type SaveReq = {
  slug: string;
  /** The address the editor opened the document at; a different `slug` renames it in place. */
  previous_slug?: string;
  kind: string;
  title: string;
  summary: string;
  status: DocStatus;
  scheduled_at: string | null;
  body: string;
  cover_image: string | null;
  /** The series is found or created by name; `part` inserts at that position. */
  series: { name: string; part: number; label: string | null } | null;
  metadata: DocMetadata;
  /** The "Feature on home" switch; leave out to keep the featured list as it is. */
  featured?: boolean;
  /** How this save should read in History; the server decides `agent` itself and ignores a claim of it. */
  source?: Exclude<RevisionSource, "agent">;
};

export type AdminNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  document_slug: string | null;
  /** The comment or guestbook note it is about, when the panel can answer it. */
  subject_id: string | null;
  quote: string | null;
  read_at: string | null;
  /** Set when what it warned about was dealt with elsewhere. */
  resolved_at: string | null;
  created_at: string;
};

export type AdminNotificationList = {
  /** Every unread notification and the newest read ones, newest first. */
  items: AdminNotification[];
  unread: number;
  /** The soonest post still waiting for its time. */
  next_scheduled: { slug: string; title: string; scheduled_at: string } | null;
};

export type AdminComment = {
  id: string;
  name: string;
  body: string;
  date: string;
  post_slug: string;
  post_title: string;
  /** The top-level comment this answers. */
  parent_id: string | null;
  /** Who it answers, for "replying to". */
  parent_name: string | null;
  by_owner: boolean;
  /** Waiting for the owner's approval. */
  held: boolean;
};
