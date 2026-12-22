/**
 * A title as it is drawn: "part 3" is one thing, so its number never starts the next line on its own. For the screen only;
 * the stored title, search and what a reader copies as a citation keep the plain space.
 */
export function displayTitle(title: string): string {
  return title.replace(/\b(part) (?=\d)/gi, "$1\u00a0");
}
