import { pageKind, type PageKind } from "./looking";

/**
 * What the assistant can be asked to do from where the owner is (docs/redesign board 16, M102). One list feeds the panel's quick
 * chips and the command palette's agent rows, so the two never offer different things. `prompt` is what is sent, in the owner's
 * voice; an action that ends with an open question (`ask`) waits for the owner to finish the sentence.
 */
export type AgentAction = {
  id: string;
  label: string;
  prompt: string;
  /** The prompt is a sentence to finish, not a request to send. */
  ask?: boolean;
  /** A long run: it carries on in the jobs tray. */
  tray?: boolean;
};

const EVERYWHERE: AgentAction[] = [
  { id: "analytics-week", label: "What changed in analytics this week", prompt: "What changed in my analytics this week?" },
];

const BY_PAGE: Record<PageKind, AgentAction[]> = {
  library: [
    { id: "stale-posts", label: "Find stale posts", prompt: "Which of my drafts have gone longest without an edit?" },
    { id: "check-links", label: "Check all links", prompt: "Check the links in my drafts and tell me which are broken.", tray: true },
    { id: "plan-week", label: "Plan next week", prompt: "Plan what to publish next week from my drafts and scheduled posts." },
    { id: "drafts-about", label: "Find drafts about…", prompt: "Find my drafts about ", ask: true },
  ],
  editor: [
    { id: "summarise", label: "Summarise this post", prompt: "Summarise the draft I have open in two sentences." },
    { id: "check-links", label: "Check links", prompt: "Check the links in the draft I have open and tell me which are broken.", tray: true },
    { id: "related", label: "Suggest related posts", prompt: "Suggest posts of mine that relate to the draft I have open." },
  ],
  reader: [
    { id: "summarise-read", label: "Summarise this post", prompt: "Summarise the post I am reading in two sentences." },
    { id: "check-claims", label: "Check the claims", prompt: "Check the claims in the post I am reading and tell me which have no figure or source." },
  ],
  analytics: [{ id: "top-posts", label: "Which posts do readers finish?", prompt: "Which of my posts do readers finish most often?" }],
  settings: [],
  other: [],
};

/** The actions for the page at `pathname`, the page's own first. */
export function actionsFor(pathname: string): AgentAction[] {
  const own = BY_PAGE[pageKind(pathname)];
  return [...own, ...EVERYWHERE.filter((action) => !own.some((item) => item.id === action.id))];
}
