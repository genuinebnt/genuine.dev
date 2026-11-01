import type { SeriesPlacement } from "../api";

export type DocMetadata = Record<string, unknown>;

/** Lightweight revision row for the History list. `created_at` is Unix seconds. */
export type RevisionItem = {
  id: string;
  title: string;
  status: string;
  created_at: number;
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
};


export type AdminItem = {
  slug: string;
  title: string;
  kind: string;
  status: string;
  published_at?: string | null;
  series?: SeriesPlacement | null;
  metadata?: DocMetadata;
};

export type EditDoc = {
  slug: string;
  kind: string;
  title: string;
  summary: string | null;
  status: string;
  body_markdown: string;
  cover_image: string | null;
  series: SeriesPlacement | null;
  metadata: DocMetadata;
};

export type SaveReq = {
  slug: string;
  kind: string;
  title: string;
  summary: string;
  status: string;
  body: string;
  cover_image: string | null;
  /** The series is found or created by name; `part` inserts at that position. */
  series: { name: string; part: number } | null;
  metadata: DocMetadata;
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
};

export type AdminComment = {
  id: string;
  name: string;
  body: string;
  date: string;
  post_slug: string;
  post_title: string;
};
