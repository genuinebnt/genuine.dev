import { exportFileName, transcriptMarkdown } from "./chatText";
import type { Reply } from "./reply";

type Said = { role: "me"; text: string; reply?: Reply } | { role: "bot"; view: { text: string } };

/** Downloads the conversation as a Markdown file: the owner's questions as quotes, the answers as written. */
export function downloadConversation(title: string, turns: Said[]): void {
  const markdown = transcriptMarkdown(
    title,
    turns.map((turn) => (turn.role === "me" ? { role: turn.role, text: turn.text, quote: turn.reply?.quote ?? undefined } : { role: turn.role, text: turn.view.text })),
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
  link.download = exportFileName(title);
  link.click();
  URL.revokeObjectURL(link.href);
}
