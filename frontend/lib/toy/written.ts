const TOY_BLOCK = /^[ \t]*(:{3,})[ \t]*toy\b[^\n]*\n([\s\S]*?)^[ \t]*\1[ \t]*$/gm;
const HTML_FENCE = /^[ \t]*(`{3,}|~{3,})html\b[^\n]*\n([\s\S]*?)^[ \t]*\1[ \t]*$/m;

/** The toy in the body of a `:::toy` block: what its `html` fence holds. Empty when there is none. */
export const toySource = (body: string): string => (HTML_FENCE.exec(body)?.[2] ?? "").trim();

/** The toys in a stretch of Markdown. */
export const toysIn = (markdown: string): string[] => [...markdown.matchAll(TOY_BLOCK)].map((match) => toySource(match[2])).filter(Boolean);
