// The writing jobs of the real-model check. Each is asked in the words an owner would use, beside the post in `post.md`, and
// judged by rules on what the post looks like afterwards. A fault found in a trial by hand becomes a job here.
import { blocks, disturbed, files, inventedNumbers, named, rustProblem, sections, steps, summaryProblems } from "./rules.mjs";

const DRAWN = ["flow", "step-by-step", "diagram", "sequence", "mermaid"];

/** The one new block of `names` in `title`, or why there is none. */
function added(before, after, title, names) {
  const was = named(sections(before.body).get(title), ...names).map((block) => block.source);
  const now = named(sections(after.body).get(title) ?? "", ...names).filter((block) => !was.includes(block.source));
  if (now.length === 1) return { block: now[0], problems: [] };
  return { block: now[0], problems: [`${now.length} new blocks of ${names.join(", ")} in “${title}”, not one`] };
}

const only = (before, after, ...titles) => disturbed(before.body, after.body, titles).map((title) => `“${title || "the opening"}” was changed, and nobody asked for that`);

export const JOBS = [
  {
    name: "reuse the code of an earlier section, and mend the summary",
    ask: "The program in “One thread, a million timeouts” uses a BTreeMap as a stand-in for the wheel. Use the real wheel from “A small wheel in Rust” there, as one code project the reader can run. The summary also stops in the middle of a sentence: write one of at most 160 characters.",
    judge({ before, after }) {
      const title = "One thread, a million timeouts";
      const section = sections(after.body).get(title) ?? "";
      const project = named(section, "codebase")[0];
      const problems = [...only(before, after, title), ...summaryProblems(after.summary)];
      if (/BTreeMap/.test(section)) problems.push("the BTreeMap is still there");
      if (!project) return [...problems, "there is no code project in the section"];
      if (!/\bfn place\b/.test(project.source)) problems.push("the project does not hold the real wheel");
      return [...problems, rustProblem(project.source)];
    },
  },
  {
    name: "a drawing that plays, in the right section",
    ask: "In “When the heap is the better choice”, right after the paragraph that begins “Cancel is the awkward part of a heap”, add a drawing that plays: a cancelled timer stays in the heap as a dead entry until it reaches the top and is thrown away.",
    judge({ before, after }) {
      const title = "When the heap is the better choice";
      const { block, problems } = added(before, after, title, DRAWN);
      if (block && steps(block.source) < 3) problems.push(`the drawing has ${steps(block.source)} steps, fewer than three`);
      const above = (sections(after.body).get(title) ?? "").split(block?.source ?? "\0")[0].trim();
      if (block && !/dead entries\.$/.test(above)) problems.push("the drawing does not follow the paragraph it was asked for");
      return [...only(before, after, title), ...problems];
    },
  },
  {
    name: "a chart with the post's own numbers",
    ask: "Add a chart to “Wheels within wheels: watching a timer fall” that compares how far ahead each level of the wheel can hold a timer. Use only numbers the post gives.",
    judge({ before, after }) {
      const title = "Wheels within wheels: watching a timer fall";
      const { block, problems } = added(before, after, title, ["chart"]);
      const invented = block ? inventedNumbers(block.source, before.body) : [];
      if (invented.length > 0) problems.push(`the chart has numbers the post does not give: ${invented.join(", ")}`);
      return [...only(before, after, title), ...problems];
    },
  },
  {
    name: "change a drawing and keep what it had",
    ask: "In the drawing “The timer thread and its neighbours”, show what happens when the timer thread shuts down: the callers get an error back.",
    judge({ before, after }) {
      const title = "One thread, a million timeouts";
      const flowOf = (post) => named(sections(post.body).get(title) ?? "", "flow")[0]?.source ?? "";
      const boxes = (source) => [...source.matchAll(/^([\w-]+)(?: \w+)?: .+$/gm)].map((match) => match[1]);
      const [was, now] = [flowOf(before), flowOf(after)];
      const lost = boxes(was).filter((box) => !boxes(now).includes(box));
      const problems = only(before, after, title);
      if (now === was) problems.push("the drawing is as it was");
      if (lost.length > 0) problems.push(`the drawing lost ${lost.join(", ")}`);
      return problems;
    },
  },
  {
    name: "shorten one paragraph, and only that",
    ask: "Shorten the first paragraph of “The timeout that almost never fires” to at most 30 words. Leave everything else as it is.",
    judge({ before, after }) {
      const title = "The timeout that almost never fires";
      const parts = (post) => (sections(post.body).get(title) ?? "").split("\n\n");
      const [was, now] = [parts(before), parts(after)];
      const words = now[1]?.split(/\s+/).length ?? 0;
      const problems = only(before, after, title);
      if (now[1] === was[1] || words > 30) problems.push(`the paragraph has ${words} words`);
      if (now.slice(2).join("\n\n") !== was.slice(2).join("\n\n")) problems.push("more of the section was changed than its first paragraph");
      return problems;
    },
  },
  {
    name: "a block made into another kind, with its words kept",
    ask: "Turn the warning “Cancel can lose the race” into a normal paragraph without a box.",
    judge({ before, after }) {
      const title = "One thread, a million timeouts";
      const section = sections(after.body).get(title) ?? "";
      const problems = only(before, after, title);
      if (named(section, "callout").length > 0) problems.push("the box is still there");
      const said = named(sections(before.body).get(title), "callout")[0].source.split("\n")[1];
      const kept = said.split(/\W+/).filter((word) => word.length > 5 && section.includes(word)).length / said.split(/\W+/).filter((word) => word.length > 5).length;
      if (kept < 0.7) problems.push("the words of the box are gone");
      return problems;
    },
  },
  {
    name: "steps through code that is there",
    ask: "Turn the first program of the post, the one with the binary heap, into code the reader goes through a few lines at a time, with a sentence for each part. Do not change the code.",
    judge({ before, after }) {
      const title = "The timeout that almost never fires";
      const codeOf = (block) => files(block.source).map((file) => file.code.trim());
      const was = named(sections(before.body).get(title), "code").flatMap(codeOf)[0];
      const { block, problems } = added(before, after, title, ["codebase"]);
      if (block && steps(block.source) < 3) problems.push(`it has ${steps(block.source)} steps, fewer than three`);
      if (block && !codeOf(block).includes(was)) problems.push("the code is not as it was");
      if (named(sections(after.body).get(title) ?? "", "code").some((code) => codeOf(code).includes(was))) problems.push("the program stands there twice");
      return [...only(before, after, title), ...problems];
    },
  },
  {
    name: "a new section that shows and does not repeat",
    ask: "Add a section “Testing a timer without waiting” at the end: how to test the wheel by calling tick yourself, with no clock. Show it with a short piece of Rust code.",
    judge({ before, after }) {
      const title = "Testing a timer without waiting";
      const section = sections(after.body).get(title);
      const problems = only(before, after, title);
      if (!section) return [...problems, "the section is not there"];
      if ([...sections(after.body).keys()].at(-1) !== title) problems.push("the section is not at the end");
      if (blocks(section).length === 0) problems.push("nothing is shown, it is only text");
      return problems;
    },
  },
  {
    name: "a question changes nothing",
    ask: "Which section explains why a cancelled timer can still fire, and what does it say? Do not change anything.",
    judge({ before, after, answer }) {
      const problems = only(before, after);
      if (!answer.includes("One thread, a million timeouts")) problems.push("the answer does not name the section");
      return problems;
    },
  },
  {
    name: "a short article from one idea",
    idea: { idea: "Why a bloom filter can say no with certainty and yes only maybe, with a small one in Rust", audience: "Backend developers who have not met one", depth: "short", make: "article" },
    judge({ after, job }) {
      const headings = after.body.split("\n").filter((line) => line.startsWith("## "));
      const kinds = new Set(blocks(after.body).map((block) => block.name));
      const failed = job.parts.flatMap((part) => part.sections).filter((section) => section.state !== "done");
      const programs = [...named(after.body, "code"), ...named(after.body, "codebase")].filter((block) => /^```rust/m.test(block.source) && /fn main\(/.test(block.source));
      return [
        ...summaryProblems(after.summary, 200),
        ...failed.map((section) => `“${section.title}” was not written: ${section.note ?? section.state}`),
        ...(new Set(headings).size < headings.length ? ["a heading stands there twice"] : []),
        ...(kinds.size < 3 ? [`it shows things in ${kinds.size} ways, fewer than three`] : []),
        ...(programs.length === 0 ? ["there is no program to run"] : programs.map((block) => rustProblem(block.source))),
      ];
    },
  },
];
