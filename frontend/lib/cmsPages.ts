import { projectCaseStudyHref } from "./projects";
import type { AdminItem } from "./auth";
import { docWiki } from "./metadata";

/** Public path for admin preview / “view live” links. */
export function publicDocPath(item: Pick<AdminItem, "slug" | "kind" | "metadata">): string | null {
  if (item.kind === "post") return `/blog/${item.slug}`;
  if (item.kind === "page") return item.slug === "home" ? "/" : `/${item.slug}`;
  if (item.kind === "project") return projectCaseStudyHref(item.slug);
  if (item.kind === "wiki") {
    const wiki = docWiki(item.metadata);
    if (!wiki) return null;
    return item.slug === wiki.book ? `/wiki/${wiki.book}` : `/wiki/${wiki.book}/${item.slug}`;
  }
  return null;
}
