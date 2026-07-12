import { projectCaseStudyHref } from "./projects";
import type { AdminItem } from "./auth";

/** Public path for admin preview / “view live” links. */
export function publicDocPath(item: Pick<AdminItem, "slug" | "kind">): string | null {
  if (item.kind === "post") return `/blog/${item.slug}`;
  if (item.kind === "page") return item.slug === "home" ? "/" : `/${item.slug}`;
  if (item.kind === "project") return projectCaseStudyHref(item.slug);
  return null;
}
