// Ten writing jobs on a real model, each held to rules (docs/AI-LIVE-FLOWS.md, "The writing check"). It talks to a running
// API whose Settings > AI hold a provider and a key, and leaves nothing behind but the calls in the usage log. Usage:
//   API=http://localhost:3001 PASSPHRASE=... node frontend/parity/live/writing-check.mjs
// ONLY="chart|question" runs the jobs whose name holds one of the words. REPORT=<file> writes the result as Markdown, KEEP=1
// leaves the drafts. AI_KEY with AI_PROVIDER and AI_MODEL are put into those settings first, with AI_CAP_CENTS (300) as the most
// the check may spend: for a database made for it, never for the site's own. AI_LIGHT_MODEL, with AI_LIGHT_PROVIDER and AI_LIGHT_KEY
// when it is another provider's, tries the two models as Settings > AI > Auto splits the work. AT_ONCE=4 does four jobs at a time, for a key that
// allows it. A job that fails is tried once more: a model does not answer the same way twice. Exit code 1 when a job failed both
// times, 2 when the check could not run or the provider stopped answering.
import { readFileSync, writeFileSync } from "node:fs";
import { signIn } from "../owner.mjs";
import { JOBS } from "./writing/jobs.mjs";

const API = process.env.API ?? "http://localhost:3001";
const TRIES = Number(process.env.TRIES ?? 2);
const JOB_LIMIT_MS = 8 * 60_000;
/** Classes of a run the provider ended, which say nothing about the assistant, and how often such a try is made again. */
const PROVIDER_FAULTS = ["transient", "timeout", "rate_limited"];
const PATIENCE = 3;
const QUIET_MS = 60_000;

const POST = {
  title: "Timer wheels: how one thread keeps a million timeouts without a heap",
  // As a plan once left it, cut in the middle of a sentence.
  summary: "Most network timeouts are cancelled before they fire, so a binary heap spends its effort ordering timers that will never run. This article turns a timer wheel step by step, and ends with the cases where",
  body: readFileSync(new URL("writing/post.md", import.meta.url), "utf8").trim(),
};

const owner = await signIn(API, process.env.PASSPHRASE ?? "").catch(() => null);
if (!owner) {
  console.error(`Could not sign in at ${API}. Set API and PASSPHRASE.`);
  process.exit(2);
}

