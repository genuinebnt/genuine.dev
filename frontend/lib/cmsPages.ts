import { projectCaseStudyHref } from "./projects";
import type { DocMetadata } from "./admin/types";
import { docWiki } from "./metadata";

/** Public path for admin preview / “view live” links. */
/** The writing index; every post lives under it (mirrors `domain::WRITING_PATH`). */
export const WRITING_PATH = "/writing";

/** Where a post is served (mirrors `domain::post_path`). */
export function postPath(slug: string): string {
  return `${WRITING_PATH}/${slug}`;
}

export function publicDocPath(item: { slug: string; kind: string; metadata?: DocMetadata }): string | null {
  if (item.kind === "post") return postPath(item.slug);
  if (item.kind === "page") return item.slug === "home" ? "/" : `/${item.slug}`;
  if (item.kind === "project") return projectCaseStudyHref(item.slug);
  if (item.kind === "wiki") {
    const wiki = docWiki(item.metadata);
    if (!wiki) return null;
    return item.slug === wiki.book ? `/wiki/${wiki.book}` : `/wiki/${wiki.book}/${item.slug}`;
  }
  return null;
}
