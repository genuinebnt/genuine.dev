import type { IconName } from "../../components/admin/assistant/icons";
import { welcomeKind, type WelcomeKind } from "./welcome";

/**
 * What the assistant can be asked to do from where the owner is (docs/redesign board 16, M102). One list feeds the panel's starter
 * cards, its quick chips and the command palette's agent rows, so they never offer different things. `prompt` is what is sent, in the owner's
 * voice; an action that ends with an open question (`ask`) waits for the owner to finish the sentence.
 */
export type AgentAction = {
  id: string;
  label: string;
  /** One line saying what it gives, under the label on the empty pane's starter card. */
  hint: string;
  icon: IconName;
  prompt: string;
  /** The prompt is a sentence to finish, not a request to send. */
  ask?: boolean;
  /** A long run: it carries on in the jobs tray. */
  tray?: boolean;
};

const EVERYWHERE: AgentAction[] = [
  { id: "analytics-week", label: "What changed in analytics this week", hint: "Views, reading and what moved", icon: "chart", prompt: "What changed in my analytics this week?" },
];

/** Starters for a page that has no three of its own. */
const GENERAL: AgentAction[] = [
  { id: "recent-posts", label: "What did I publish recently?", hint: "Your latest posts", icon: "book", prompt: "What are my five most recent published posts?" },
  { id: "post-about", label: "Find a post about…", hint: "Search your published writing", icon: "search", prompt: "Do I have a post about ", ask: true },
];

const BY_PAGE: Record<WelcomeKind, AgentAction[]> = {
  explore: [
    { id: "missing-links", label: "Find missing links", hint: "Posts that should point at each other", icon: "link", prompt: "Which of my posts should link to each other but do not yet?" },
    { id: "thin-corners", label: "Spot the thin corners", hint: "Topics with few posts and connections", icon: "graph", prompt: "Which topics in my posts have only one post or few connections?" },
    { id: "write-next", label: "Suggest what to write next", hint: "Gaps between what you have covered", icon: "book", prompt: "Looking at how my posts connect, what should I write next?" },
  ],
  library: [
    { id: "stale-posts", label: "Find stale posts", hint: "Drafts left untouched longest", icon: "clock", prompt: "Which of my drafts have gone longest without an edit?" },
    { id: "check-links", label: "Check all links", hint: "Broken links in your drafts", icon: "link", prompt: "Check the links in my drafts and tell me which are broken.", tray: true },
    { id: "plan-week", label: "Plan next week", hint: "From drafts and scheduled posts", icon: "calendar", prompt: "Plan what to publish next week from my drafts and scheduled posts." },
    { id: "drafts-about", label: "Find drafts about…", hint: "Search your drafts", icon: "search", prompt: "Find my drafts about ", ask: true },
  ],
  editor: [
    { id: "summarise", label: "Summarise this post", hint: "Two sentences", icon: "lines", prompt: "Summarise the draft I have open in two sentences." },
    { id: "check-links", label: "Check links", hint: "Which ones are broken", icon: "link", prompt: "Check the links in the draft I have open and tell me which are broken.", tray: true },
    { id: "related", label: "Suggest related posts", hint: "Yours that belong beside this one", icon: "graph", prompt: "Suggest posts of mine that relate to the draft I have open." },
  ],
  reader: [
    { id: "summarise-read", label: "Summarise this post", hint: "Two sentences", icon: "lines", prompt: "Summarise the post I am reading in two sentences." },
    { id: "check-claims", label: "Check the claims", hint: "Which lack a figure or source", icon: "shield", prompt: "Check the claims in the post I am reading and tell me which have no figure or source." },
    { id: "like-this", label: "Find posts like this", hint: "Yours that relate to it", icon: "graph", prompt: "Which of my other posts relate to the one I am reading?" },
  ],
  analytics: [
    { id: "top-posts", label: "Which posts do readers finish?", hint: "What holds attention", icon: "people", prompt: "Which of my posts do readers finish most often?" },
    { id: "reader-sources", label: "Where do readers come from?", hint: "The last month's sources", icon: "search", prompt: "Where did my readers come from this month?" },
  ],
  settings: [{ id: "explain-settings", label: "What do these settings do?", hint: "In plain words", icon: "gear", prompt: "What do the settings on this page do?" }],
  other: [],
};

const unique = (actions: AgentAction[]) => actions.filter((action, index) => actions.findIndex((other) => other.id === action.id) === index);

/** The actions for the page at `pathname`, the page's own first. */
export function actionsFor(pathname: string): AgentAction[] {
  return unique([...BY_PAGE[welcomeKind(pathname)], ...EVERYWHERE]);
}

/** The three an empty pane offers as cards: the page's own, then the site-wide ones. */
export function starterActions(pathname: string): AgentAction[] {
  return unique([...actionsFor(pathname), ...GENERAL]).slice(0, 3);
}