async function send(method, path, body) {
  const response = await fetch(`${API}/api/admin/${path}`, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${owner.token}` },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${method} ${path} answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
  return response;
}

const call = async (method, path, body) => {
  const text = await (await send(method, path, body)).text();
  return text ? JSON.parse(text) : null;
};

if (process.env.AI_KEY) {
  const provider = process.env.AI_PROVIDER;
  const light = process.env.AI_LIGHT_MODEL ?? null;
  const lightProvider = light && (process.env.AI_LIGHT_PROVIDER ?? provider);
  const keys = { ...(process.env.AI_LIGHT_KEY && { [lightProvider]: process.env.AI_LIGHT_KEY }), [provider]: process.env.AI_KEY };
  const features = await call("GET", "ai/features");
  await call("PUT", "ai/settings", { provider, api_keys: keys, model: process.env.AI_MODEL, fast_provider: lightProvider, fast_model: light, thinking: "normal", sharing: { own_work: light ? "auto" : "main" } });
  await call("PUT", "ai/features", { ...features, monthly_cap_cents: Number(process.env.AI_CAP_CENTS ?? 300), selection_only: false, features: features.features.map((one) => ({ ...one, on: true })) });
}
const refused = await call("POST", "ai/test", {}).then(() => null, (error) => error.message);
if (refused) {
  console.error(`The model does not answer, so nothing was checked. ${refused}`);
  process.exit(2);
}

const readPost = async (slug) => {
  const doc = await call("GET", `docs/${slug}`);
  return { summary: doc.summary, body: doc.body_markdown.trim() };
};

/** What the editor sends along with a message (`editorContext.ts`). */
const beside = (slug, post) =>
  `The owner has the admin open at: Editing ${slug}.\n\nThe draft open in the editor:\nTitle: ${POST.title}\nAddress: ${slug}\nStatus: draft\nKind: post\nTags: timers, rust\nSummary: ${post.summary}\n\n${post.body}`;

/** Asks the assistant beside the open post and says yes to every card, as an owner who agrees with everything. */
async function runAssistant(slug, post, prompt) {
  const response = await send("POST", "agent/runs", { prompt, thread: null, mode: "edit", context: beside(slug, post), context_outside: false, open: { document: slug } });
  const seen = { answer: "", tools: [], models: [], run: null, failed: null, waited: 0 };
  let id = null;
  let buffer = "";
  const reply = (action, body) => send("POST", `agent/runs/${id}/${action}`, body);
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    const lines = (buffer + chunk).split("\n");
    buffer = lines.pop();
    for (const line of lines.filter((text) => text.trim())) {
      const frame = JSON.parse(line);
      if (frame.t === "started") id = frame.run;
      if (frame.t === "text") seen.answer += frame.text;
      if (frame.t === "answering") seen.models.push(frame.model);
      if (frame.t === "waiting") seen.waited += frame.ms;
      if (frame.t === "finished") seen.run = frame.run;
      if (frame.t === "failed") seen.failed = frame.message;
      const effect = frame.t === "effect" ? frame.effect : null;
      if (effect?.effect === "run_tool") seen.tools.push(effect.call.tool);
      if (effect?.effect === "request_owner") await reply("decision", { call: effect.call.id, approve: true });
      if (effect?.effect === "run_tool" && effect.site === "client") await reply("tool_result", { call: effect.call.id, ok: false, message: "No page is open in this check. Read the post with the docs tools." });
    }
  }
  return seen;
}

/** Lets the server plan and write a piece from one idea, as the plan's "Write all of it" does. */
async function draftFrom(brief) {
  let job = await call("POST", "drafting/jobs", brief);
  job = await call("POST", `drafting/jobs/${job.id}/start`, { parts: "all" });
  const until = Date.now() + JOB_LIMIT_MS;
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  // The job waits when a key has given all it may in a minute, which the owner's "Go on" ends.
  const spent = () => job.state === "paused" && /requests a minute/.test(job.pause_reason ?? "");
  while ((job.state === "writing" || spent()) && Date.now() < until) {
    if (spent()) {
      await pause(QUIET_MS);
      job = await call("POST", `drafting/jobs/${job.id}/resume`, {});
    }
    await pause(3_000);
    job = await call("GET", `drafting/jobs/${job.id}`);
  }
  return job;
}

const brokenBlocks = async (body) => (await call("POST", "preview", { body })).diagnostics.map((one) => `a block does not render: ${one.message}`);

const ended = ({ run, failed }) => {
  if (failed) return [`the run broke: ${failed}`];
  if (!run) return ["the run never ended"];
  return run.state.state === "done" ? [] : [`the run ended ${run.state.state}: ${run.state.reason?.rule ?? run.state.class ?? "no reason"}`];
};

async function attempt(job, number) {
  const began = Date.now();
  const slug = `writing-check-${began.toString(36)}-${JOBS.indexOf(job)}-${number}`;
  const made = [];
  const took = () => Math.round((Date.now() - began) / 1000);
  try {
    if (job.idea) {
      const written = await draftFrom(job.idea);
      made.push(...written.parts.flatMap((part) => part.slug ?? []));
      if (written.state !== "done" || !made[0]) return { problems: [`the job ended ${written.state}${written.pause_reason ? `: ${written.pause_reason}` : ""}`], seconds: took() };
      const after = await readPost(made[0]);
      return { problems: [...job.judge({ after, job: written }), ...(await brokenBlocks(after.body))].filter(Boolean), seconds: took() };
    }
    await call("POST", "docs", { slug, kind: "post", status: "draft", metadata: { tags: ["timers", "rust"], topic: "systems" }, ...POST });
    made.push(slug);
    const before = await readPost(slug);
    const seen = await runAssistant(slug, before, job.ask);
    const after = await readPost(slug);
    if (seen.run?.state.state === "failed" && PROVIDER_FAULTS.includes(seen.run.state.class)) return { unanswered: true };
    const problems = [...ended(seen), ...job.judge({ before, after, answer: seen.answer }), ...(await brokenBlocks(after.body))].filter(Boolean);
    return { problems, seconds: took(), steps: seen.run?.steps, dollars: (seen.run?.usage.cost_micros ?? 0) / 1e6, models: seen.models, tools: seen.tools, answer: seen.answer };
  } catch (error) {
    if (/ answered 429: /.test(error.message)) return { unanswered: true };
    return { problems: [String(error.message)], seconds: took() };
  } finally {
    if (!process.env.KEEP) for (const one of made) await call("DELETE", `docs/${one}`).catch(() => {});
  }
}

/** One try, made again after a pause when the provider was too busy to finish it. */
async function answered(job, number) {
  for (let asked = 1; asked <= PATIENCE; asked += 1) {
    const result = await attempt(job, number);
    if (!result.unanswered) return result;
    console.log(`busy ${job.name}: the provider stopped answering`);
    if (asked < PATIENCE) await new Promise((resolve) => setTimeout(resolve, QUIET_MS));
  }
  console.error("The provider does not keep up, so the check stops here.");
  process.exit(2);
}

const told = ({ seconds, steps, dollars, models = [] }) => [`${seconds} s`, steps && `${steps} steps`, dollars && `$${dollars.toFixed(3)}`, models.join(", then ")].filter(Boolean).join(", ");

const wanted = process.env.ONLY?.split("|") ?? [""];
const jobs = JOBS.filter((one) => wanted.some((words) => one.name.includes(words)));
const rows = [];
let started = 0;

async function judgeNext() {
  const at = started++;
  if (at >= jobs.length) return;
  const job = jobs[at];
  const tries = [];
  while (tries.length < TRIES && !tries.some((one) => one.problems.length === 0)) {
    const result = await answered(job, tries.length);
    tries.push(result);
    console.log(`${result.problems.length === 0 ? "ok  " : "FAIL"} ${job.name} (${told(result)})`);
    for (const problem of result.problems) console.log(`       ${problem}`);
    if (process.env.VERBOSE) console.log(`       tools: ${(result.tools ?? []).join(" ")}\n       answer: ${(result.answer ?? "").slice(0, 600)}`);
  }
  rows[at] = { job, tries, passed: tries.at(-1).problems.length === 0 };
  await judgeNext();
}

await Promise.all(Array.from({ length: Number(process.env.AT_ONCE ?? 1) }, judgeNext));

const passed = rows.filter((row) => row.passed).length;
const spent = rows.flatMap((row) => row.tries).reduce((sum, one) => sum + (one.dollars ?? 0), 0);
const last = `${passed} of ${rows.length} jobs passed${spent > 0 ? `, about $${spent.toFixed(2)} besides the article` : ""}`;
console.log(last);
if (process.env.REPORT) {
  const cell = (text) => text.replaceAll("|", "\\|").replaceAll("\n", " ");
  const lines = rows.map(({ job, tries, passed: ok }) => `| ${cell(job.name)} | ${ok ? (tries.length > 1 ? "passed the second time" : "passed") : "**failed**"} | ${told(tries.at(-1))} | ${cell(tries.flatMap((one) => one.problems).join("; "))} |`);
  writeFileSync(process.env.REPORT, `## Writing check\n\n${last}\n\n| Job | Result | Took | What was wrong |\n|---|---|---|---|\n${lines.join("\n")}\n`);
}
process.exit(passed === rows.length && rows.length > 0 ? 0 : 1);
