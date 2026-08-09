/**
 * The reader-facing path to a document — `articles / rust / lru-cache-arena`.
 *
 * Shown on list rows and grid cards in place of a bare slug: the slug alone says
 * where a page lives on disk, the path says where it lives on the site, which is
 * the question someone scanning an index is actually asking.
 */
export function docBreadcrumb(
  section: string,
  slug: string,
  topic?: string | null,
): string {
  return [section, topic, slug].filter(Boolean).join(" / ");
}
