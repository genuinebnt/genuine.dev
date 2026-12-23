// The owner's side of the reading cards: the same question a visitor sends to the reading companion, put to the owner's own
// assistant, so its answer is a conversation that opens where every other one does.

import type { AskOptions } from "../agent/ask";
import type { CompanionRequest } from "./client";

export type OwnerQuestion = { prompt: string } & Pick<AskOptions, "context" | "open" | "mode">;

const SHOWN_SELECTION = 300;

/** What the owner reads as their question in the conversation. */
function promptOf(request: CompanionRequest): string {
  const question = request.question?.trim() ?? "";
  switch (request.task) {
    case "ask":
      return question;
    case "tldr":
      return request.through ? `Give me the short version of this post so far, up to and including the section “${request.through}”.` : "Give me the short version of this post.";
    case "explain": {
      const selection = request.selection?.trim() ?? "";
      return `Explain this passage from the post: “${selection.length > SHOWN_SELECTION ? `${selection.slice(0, SHOWN_SELECTION)}…` : selection}”`;
    }
    case "path":
      return `Make me a reading path: ${question}`;
  }
}

function aboutOf(request: CompanionRequest): string {
  if (request.slug) return `The owner is reading the post with the slug ${request.slug} on the public site and asks about it. Read it first, answer from it, and say which section the answer is in.`;
  if (request.series) return `The owner is on the public page of the series with the slug ${request.series} and asks about it. Read its published parts first, answer from them, and link the parts you name.`;
  return "The owner asks for a reading path on the public site. Pick three to six published posts of this site in the order to read them, link each one, and say in a line why it is there. Name only posts you found on the site.";
}

/** A card's question as one for the assistant. It is only read about, so the run may not propose changes. */
export function ownerQuestion(request: CompanionRequest): OwnerQuestion {
  const passage = request.selection?.trim();
  return {
    prompt: promptOf(request),
    // A page can quote other people, so words picked on it are handed over as words from outside.
    context: passage ? { text: `${aboutOf(request)}\n\nThe passage they picked:\n${passage}`, outside: true } : { text: aboutOf(request), outside: false },
    open: request.slug ? { document: request.slug } : request.series ? { series: request.series } : undefined,
    mode: "ask",
  };
}
