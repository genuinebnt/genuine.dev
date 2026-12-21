import { exportFileName, transcriptMarkdown } from "./chatText";

type Said = { role: "me"; text: string } | { role: "bot"; view: { text: string } };

/** Downloads the conversation as a Markdown file: the owner's questions as quotes, the answers as written. */
export function downloadConversation(title: string, turns: Said[]): void {
  const markdown = transcriptMarkdown(
    title,
    turns.map((turn) => ({ role: turn.role, text: turn.role === "me" ? turn.text : turn.view.text })),
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
  link.download = exportFileName(title);
  link.click();
  URL.revokeObjectURL(link.href);
}
