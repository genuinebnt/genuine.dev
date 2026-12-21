import type { DocStatus } from "../lifecycle";
import type { SeriesPlacement } from "../api";

export type DocMetadata = Record<string, unknown>;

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
};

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
};

export type AdminNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  document_slug: string | null;
  read_at: string | null;
  created_at: string;
};

export type AdminNotificationList = {
  items: AdminNotification[];
  unread: number;
  /** Drafts with a future publish time. */
  scheduled: number;
  /** Reader comments in the last seven days. */
  comments_this_week: number;
  /** Comments held for approval. */
  comments_waiting: number;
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
