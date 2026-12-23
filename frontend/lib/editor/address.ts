/** The address a document is read at, before its slug. */
export function pathPrefix(kind: string): string {
  return kind === "post" ? "/writing/" : kind === "wiki" ? "/wiki/" : kind === "til" ? "/til/" : "/";
}

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
