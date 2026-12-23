import { copyText } from "./copyCheck";

/** `/writing/<slug>.md` serves a post's own Markdown (a Next rewrite to the API); "Copy post as Markdown" copies that same text. */
export function postMarkdownPath(slug: string): string {
  return `/writing/${slug}.md`;
}

/** Puts a post's Markdown on the clipboard. False when the file or the clipboard is not available, so the caller can say so. */
export async function copyPostMarkdown(slug: string): Promise<boolean> {
  try {
    const response = await fetch(postMarkdownPath(slug));
    if (!response.ok) return false;
    return await copyText(await response.text());
  } catch {
    return false;
  }
}
