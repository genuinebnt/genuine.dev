/**
 * Drafting from one idea (`/api/admin/drafting`): a job asks for choices, plans, writes a section at a time on the server and
 * leaves drafts. The chat shows one card for it, under the answer that offered it.
 */
import { clockText, type ProgressStatus, type ProgressStep, type ProgressWait } from "./agent/progress";
import { ownerFetch } from "./auth/session";

export type Make = "series" | "article" | "wiki";
export type Depth = "short" | "deep" | "book";
export type JobState = "asking" | "planned" | "writing" | "paused" | "stopped" | "done";
export type SectionState = "waiting" | "writing" | "done" | "failed";

export type Section = { title: string; about: string; blocks: string[]; state: SectionState; words: number; note: string | null };
export type Part = { title: string; promise: string; slug: string | null; sections: Section[] };

export type Job = {
  id: string;
  run_id: string | null;
  state: JobState;
  pause_reason: string | null;
  resume_at: string | null;
  stop_after: number | null;
  title: string;
  make: Make;
  topic: string;
  idea: string;
  chosen: Make | null;
  audience: string;
  audiences: string[];
  depth: Depth;
  words_per_section: number;
  started_at: string | null;
  finished_at: string | null;
  parts: Part[];
  live: { part: number; position: number; since: string; heard_at: string; text: string; reading: string | null } | null;
};

export type JobSummary = { id: string; run_id: string | null; state: JobState };

