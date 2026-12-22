/**
 * Pasted pages say some of our blocks in HTML the schema does not read: a to-do as a list item with a checkbox, a callout as
 * an `<aside>`, a toggle as `<details>`. This rewrites those, and nothing else, before the editor parses a paste.
 */

/** A callout's emoji and the tone it stands for; any other emoji makes a note. */
const TONES: Record<string, string> = { "💡": "tip", "✅": "success", "⚠": "warn", "🚧": "warn", "❗": "danger", "🚨": "danger", "🛑": "danger", "ℹ": "info" };
const LEADING_EMOJI = /^\s*(\p{Extended_Pictographic})[\p{Emoji_Modifier}\uFE0F\u200D]*\s*/u;
const WRITTEN_BOX = /^\s*\[([ xX])\]\s+/;
const BLOCKS = "p,h1,h2,h3,h4,h5,h6,ul,ol,table,pre,blockquote,div,hr";

/** The first text in `element` that is not only spaces. */
function firstText(element: Element): Text | null {
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (walker.currentNode.textContent?.trim()) return walker.currentNode as Text;
  return null;
}

/** Whether a list item is a to-do, and ticked: a checkbox (GitHub, Notion), an ARIA one (Google Docs), or `[x]` as words. */
function tickOf(item: Element): boolean | null {
  const box = item.querySelector<HTMLInputElement>(":scope > input[type=checkbox], :scope > p > input[type=checkbox], :scope > label > input[type=checkbox]");
  if (box) return (box.remove(), box.hasAttribute("checked"));
  if (item.getAttribute("role") === "checkbox") return item.getAttribute("aria-checked") === "true";
  const text = firstText(item);
  const written = text && text.parentElement?.closest("li") === item ? WRITTEN_BOX.exec(text.data) : null;
  if (!text || !written) return null;
  text.data = text.data.slice(written[0].length);
  return written[1] !== " ";
}

function readTasks(root: Document) {
  // Innermost first, so a nested list is settled before the item that holds it.
  for (const list of [...root.querySelectorAll("ul, ol")].reverse()) {
    const items = [...list.children].filter((child) => child.tagName === "LI");
    const ticks = items.map(tickOf);
    if (!ticks.some((tick) => tick !== null)) continue;
    list.setAttribute("data-type", "taskList");
    items.forEach((item, index) => {
      item.setAttribute("data-type", "taskItem");
      item.setAttribute("data-checked", String(ticks[index] ?? false));
    });
  }
}

/** Only an aside that opens with an emoji is a callout; on other pages an aside is a sidebar. */
function readCallouts(root: Document) {
  for (const aside of root.querySelectorAll("aside")) {
    const text = firstText(aside);
    const emoji = text && LEADING_EMOJI.exec(text.data);
    if (!text || !emoji) continue;
    text.data = text.data.slice(emoji[0].length);
    const callout = root.createElement("div");
    callout.setAttribute("data-callout", "");
    callout.setAttribute("variant", TONES[emoji[1]] ?? "note");
    callout.append(...aside.childNodes);
    aside.replaceWith(callout);
  }
}

/** A toggle is a `:::details` block, whose words are Markdown: `toMarkdown` writes them. */
function readToggles(root: Document, toMarkdown: (html: string) => string) {
  for (const details of [...root.querySelectorAll("details")].reverse()) {
    const summary = details.querySelector(":scope > summary");
    const title = (summary?.textContent ?? "").replace(/\s+/g, " ").trim().replace(/"/g, "\u201D");
    summary?.remove();
    const body = toMarkdown(details.innerHTML).trim();
    const block = root.createElement("div");
    block.setAttribute("data-directive", "");
    block.setAttribute("name", "details");
    block.setAttribute("source", `:::details "${title || "Details"}"\n${body}\n:::`);
    details.replaceWith(block);
  }
}

/** GitHub names a code block's language on the box around it. */
function readLanguages(root: Document) {
  for (const box of root.querySelectorAll('[class*="highlight-source-"]')) {
    const language = /highlight-source-([\w+#-]+)/.exec(box.className)?.[1];
    if (language) box.querySelector("pre")?.classList.add(`language-${language}`);
  }
}

/** Google Docs wraps the copy in a `<b>` and ends it with a `<br>`, which would arrive as an empty line. */
function dropStrayBreaks(root: Document) {
  for (const br of root.querySelectorAll("body > br, body > b > br")) if (br.parentElement?.querySelector(`:scope > :is(${BLOCKS})`)) br.remove();
}

export function readPastedHtml(html: string, toMarkdown: (html: string) => string): string {
  // The editor's own copies are already in its terms.
  if (html.includes("data-pm-slice")) return html;
  const root = new DOMParser().parseFromString(html, "text/html");
  readLanguages(root);
  readTasks(root);
  readCallouts(root);
  readToggles(root, toMarkdown);
  dropStrayBreaks(root);
  return root.body.innerHTML;
}
