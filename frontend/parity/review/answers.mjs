/**
 * What the model would answer, for the click-through check: the cards that show an AI result only exist once there is
 * one, so without an answer they were never looked at. Each answer is made from what the request sent (a phrase of the
 * draft, the paragraph's own words), because the editor drops an answer that quotes something the draft does not say.
 */
const WHY = "It says the same thing twice, and the second time is the clearer one of the two.";

const parsed = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return [];
  }
};
const lines = (label, texts) => texts.map((text) => `${label}: ${text}`).join("\n");
/** The first paragraph of plain prose in some Markdown, which is a safe thing to quote back. */
const prose = (markdown) => markdown.split(/\n\s*\n/).find((block) => /^[A-Z][^|`:<\[*]{40,}/.test(block.trim()))?.trim() ?? markdown.trim().slice(0, 80);
const phrase = (markdown) => prose(markdown).split(/\s+/).slice(0, 4).join(" ");
const shorter = (text) => text.replace(/\b(very|really|just|simply|actually|that)\s+/gi, "").replace(/\.\s+[^.]*\.$/, ".");
const reworded = (text) => `In short: ${text}`;

const SPEC = {
  direction: "right",
  title: "A request walks the list before it reaches the disk",
  desc: "The lookup goes to the map first and only reads the page when the map has no entry.",
  nodes: [
    { id: "lookup", label: "Lookup", tone: "acc" },
    { id: "map", label: "Map of page ids", tone: "fnc" },
    { id: "disk", label: "Disk", tone: "dim" },
  ],
  edges: [
    { from: "lookup", to: "map", label: "asks" },
    { from: "map", to: "disk", label: "misses", dashed: true },
  ],
};

/**
 * The names a comparison gives the changed figure and the author's own. The site shows the two in an order it tosses a coin for, so a
 * made-up verdict has to look which one holds what the change `added`, or the screen differs from one run to the next.
 */
export const namesOf = (figures, added) => (added.test(figures.split("\n\nV2:\n")[0]) ? ["V1", "V2"] : ["V2", "V1"]);
/** Words every made-up change to a figure below puts in it. */
const ADDED = /, again|Look at the box on the left|What to look at first/;

/** Matched in order against the instruction; the first that fits answers. */
const COMPOSE = [
  [/lines that start "TITLE: "/, () => `${lines("TITLE", ["An LRU cache with no Rc and no RefCell", "The list is easy; the borrow checker is not", "Why does a linked list need an arena?", "Every operation in constant time", "Lists without pointers"])}\n${lines("OPENING", ["Every Rust programmer meets the same wall the first time a list needs two links.", "The textbook answer reaches for two wrappers at once, and that is where it goes wrong.", "A cache looks like an afternoon of work until the second pointer.", "You can hold an index forever; you cannot hold a reference that long.", "The simplest version turned out to be the fastest one too."])}`],
  [/starting "ONE: "/, () => `${lines("ONE", ["An LRU cache keeps its links as indexes into one vector, so nothing has to be shared or counted."])}\n${lines("THREE", ["Two wrappers around every node hide the ownership instead of settling it.", "An index into a vector is a link the borrow checker has nothing to say about.", "Get, put and evict each touch a fixed number of slots."])}`],
  [/X thread about this post/, () => ["A linked list in Rust is where most people meet the borrow checker for real.", "The usual fix wraps every node twice. It compiles, and it moves the errors to run time.", "Keep the nodes in one vector and let the links be indexes. Nothing is shared, so nothing has to be counted."].join("\n---\n")],
  [/LinkedIn post about this post/, () => "A linked list in Rust is where most people meet the borrow checker for real.\n\nThe usual fix wraps every node twice. It compiles, and it moves the errors to run time.\n\nKeeping the nodes in one vector is shorter and faster.\n\n#rust #datastructures"],
  [/newsletter blurb/, () => "This week: an LRU cache with no shared ownership at all. The links are indexes into one vector, which is less code than the textbook answer and has nothing left to go wrong at run time."],
  [/cutting a technical blog post/, (text) => JSON.stringify(parsed(text).map(({ id, text: own }) => ({ id, text: shorter(own) })))],
  [/JSON array of paragraphs/, (text) => JSON.stringify(parsed(text).map(({ id, text: own }) => ({ id, text: reworded(own) })))],
  [/reader meeting a technical blog post cold/, (text) => JSON.stringify(parsed(text).slice(0, 3).map(({ id, heading }) => ({ id, question: `Why not keep the ${heading ? "older" : "simpler"} approach when the capacity never grows past one page of memory?` })))],
  [/series of technical blog posts consistent/, () => JSON.stringify({ recap: "Last time, the cache counted how often each key was read and kept the busy ones.", next: "Next, the same arena holds two lists instead of one.", synonyms: [{ here: "slot", there: "cell", part: 1 }] })],
  [/compare a draft with what its author says/, (text) => {
    const { sections = [], promise } = parsed(text);
    return JSON.stringify({ sections: sections.map(({ id, purpose }) => (purpose ? { id, met: false, why: WHY, at: null } : { id, suggest: "Show how an index stands in for a pointer without borrowing anything." })), promise: promise ? { met: false, part: promise.split(" ").slice(-3).join(" "), why: WHY } : undefined });
  }],
  [/could link to one of those posts/, (text) => {
    const [posts, draft = ""] = text.split("\n\nDocument:\n");
    return JSON.stringify([...posts.matchAll(/^(\S+) \| /gm)].slice(0, 1).map(([, slug]) => ({ phrase: phrase(draft), slug, why: WHY })));
  }],
  [/ONLY a JSON array of \d+ strings/, (text) => JSON.stringify([shorter(text), reworded(text), `${text} That is the whole trade.`])],
  [/three pictures that explain the text/, () => JSON.stringify({
    best: 0,
    pictures: [
      { kind: "flow", why: "Best for seeing what is asked, and what the question goes to next.", ...SPEC },
      { kind: "sequence", why: "Best for the order: the map answers before the disk is asked.", people: ["Lookup", "Map of page ids", "Disk"], messages: [{ from: "Lookup", to: "Map of page ids", text: "is the page here?" }, { from: "Map of page ids", to: "Disk", text: "no, read it" }, { from: "Disk", to: "Lookup", text: "the page", reply: true }] },
      { kind: "compare", why: "Best for one path against the other.", columns: ["In the map", "Not in the map"], rows: [{ name: "Asked", cells: ["the map", "the map, then the disk"] }, { name: "Read", cells: ["nothing", "one page"] }] },
    ],
  })],
  [/^The picture is a photo or a screenshot of something/, () => JSON.stringify({ drawings: [{ kind: "flow", ...SPEC, unsure: ["Disk"] }], differs: "" })],
  [/^The picture is a drawing in an article|^The (?:first )?picture is what the author photographed/, () => JSON.stringify({ problems: [] })],
  // The longest a comparison gets, with a warning under it: both have to fit a narrow column.
  [/^Two versions of one figure/, (figures) => {
    const [changed, own] = namesOf(figures, ADDED);
    return JSON.stringify({ better: changed, why: `${changed} shows what happens to a job that fails five times, which the text spends most of its words on, and ${own} stops at the worker.`, wrong: [{ in: changed, what: "The arrow back to the queue crosses the words on the one above it." }] });
  }],
  [/a sequence of drawings in it/, () => JSON.stringify({ answer: "", changes: [{ words: "Say in the first caption what the reader should look at", edits: [{ do: "caption", step: 1, text: "Look at the box on the left: nothing else moves yet" }] }] })],
  [/one drawing of boxes and arrows/, (recipe) => {
    const [, id, label] = /^(\S+) \w+: (.+)$/m.exec(recipe) ?? [];
    return JSON.stringify({ answer: id ? "" : WHY, changes: id ? [{ do: "rename", id, label: `${label.slice(0, 20)}, again` }, { do: "colour", id, tone: "warn" }] : [] });
  }],
  [/code between two fences/, () => JSON.stringify({ answer: "", changes: [{ words: "Say what the first line is for", edits: [{ do: "after", line: 1, text: "// What to look at first" }] }, { words: "Close it with a note", edits: [{ do: "after", line: 2, text: "// and what follows from it" }] }] })],
  [/one block of it|one drawing in it/, () => JSON.stringify({ answer: WHY, changes: [] })],
  [/one step at a time, to explain/, (_text, instruction) => {
    const ids = /only these ids: ([^;]+);/.exec(instruction)?.[1].split(", ") ?? [];
    return JSON.stringify({ steps: ids.slice(0, 3).map((id) => ({ do: "show", targets: [id], caption: "This part takes over from the one before it.", with_previous: false, speed: "base", easing: "standard" })) });
  }],
  [/shell command in the selection|regular expression in the selection/, (text) => JSON.stringify({ parts: text.split(/\s+/).filter(Boolean).slice(0, 5).map((part) => ({ text: part, meaning: "What this part does to the lines that reach it." })), matches: ["a1"], nonMatches: ["-"] })],
  [/time and space complexity/, () => JSON.stringify({ time: "O(1)", space: "O(n)", why: "Each call follows a fixed number of links, and there is one slot for each key." })],
  [/up to three tags/, () => "performance, memory, caching"],
  [/URL slug/, () => "lru-cache-arena-indexes"],
  [/title for a link preview/, () => "An LRU cache without shared ownership"],
];

function compose({ instruction = "", selection = "", document = "" }) {
  const answer = COMPOSE.find(([pattern]) => pattern.test(instruction))?.[1];
  const text = selection || prose(document);
  return { markdown: answer ? answer(text, instruction) : text.length > 60 ? shorter(text) : "The list keeps its links as indexes, so nothing has to be shared.", diagnostics: [], attempts: 1, directives: [] };
}

const ANSWERS = {
  "/api/admin/ai/compose": compose,
  "/api/admin/ai/visual": ({ section }) => ({
    layouts: [
      { name: "Steps", note: "Each point on a line of its own, in order.", markdown: `:::steps\n1. ${prose(section)}\n:::`, directives: ["steps"] },
      { name: "Callout", note: "The one thing to remember, set apart from the rest.", markdown: `:::callout note "The point"\n${prose(section)}\n:::`, directives: ["callout"] },
    ],
    rejected: [{ name: "Comparison", why: "The section names only one approach, so there is nothing to compare it with." }],
  }),
  "/api/admin/ai/visual/pass": ({ candidates }) => ({ places: candidates.slice(0, 4).map(({ id, markdown }) => ({ id, kind: "callout", why: "A rule the reader has to remember is easy to miss in the middle of a paragraph.", markdown: `:::callout note "The rule"\n${markdown}\n:::`, directives: ["callout"] })) }),
  "/api/admin/ai/split": ({ parts }) => ({ parts: parts.map(({ heading }, index) => ({ title: heading || `Part ${index + 1}`, recap: index ? "Last time, the links became indexes into one vector." : "" })) }),
  "/api/admin/ai/review/sections": ({ document }) => ({ outline: "", sections: document.split(/\n(?=## )/).slice(0, 4).map((markdown) => ({ heading: /^## (.+)/.exec(markdown)?.[1] ?? "", markdown, checks: [] })) }),
  "/api/admin/ai/review": ({ section }) => ({
    findings: [
      { kind: "wording", severity: "warn", quote: phrase(section), replacement: `In short, ${phrase(section)}`, why: WHY },
      { kind: "fact", severity: "error", quote: prose(section).split(/\s+/).slice(-5).join(" ").replace(/\.$/, ""), replacement: null, why: "Nothing in the post says where this comes from, and a careful reader will ask." },
    ],
  }),
  "/api/admin/ai/edit-fields": ({ kind, fields }) => ({
    kind,
    proposals: Object.entries(fields).filter(([, before]) => before).slice(0, 2).map(([field, before]) => ({ field, label: field[0].toUpperCase() + field.slice(1).replaceAll("_", " "), before, after: `${before} in one vector` })),
    unchanged: Object.keys(fields).slice(2, 3),
    rejected: [],
    attempts: 1,
    model: "example-model",
  }),
};

/** The body to answer a request with, or null when only an error should come back. */
export function answerFor(method, url, body) {
  const answer = method === "POST" && ANSWERS[new URL(url).pathname];
  return answer ? answer(JSON.parse(body)) : null;
}