export type Choices = { make: Make | null; audience: string; depth: Depth; notes: string };

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await ownerFetch(`/api/admin/drafting/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) {
    const said = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(said?.error ?? "That didn't work. Try again in a moment.");
  }
  return (await res.json()) as T;
}

export const jobsOfRuns = (runs: string[]) => call<JobSummary[]>(`jobs?runs=${runs.map(encodeURIComponent).join(",")}`);
export const getJob = (id: string) => call<Job>(`jobs/${id}`);
export const choose = (id: string, choices: Choices) => call<Job>(`jobs/${id}/brief`, choices);
export const startJob = (id: string, parts: "first" | "all") => call<Job>(`jobs/${id}/start`, { parts });
export const moveJob = (id: string, move: "pause" | "resume" | "stop" | "retry") => call<Job>(`jobs/${id}/${move}`, {});

/** How long a part comes out at each depth, as the questions card says it. */
export const DEPTHS: { id: Depth; label: string; says: string }[] = [
  { id: "short", label: "Short", says: "Short is about 900 words a part" },
  { id: "deep", label: "Deep", says: "Deep is about 3,000 words a part" },
  { id: "book", label: "Book length", says: "Book length is about 8,000 words a part" },
];

export const MAKES: { id: Make; label: string }[] = [
  { id: "series", label: "Series" },
  { id: "article", label: "One article" },
  { id: "wiki", label: "Wiki pages" },
];

export const sectionsOf = (job: Job) => job.parts.flatMap((part) => part.sections);

export const plural = (n: number, word: string) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;

/** "about 15,000 words": the plan's size, rounded to what an estimate can claim. */
export function aboutWords(job: Job): string {
  const words = sectionsOf(job).length * job.words_per_section;
  const step = words >= 10_000 ? 1_000 : 100;
  return `about ${(Math.round(words / step) * step).toLocaleString("en")} words`;
}

/** The blocks a part's sections carry, each once, in the order they first appear. */
export const blocksOf = (part: Part) => [...new Set(part.sections.flatMap((section) => section.blocks))];

/** How many marks a section left for the owner (`TODO:` lines), from its note. */
export function marksIn(section: Section): number {
  const found = section.state === "done" ? /^(\d+) to check$/.exec(section.note ?? "") : null;
  return found ? Number(found[1]) : 0;
}

export const marksOf = (part: Part) => part.sections.reduce((sum, section) => sum + marksIn(section), 0);

export const wordsOf = (part: Part) => part.sections.reduce((sum, section) => sum + section.words, 0);

/** Minutes left at the pace so far, once one section is written; `null` before that. */
export function minutesLeft(job: Job, now: number): number | null {
  const sections = sectionsOf(job);
  const done = sections.filter((section) => section.state === "done").length;
  const planned = job.stop_after === null ? sections.length : job.parts.slice(0, job.stop_after).flatMap((part) => part.sections).length;
  if (done === 0 || !job.started_at || planned <= done) return null;
  const each = (now - Date.parse(job.started_at)) / done;
  return Math.max(1, Math.round((each * (planned - done)) / 60_000));
}

/**
 * The end of what the model has written of the section in hand, as words to read: a figure or code being drawn is named
 * instead of shown as source.
 */
export function liveTail(text: string, limit = 260): string {
  const prose: string[] = [];
  let inside: "code" | "figure" | null = null;
  for (const line of text.split("\n")) {
    const start = line.trimStart();
    if (inside === "code") {
      if (start.startsWith("```")) inside = null;
    } else if (inside === "figure") {
      if (start.includes("</svg>")) inside = null;
    } else if (start.startsWith("```")) {
      inside = "code";
    } else if (start.startsWith("<svg")) {
      if (!start.includes("</svg>")) inside = "figure";
    } else if (start && !/^(#|:::|<|TODO:|\|)/.test(start)) {
      prose.push(start);
    }
  }
  const said = prose.join(" ").replace(/[*_`]/g, "");
  const tail = said.length > limit ? `…${said.slice(-limit).replace(/^\S*\s/, "")}` : said;
  if (!inside) return tail;
  const doing = inside === "code" ? "Writing code…" : "Drawing a figure…";
  return tail ? `${tail} ${doing}` : doing;
}

const written = (part: Part) => part.sections.filter((section) => section.state === "done").length;

/** Whether the job waits because the parts it was asked for are written and the owner has not asked for the rest. */
export const awaitsTheRest = (job: Job) =>
  job.stop_after !== null && job.parts.slice(0, job.stop_after).every((part) => part.sections.every((section) => section.state !== "waiting"));

function partSteps(job: Job, now: number): ProgressStep[] {
  const writing = job.state === "writing";
  // The part in hand: the one being written, else the first with anything left.
  const active = job.parts.findIndex((part) => part.sections.some((section) => section.state === "writing"));
  const inHand = active >= 0 ? active : job.parts.findIndex((part) => written(part) < part.sections.length);
  return job.parts.map((part, index) => {
    const sections = part.sections.map((section, position): ProgressStep => {
      const busy = writing && section.state === "writing";
      const live = busy && job.live?.part === index && job.live.position === position ? job.live : null;
      return {
        id: `${index}.${position}`,
        label: section.title,
        state: section.state === "done" ? "done" : section.state === "failed" ? "failed" : busy ? "running" : "queued",
        note: live ? `${live.reading === null ? "writing" : "reading"} · ${clockText(now - Date.parse(live.since))}` : (section.note ?? undefined),
        live: live?.reading ?? (live?.text ? liveTail(live.text) : undefined),
      };
    });
    const complete = written(part) === part.sections.length;
    return {
      id: String(index),
      label: `${index + 1} · ${part.title}`,
      state: complete ? "done" : sections.some((s) => s.state === "running") ? "running" : sections.some((s) => s.state === "failed") ? "failed" : "queued",
      href: part.slug && written(part) > 0 ? `/admin/edit/${part.slug}` : undefined,
      steps: sections,
      folded: index !== inHand,
    };
  });
}

/** A job that is being written, or waits, as the assistant's progress card draws it. */
export function draftingStatus(job: Job, now: number): ProgressStatus {
  const all = sectionsOf(job);
  const count = `${all.filter((section) => section.state === "done").length} of ${plural(all.length, "section")}`;
  const base = { startedAt: job.started_at ? Date.parse(job.started_at) : now, steps: partSteps(job, now) };
  const title = `“${job.title}”`;
  if (job.state === "writing") {
    const left = minutesLeft(job, now);
    return { ...base, state: "working", doing: `Writing ${title}`, count: left === null ? count : `${count} · about ${left} min left` };
  }
  if (job.state === "stopped") return { ...base, state: "stopped", doing: title, count, endedAt: base.startedAt };
  const resumesAt = job.resume_at ? Date.parse(job.resume_at) : undefined;
  const wait: ProgressWait = {
    why: resumesAt === undefined ? "paused" : "rate_limit",
    resumesAt,
    detail: [job.pause_reason, "Everything written so far is saved."].filter(Boolean).join(" "),
  };
  return { ...base, state: "paused", doing: title, count, wait };
}
