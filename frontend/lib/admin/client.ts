import { API } from "../api";
import { AUTH_REFUSED_EVENT, ownerFetch, rememberSession } from "../auth/session";
import type { ChangeEntry } from "../changes";
import type { CoverSpec } from "../cover/spec";
import type { Layout as VisualLayout, Place as VisualPlace } from "../editor/visual";
import type { PostBrief } from "../editor/postBrief";
import type { ClaimVerdict } from "../editor/claimVerdicts";
import type { CompareReport } from "../editor/contradictions";
import type { CaseRequests } from "../editor/caseTrial";
import type { CodeOutcome, FixAttempt, FixRound } from "../editor/codeResults";
import type { OwnerGuestbookNote } from "../guestbook";
import type { DraftParagraph, LookupAnswer, LookupItem, Suggestions } from "../referenceLookup";
import type { HealthAnswer } from "../referenceHealth";
import type { DocStatus } from "../lifecycle";
import type { SeriesRecord } from "../series";
import type { PostParts } from "../agent/pointAt";
import type {
  AdminItem,
  AdminNotification,
  AdminNotificationList,
  CuttingBody,
  CuttingItem,
  DocMetadata,
  DocumentViews,
  EditDoc,
  PendingChanges,
  PublishingSlot,
  RevisionDetail,
  RevisionItem,
  SaveReq,
} from "./types";

/** Thrown by `authed` on a non-OK response. Carries the HTTP status so a
 *  caller can distinguish e.g. a 429 (rate-limited, retry later) from a 401
 *  (bad credentials) instead of every failure reading as the same generic
 *  error. Its message is a sentence a screen can show as it is: the server's
 *  own, or a plain one; the address that failed is in `request`. */
export class ApiRequestError extends Error {
  request: string;
  status: number;
  /** The server's own `{ "error": … }` sentence, when it sent one: safe to show the owner. */
  reason: string | null;
  /** The server's machine-readable `code` for a refusal a screen acts on (`edited_elsewhere`), when it sent one. */
  code: string | null;
  /** The whole JSON body of the refusal, for the fields a `code` carries. */
  body: Record<string, unknown> | null;
  constructor(request: string, status: number, reason: string | null = null, body: Record<string, unknown> | null = null) {
    super(reason ?? plainReason(status));
    this.name = "ApiRequestError";
    this.request = request;
    this.status = status;
    this.reason = reason;
    this.body = body;
    this.code = typeof body?.code === "string" ? body.code : null;
  }
}

/** What a status says when the server sent no words of its own, such as an error page from the proxy in front of it. */
function plainReason(status: number): string {
  if (status === 401) return "You're signed out. Sign in again and retry.";
  if (status === 413) return "That is too large to send.";
  if (status === 429) return "Too many requests at once. Wait a moment and try again.";
  if (status === 502 || status === 503 || status === 504) return "The server didn't answer in time. Try again in a moment.";
  return `The server answered with an error (${status}).`;
}

/** What to tell the owner when a request failed. */
export function failureReason(err: unknown, fallback: string): string {
  return err instanceof ApiRequestError && err.reason ? err.reason : fallback;
}

function jsonBody(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function errorField(body: string): string | null {
  try {
    const parsed = JSON.parse(body) as { error?: unknown };
    return typeof parsed.error === "string" ? parsed.error : null;
  } catch {
    return null;
  }
}

/** GET is the only method safe to retry blind — a POST/PUT/DELETE that threw
 *  a network error might have already landed server-side, and retrying it
 *  could double a mutation (duplicate save, duplicate message, …). Only
 *  retries a network-level failure (`fetch` itself throwing — a dropped
 *  connection, DNS blip), never a non-OK HTTP response, which is handled
 *  separately below and isn't a "the request never happened" situation. */
async function fetchWithRetry(path: string, init: RequestInit): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const attempts = method === "GET" ? 3 : 1;
  for (let attempt = 1; ; attempt++) {
    try {
      return await ownerFetch(path, init);
    } catch (err) {
      if (attempt >= attempts) throw err;
      await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
    }
  }
}

export async function authed(path: string, opts: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = {};
  // FormData (image uploads) sets its own multipart content-type with a
  // boundary — forcing application/json on top of it would break the upload.
  if (opts.body && !(opts.body instanceof FormData)) {
    headers["content-type"] = "application/json";
  }
  const res = await fetchWithRetry(path, {
    ...opts,
    headers: { ...headers, ...(opts.headers as Record<string, string>) },
    cache: "no-store",
  });
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event(AUTH_REFUSED_EVENT));
    const detail = await res.text().catch(() => "");
    throw new ApiRequestError(path, res.status, errorField(detail), jsonBody(detail));
  }
  return res;
}

export const adminList = async (): Promise<AdminItem[]> =>
  (await authed("/api/admin/docs")).json();

export const adminGet = async (slug: string): Promise<EditDoc> =>
  (await authed(`/api/admin/docs/${slug}`)).json();

/** The post as it is written on, taken apart into what a message to the assistant can point at. */
export const adminParts = async (slug: string): Promise<PostParts> =>
  (await authed(`/api/admin/docs/${encodeURIComponent(slug)}/parts`)).json();

/**
 * Saves a document. `version` is the state the editor loaded (`EditDoc.version`, or the last save's):
 * the server refuses the save with `edited_elsewhere` when another device has saved since.
 */
export const adminSave = async (req: SaveReq, version?: string | null): Promise<{ slug: string; version: string }> =>
  (
    await authed("/api/admin/docs", {
      method: "POST",
      body: JSON.stringify(req),
      headers: version ? { "if-match": version } : undefined,
    })
  ).json();

/** The owner's pending changes on a live post (plan §39): what the editor autosaves instead of the live post. */
export type WorkingCopy = {
  title: string;
  summary: string;
  body_markdown: string;
  cover_image: string | null;
  metadata: DocMetadata;
  /** The live version the copy's text was written against: the editor's `If-Match` while the copy is open. */
  base_version: string;
  live_version: string;
  /** This autosave of the copy; the next one says which it was made on top of. */
  version: string;
  /** The editor that wrote it. */
  writer: string | null;
  updated_at: string;
};

/** The pending changes on `slug`, or `null` when there are none. */
export async function adminWorkingCopy(slug: string): Promise<WorkingCopy | null> {
  try {
    return await (await authed(`/api/admin/docs/${encodeURIComponent(slug)}/working-copy`)).json();
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) return null;
    throw error;
  }
}

export type WorkingCopyFields = Pick<WorkingCopy, "title" | "summary" | "cover_image" | "metadata"> & { body: string };

/** One autosave: the text, what it was written on top of, and who writes. `copy_version` is null when there was no copy yet. */
export type WorkingCopySave = WorkingCopyFields & { base_version: string; copy_version: string | null; writer: string };

/**
 * Autosaves the pending changes of a live post; the live post is not touched. Refused as `editedElsewhere` when another editor
 * wrote the copy since.
 */
export const adminSaveWorkingCopy = async (slug: string, copy: WorkingCopySave): Promise<WorkingCopy> =>
  (await authed(`/api/admin/docs/${encodeURIComponent(slug)}/working-copy`, { method: "PUT", body: JSON.stringify(copy) })).json();

/** "Discard changes": the server sets the pending text aside, and the live post stays as it is. */
export const adminDiscardWorkingCopy = (slug: string) =>
  authed(`/api/admin/docs/${encodeURIComponent(slug)}/working-copy`, { method: "DELETE" });

/**
 * A document as the editor opens it: the live one, or for a post that is live its pending changes laid over it, holding the
 * live version they were started from so a save is still refused when the live post moved on.
 */
export const adminOpenDoc = async (slug: string): Promise<EditDoc> => (await authed(`/api/admin/docs/${encodeURIComponent(slug)}/open`)).json();

/** Where a document stands on the server now, without its body: the live version, and its pending changes when it has some. */
export type DocVersion = { version: string; saved_at: number; pending?: PendingChanges | null };

export const adminDocVersion = async (slug: string): Promise<DocVersion> =>
  (await authed(`/api/admin/docs/${encodeURIComponent(slug)}/version`)).json();

/** The refusal a save gets when the document was saved elsewhere since it was opened: who saved and when. */
export function editedElsewhere(error: unknown): { version: string; savedAt: number } | null {
  if (!(error instanceof ApiRequestError) || error.status !== 412 || error.code !== "edited_elsewhere") return null;
  const { version, saved_at: savedAt } = error.body ?? {};
  return typeof version === "string" && typeof savedAt === "number" ? { version, savedAt } : null;
}

/** One grammar/spelling issue — offsets are Unicode-codepoint counts (see `lib/editor/grammarMap.ts`). */
export interface GrammarIssue {
  start: number;
  end: number;
  kind: string;
  /** Harper's rule name, what "Turn off this rule" stores. */
  rule: string;
  message: string;
  fix: string | null;
}

export async function adminGrammarCheck(text: string): Promise<GrammarIssue[]> {
  const res = await authed("/api/admin/grammar-check", {
    method: "POST",
    body: JSON.stringify({ text }),
  });
  return res.json();
}

export interface GrammarRule {
  name: string;
  description: string;
  enabled: boolean;
}

/** The personal dictionary and every harper rule with its on/off state. */
export async function adminGrammarSettings(): Promise<{ words: string[]; rules: GrammarRule[] }> {
  return (await authed("/api/admin/grammar/settings")).json();
}

export async function adminGrammarAddWord(word: string): Promise<void> {
  await authed("/api/admin/grammar/words", { method: "POST", body: JSON.stringify({ word }) });
}

export async function adminGrammarRemoveWord(word: string): Promise<void> {
  await authed(`/api/admin/grammar/words/${encodeURIComponent(word)}`, { method: "DELETE" });
}

export async function adminGrammarSetRule(rule: string, enabled: boolean): Promise<void> {
  await authed(`/api/admin/grammar/rules/${encodeURIComponent(rule)}`, {
    method: "PUT",
    body: JSON.stringify({ enabled }),
  });
}

export type AiProviderKind = "anthropic" | "openai" | "gemini" | "openrouter" | "openai-compatible";

/** How the owner's model and the readers' share the work: whether readers may use the owner's when theirs is down, and which one does small jobs. */
export interface ModelSharing {
  readers_may_use_main: boolean;
  small_jobs: "readers" | "main";
  /** Which model does the owner's own work: `auto` has the readers' lighter one do small jobs and the other one the rest. */
  own_work: "main" | "auto";
}

/** The kinds of work the light model may be given. */
export type SmallJob = "words" | "table" | "chart" | "drawing" | "block" | "question" | "change";

/** How the light model does at one kind of job, by what the owner made of its newest work. */
export interface JobScore {
  job: SmallJob;
  decided: number;
  turned_down: number;
  /** Whether the job goes to the owner's own model for it. */
  moved: boolean;
}

export const adminJobScores = async (): Promise<JobScore[]> => (await authed("/api/admin/ai/jobs")).json();

/** The light model starts on this kind of job again, and its count begins anew. */
export const adminGiveJobBack = (job: SmallJob) => authed(`/api/admin/ai/jobs/${job}/give-back`, { method: "POST" });

/** How hard the owner's model thinks in the assistant's work; `auto` is high while a post is written or changed. */
export type Thinking = "low" | "normal" | "high" | "auto";

/** What `GET` returns — the keys are masked (`"sk-...ab12"`), never the real values. */
export interface AiSettingsView {
  provider: AiProviderKind;
  model: string;
  /** The provider of the readers' model; null when it is the same as `provider`. */
  fast_provider: AiProviderKind | null;
  /** A lighter model for readers' questions; null when the main model answers them too. `model` is empty when only this one is set. */
  fast_model: string | null;
  sharing: ModelSharing;
  thinking: Thinking;
  /** Only the providers that have a key. */
  api_keys_masked: Partial<Record<AiProviderKind, string>>;
  base_url: string | null;
}

/** What `PUT` sends. `api_keys` holds only the ones that change: a provider left out keeps its
 *  stored key, `""` clears it, a non-empty string sets it — the settings form never has to
 *  round-trip a masked display value as if it were a real key. */
export interface AiSettingsUpdate {
  provider: AiProviderKind;
  model: string;
  fast_provider: AiProviderKind | null;
  fast_model: string | null;
  sharing: ModelSharing;
  thinking: Thinking;
  api_keys: Partial<Record<AiProviderKind, string>>;
  base_url?: string | null;
}

export const adminGetAiSettings = async (): Promise<AiSettingsView> =>
  (await authed("/api/admin/ai/settings")).json();

export const adminPutAiSettings = (settings: AiSettingsUpdate) =>
  authed("/api/admin/ai/settings", { method: "PUT", body: JSON.stringify(settings) });

/** One model a provider lists; mirrors `infra::ai::model_list::Offered`. */
export interface OfferedModel {
  name: string;
  /** What it can do, where the provider says so. */
  can: { see: boolean; use_tools: boolean } | null;
}

/** What every provider with a key offers right now; mirrors `api::ai::settings::OfferedModels`. */
export interface OfferedModels {
  providers: { provider: AiProviderKind; models: OfferedModel[]; problem: string | null }[];
  /** The saved model's provider says it no longer has it. */
  main_gone: boolean;
  readers_gone: boolean;
}

export const adminOfferedModels = async (): Promise<OfferedModels> =>
  (await authed("/api/admin/ai/settings/models")).json();

export type EmbeddingProviderKind = "voyage" | "openai" | "gemini";

/** Independent of `AiSettingsView`: Anthropic has no embeddings API, so chat
 *  and embeddings are configured (and swapped) separately. Same masked-key
 *  shape as the chat settings. */
export interface EmbeddingSettingsView {
  provider: EmbeddingProviderKind;
  model: string;
  api_key_masked: string | null;
}

export interface EmbeddingSettingsUpdate {
  provider: EmbeddingProviderKind;
  model: string;
  api_key?: string;
}

export const adminGetEmbeddingSettings = async (): Promise<EmbeddingSettingsView> =>
  (await authed("/api/admin/ai/embedding-settings")).json();

export const adminPutEmbeddingSettings = (settings: EmbeddingSettingsUpdate) =>
  authed("/api/admin/ai/embedding-settings", { method: "PUT", body: JSON.stringify(settings) });

/** The web-search provider behind the assistant's research and "Suggest more"; mirrors `domain::SearchProviderKind`. */
export type ReferenceSearchProvider = "off" | "brave" | "tavily";

export interface ReferenceSearchView {
  provider: ReferenceSearchProvider;
  /** Last four characters of the stored key; the key itself never comes back. */
  api_key_masked: string | null;
  /** Sites neither search nor research may open, as bare names ("example.com" covers its subdomains). */
  skipped_sites: string[];
  /** When there are any, the only sites research may open. */
  allowed_sites: string[];
}

export const adminGetReferenceSearch = async (): Promise<ReferenceSearchView> =>
  (await authed("/api/admin/references/search-provider")).json();

/** What is left out keeps its stored value; an empty `api_key` clears the key. */
export const adminPutReferenceSearch = (update: { provider?: ReferenceSearchProvider; api_key?: string; skipped_sites?: string[]; allowed_sites?: string[] }) =>
  authed("/api/admin/references/search-provider", { method: "PUT", body: JSON.stringify(update) });

/** A switchable place AI shows up; mirrors `domain::AiFeature`. */
export type AiFeature = "rewrite" | "continue" | "passages" | "analytics" | "brief" | "companion" | "reply" | "agent" | "glossary";

/** A reply for the owner to edit and send themselves; nothing is posted. */
export async function adminDraftReply(source: "comment" | "guestbook", message: string, postTitle?: string): Promise<string> {
  const res = await authed("/api/admin/ai/reply-draft", {
    method: "POST",
    body: JSON.stringify({ source, message, post_title: postTitle ?? null }),
  });
  return ((await res.json()) as { draft: string }).draft;
}

export interface GithubDiscussion {
  title: string;
  url: string;
  comments: number;
  awaiting_reply: boolean;
  updated_at: string;
}

export interface DiscussionsPanelData {
  configured: boolean;
  repo: string | null;
  discussions: GithubDiscussion[];
}

/** The saved GitHub App, without its secrets. */
export interface DiscussionsApp {
  client_id: string;
  secret_hint: string | null;
  has_private_key: boolean;
  callback_url: string;
}

export const adminDiscussionsApp = async (): Promise<DiscussionsApp> => (await authed("/api/admin/discussions/app")).json();

/** A secret or key left out keeps the saved one. */
export const adminPutDiscussionsApp = async (update: { client_id: string; client_secret?: string; private_key?: string }): Promise<DiscussionsApp> =>
  (await authed("/api/admin/discussions/app", { method: "PUT", body: JSON.stringify(update) })).json();

/** Asks GitHub whether comments can work; resolves with the category they use. */
export const adminCheckDiscussions = async (): Promise<{ category: string }> =>
  (await authed("/api/admin/discussions/check", { method: "POST" })).json();

export const adminLibraryDiscussions = async (): Promise<DiscussionsPanelData> =>
  (await authed("/api/admin/library/discussions")).json();

export interface AiFeaturesView {
  features: { feature: AiFeature; on: boolean }[];
  monthly_cap_cents: number;
  selection_only: boolean;
  /** With `selection_only`, a figure or a code block that is asked about still goes with the section it stands in. */
  section_with_block: boolean;
  /** Questions one visitor may ask the guests' helper per hour. */
  guest_per_ip_per_hour: number;
  /** How much of the monthly cap readers may spend through the helper, in percent. */
  guest_monthly_percent: number;
  /** How many days a change the assistant made can still be undone. */
  journal_keep_days: number;
  /** The most setting changes the assistant makes in a day. */
  setting_changes_per_day: number;
  /** Apply preference changes without the Allow card, unless the run read text strangers wrote. */
  settings_without_card: boolean;
  /** The most "Suggest more" searches of outside indexes in a day. */
  reference_searches_per_day: number;
  /** The most searches of the web the assistant's research makes in a day. */
  web_searches_per_day: number;
  /** The glossary job reads changed pages on Mondays instead of as soon as they change. */
  glossary_weekly: boolean;
}

export const adminGetAiFeatures = async (): Promise<AiFeaturesView> =>
  (await authed("/api/admin/ai/features")).json();

export const adminPutAiFeatures = (features: AiFeaturesView) =>
  authed("/api/admin/ai/features", { method: "PUT", body: JSON.stringify(features) });

/** What this month has spent. Everything else about AI use is in `lib/admin/aiUsage.ts`. */
export interface AiUsageSummary {
  month_spend_usd: number;
}

export const adminGetAiUsage = async (): Promise<AiUsageSummary> =>
  (await authed("/api/admin/ai/usage")).json();

/** Sends the configured model a tiny request; resolves with the round trip in ms. */
export const adminTestAi = async (): Promise<{ latency_ms: number }> =>
  (await authed("/api/admin/ai/test", { method: "POST" })).json();

export interface ReindexProgress {
  running: boolean;
  pausing: boolean;
  done: number;
  total: number;
  failed: number;
}

export interface IndexStatus {
  pages: number;
  passages: number;
  reindex: ReindexProgress;
}

export const adminIndexStatus = async (): Promise<IndexStatus> =>
  (await authed("/api/admin/ai/reindex")).json();

export const adminReindex = async (changedOnly: boolean): Promise<ReindexProgress> =>
  (
    await authed("/api/admin/ai/reindex", {
      method: "POST",
      body: JSON.stringify({ changed_only: changedOnly }),
    })
  ).json();

export const adminPauseReindex = () => authed("/api/admin/ai/reindex/pause", { method: "POST" });

/** What the block composer is told about the draft; the server adds the directive reference and site excerpts. */
export interface AiComposeReq {
  instruction: string;
  /** The selected text; empty means "write something new at the caret". */
  selection: string;
  before: string;
  after: string;
  document: string;
  meta: PostBrief;
  /** A task on plain text (summary, alt text, tags, a draft from notes): one answer, no block checks. `selection` is the material. */
  text_only?: boolean;
  /** Asks for a line to the author on what was done, which comes back as `said`. */
  say?: boolean;
  /** `before` and `after` are the section `selection` stands in, for a block that cannot be judged without it. */
  with_section?: boolean;
  /** Pictures the instruction is about, at most two, base64. Only a model that reads them takes any (`AiGate.seesPictures`), and nothing keeps them. */
  pictures?: string[];
  /** An earlier answer the editor's own checks turned back, to be corrected. */
  previous?: { markdown: string; problem: string };
  /** The kind of block that was asked about, or that it is to become, when the author asked about one item; `text` for words. */
  item?: string;
}

/** Which model wrote an answer, told while the owner has the site choose. */
export interface AnswerBy {
  model: string;
  /** The kind of job, when the light model did all of it: keeping or discarding the answer counts for or against it. */
  job: SmallJob | null;
  /** The light model, when it began and the other one took over. */
  started: string | null;
}

export interface AiComposeOut {
  markdown: string;
  /** What the renderer still objects to after the last attempt; empty when the block is clean. */
  diagnostics: { line: number; message: string }[];
  attempts: number;
  directives: string[];
  said?: string | null;
  by?: AnswerBy;
}

export async function adminAiCompose(req: AiComposeReq, signal?: AbortSignal): Promise<AiComposeOut> {
  const res = await authed("/api/admin/ai/compose", { method: "POST", body: JSON.stringify(req), signal });
  return res.json();
}

/** What "Make it visual" is told: the section to lay out, the post's title and its headings so a layout fits the whole. */
export interface AiVisualReq {
  section: string;
  title: string;
  outline: string;
  /** The post it is for, so the log of requests can name it. */
  slug?: string;
}

/** The layouts that passed the renderer and the catalogue, and the ones left out with the reason. */
export interface AiVisualOut {
  layouts: VisualLayout[];
  rejected: { name: string; why: string }[];
}

export async function adminAiVisualLayouts(req: AiVisualReq): Promise<AiVisualOut> {
  const res = await authed("/api/admin/ai/visual", { method: "POST", body: JSON.stringify(req) });
  return res.json();
}

/** The blocks the editor's own rules picked for the visual pass, numbered so an answer can name one. */
export interface AiVisualPassReq {
  title: string;
  outline: string;
  candidates: { id: number; markdown: string }[];
  slug?: string;
}

export async function adminAiVisualPass(req: AiVisualPassReq): Promise<{ places: VisualPlace[] }> {
  const res = await authed("/api/admin/ai/visual/pass", { method: "POST", body: JSON.stringify(req) });
  return res.json();
}

/** The post as the editor cut it at headings; the server only names each part and writes the recap that opens it. */
export interface AiSplitReq {
  title: string;
  parts: { heading: string; markdown: string }[];
  slug?: string;
}

export async function adminAiSplitNames(req: AiSplitReq): Promise<{ parts: { title: string; recap: string }[] }> {
  const res = await authed("/api/admin/ai/split", { method: "POST", body: JSON.stringify(req) });
  return res.json();
}

// ── Start a post (AGENT-PLAN §68.1) ──

export interface StartContext {
  kind: string;
  promise: string;
  needs: string[];
}

export interface StartFactsOut {
  pieces: { id: string; kinds: string[]; text: string; removed: { kind: string; preview: string }[] }[];
  facts: { id: string; class: string; text: string; source: string; quote: string; line: number; path?: string; end?: number }[];
  gaps: string[];
  dropped: number;
}

/** Scrubs and sorts the material, then finds the facts in it, each with the line it came from. */
export async function adminStartFacts(req: StartContext & { pieces: { id: string; question?: string; path?: string; text: string }[] }): Promise<StartFactsOut> {
  const res = await authed("/api/admin/ai/start/facts", { method: "POST", body: JSON.stringify(req) });
  return res.json();
}

/** The next interview question; `done` when the interview has what it needs. */
export async function adminStartQuestion(req: StartContext & { asked: { question: string; answer: string | null }[] }): Promise<{ question: string | null; done: boolean }> {
  const res = await authed("/api/admin/ai/start/question", { method: "POST", body: JSON.stringify(req) });
  return res.json();
}

export interface StartShape {
  name: string;
  sections: { title: string; fact_ids: string[]; /** What the section is for; empty when there is none worth keeping. */ purpose: string }[];
  leaves_out: string;
}

export async function adminStartOutlines(req: StartContext & { facts: { id: string; text: string }[] }): Promise<{ shapes: StartShape[] }> {
  const res = await authed("/api/admin/ai/start/outlines", { method: "POST", body: JSON.stringify(req) });
  return res.json();
}

export interface StartSectionOut {
  markdown: string;
  sources: string[];
  todos: string[];
  refused: { text: string; why: string }[];
}

export async function adminStartSection(req: {
  kind: string;
  promise: string;
  title: string;
  facts: { id: string; text: string; quote: string; class: string; path?: string }[];
  previous: string;
}): Promise<StartSectionOut> {
  const res = await authed("/api/admin/ai/start/section", { method: "POST", body: JSON.stringify(req) });
  return res.json();
}

export interface PromiseReview {
  sections: { anchor: string; verdict: "serving" | "neutral" | "drifting"; quote: string | null; why: string; by: "rule" | "model" }[];
  missing: string[];
  ending: { delivers: boolean; why: string } | null;
}

export async function adminStartPromise(req: { promise: string; sections: { anchor: string; text: string }[] }): Promise<PromiseReview> {
  const res = await authed("/api/admin/ai/start/promise", { method: "POST", body: JSON.stringify(req) });
  return res.json();
}

/** "Read this source" (N3): notes whose every claim, definition and quote the server found in the source. */
export interface ResearchNotes {
  claims: { text: string; quote: string; line: number }[];
  definitions: { term: string; quote: string; line: number }[];
  quotes: { text: string; line: number }[];
  open_questions: string[];
  dropped: number;
}

export interface SourceReference {
  kind: "paper" | "article";
  title: string;
  author: string;
  url: string;
}

export interface SourceRead {
  text: string;
  removed: { kind: string; preview: string }[];
  notes: ResearchNotes | null;
  /** The paper's or the page's details, when the source was an arXiv id or an address: enough to add it as a reference. */
  reference: SourceReference | null;
  /** The page was longer than one reading holds, so the notes are of its start. */
  cut: boolean;
  /** Why nothing was read (a DOI has no text, a page asks for a sign-in), in the words the card shows. */
  unverifiable: string | null;
}

export async function adminStartSource(req: { text?: string; id?: string }): Promise<SourceRead> {
  const res = await authed("/api/admin/ai/start/source", { method: "POST", body: JSON.stringify(req) });
  return res.json();
}

/** The parts to make drafts of, in order, and the series that holds them. */
export interface SeriesSplitReq {
  name: string;
  description: string;
  parts: { title: string; recap: string; body: string }[];
  /** Whether the post may hold words the owner has not vouched for, as an imported draft does; its parts keep that mark. */
  outside: boolean;
}

/** The series that was made and the journal row Undo takes back (absent when the change could not be journaled). */
export interface SeriesSplitOut {
  series: SeriesRecord;
  journal: string | null;
}

export async function adminSeriesSplit(req: SeriesSplitReq): Promise<SeriesSplitOut> {
  const res = await authed("/api/admin/series/split", { method: "POST", body: JSON.stringify(req) });
  return res.json();
}

export type ReviewKind = "fact" | "code" | "directive" | "wording" | "flow";
/** Who reads the section for `adminReviewSection`: flow findings only, no fixes. */
export type ReviewReader = "skimmer" | "beginner" | "scraper";
export type ReviewSeverity = "error" | "warn" | "nit";

/** One thing to change: the exact words, what to put there, and why. */
export interface ReviewFinding {
  kind: ReviewKind;
  severity: ReviewSeverity;
  quote: string;
  /** `null` when the model could not give a fix it was sure of. */
  replacement: string | null;
  why: string;
}

export interface ReviewSection {
  heading: string;
  markdown: string;
  /** What the renderer already objects to inside this section; no model involved. */
  checks: ReviewFinding[];
  /** The whole draft, read once for places that disagree with each other; the editor adds it after the split. */
  across?: boolean;
}

/** Splits a draft for review (never inside a code fence or a directive) and runs the renderer's checks. */
export async function adminReviewSections(document: string): Promise<{ outline: string; sections: ReviewSection[] }> {
  const res = await authed("/api/admin/ai/review/sections", { method: "POST", body: JSON.stringify({ document }) });
  return res.json();
}

/** The model's findings for one section; with `across`, `section` is the whole draft and only places that disagree with each other are reported. */
export async function adminReviewSection(req: { meta: PostBrief; outline: string; section: string; reader?: ReviewReader; across?: boolean }, signal?: AbortSignal): Promise<{ findings: ReviewFinding[] }> {
  const res = await authed("/api/admin/ai/review", { method: "POST", body: JSON.stringify(req), signal });
  return res.json();
}

/** What a delete route answers: the Trash entry the thing became, `null` when it was gone already. */
export async function trashEntry(answer: Response): Promise<string | null> {
  const { trash_id: id }: { trash_id: string | null } = await answer.json();
  return id;
}

/** Moves a document to the Trash; the Trash entry, or `null` when it was gone already. */
export const adminDelete = async (slug: string) =>
  trashEntry(await authed(`/api/admin/docs/${slug}`, { method: "DELETE" }));

export const adminDuplicate = async (slug: string): Promise<{ slug: string }> =>
  (await authed(`/api/admin/docs/${slug}/duplicate`, { method: "POST" })).json();

export const adminRevisions = async (slug: string): Promise<RevisionItem[]> =>
  (await authed(`/api/admin/docs/${slug}/revisions`)).json();

/** What was cut from a document, newest first (`CuttingItem`). */
export const adminCuttings = async (slug: string): Promise<CuttingItem[]> =>
  (await authed(`/api/admin/docs/${encodeURIComponent(slug)}/cuttings`)).json();

/** The browser lets a request outlive the page only while its body is under 64 KB; this many characters stay under it in any script. */
const KEEPALIVE_CHARS = 15_000;

/** Keeps a cutting under an id the editor made, so sending it twice keeps one. */
export const adminKeepCutting = (slug: string, id: string, cutting: CuttingBody) => {
  const body = JSON.stringify(cutting);
  return authed(`/api/admin/docs/${encodeURIComponent(slug)}/cuttings/${id}`, { method: "PUT", body, keepalive: body.length < KEEPALIVE_CHARS });
};

export const adminRemoveCutting = (slug: string, id: string) =>
  authed(`/api/admin/docs/${encodeURIComponent(slug)}/cuttings/${id}`, { method: "DELETE", keepalive: true });

/** What was asked about the items of a document and the versions that came back, one `StoredTalk` for each item. */
export const adminItemTalks = async (slug: string): Promise<{ id: string; talk: unknown }[]> =>
  (await authed(`/api/admin/docs/${encodeURIComponent(slug)}/item-talks`)).json();

export const adminKeepItemTalk = (slug: string, id: string, talk: object) => {
  const body = JSON.stringify({ talk });
  return authed(`/api/admin/docs/${encodeURIComponent(slug)}/item-talks/${id}`, { method: "PUT", body, keepalive: body.length < KEEPALIVE_CHARS });
};

export const adminDropItemTalk = (slug: string, id: string) =>
  authed(`/api/admin/docs/${encodeURIComponent(slug)}/item-talks/${id}`, { method: "DELETE", keepalive: true });

export const adminRevision = async (slug: string, id: string): Promise<RevisionDetail> =>
  (await authed(`/api/admin/docs/${slug}/revisions/${id}`)).json();

/** Names a version, or clears its name with null. A named version is kept past the pruning of old autosaves. */
export const nameRevision = async (slug: string, id: string, name: string | null): Promise<void> => {
  await authed(`/api/admin/docs/${slug}/revisions/${id}/name`, { method: "PUT", body: JSON.stringify({ name }) });
};

/** A live document's "what changed" notes, newest first. */
export const adminChanges = async (slug: string): Promise<ChangeEntry[]> =>
  (await authed(`/api/admin/docs/${slug}/changes`)).json();

export const adminAddChange = async (slug: string, note: string): Promise<ChangeEntry> =>
  (await authed(`/api/admin/docs/${slug}/changes`, { method: "POST", body: JSON.stringify({ note }) })).json();

export const adminRemoveChange = (slug: string, id: string) =>
  authed(`/api/admin/docs/${slug}/changes/${id}`, { method: "DELETE" });

export const adminAddTerm = (term: string, definition: string) =>
  authed("/api/admin/glossary", { method: "POST", body: JSON.stringify({ term, definition }) });

export const adminUpdateTerm = (id: string, term: string, definition: string) =>
  authed(`/api/admin/glossary/${id}`, { method: "PUT", body: JSON.stringify({ term, definition }) });

export const adminRemoveTerm = (id: string) => authed(`/api/admin/glossary/${id}`, { method: "DELETE" });

/** Publish, schedule, reschedule or move back to draft without touching the content.
 *  `scheduledAt` (RFC 3339) is required for `scheduled`; the backend checks the move. `email: false` publishes without
 *  telling subscribers. */
export const adminChangeLifecycle = (slug: string, status: DocStatus, scheduledAt: string | null = null, { email = true }: { email?: boolean } = {}) =>
  authed(`/api/admin/docs/${slug}/lifecycle`, {
    method: "PUT",
    body: JSON.stringify({ status, scheduled_at: scheduledAt, email }),
  });

/** Who publishing these documents now would email. */
export interface Audience {
  readers: number;
  digest_readers: number;
  emailed_before: number;
  switched_off: number;
}

export const adminPublishAudience = async (slugs: string[]): Promise<Audience> =>
  (await authed("/api/admin/newsletter/audience", { method: "POST", body: JSON.stringify({ slugs }) })).json();

/** Undo of a lifecycle change: puts a document back to the state it was read in. A published one keeps its date, and
 *  subscribers are not told of it again. */
export const adminRestoreLifecycle = (before: Pick<AdminItem, "slug" | "status" | "scheduled_at" | "published_at">) =>
  authed(`/api/admin/docs/${before.slug}/lifecycle`, {
    method: "PUT",
    body: JSON.stringify(
      before.status === "published"
        ? { status: before.status, published_at: before.published_at }
        : { status: before.status, scheduled_at: before.scheduled_at },
    ),
  });

/** Sets a draft's due date (`YYYY-MM-DD`), or clears it with `null`. */
export const adminSetDueDate = (slug: string, due: string | null) =>
  authed(`/api/admin/docs/${slug}/due`, { method: "PUT", body: JSON.stringify({ due }) });

/** Sets the drawing of a post's cover, or leaves the choice to the site with `null`. The rest of the post is not touched. */
export const adminSetCover = (slug: string, cover: CoverSpec | null) => authed(`/api/admin/docs/${slug}/cover`, { method: "PUT", body: JSON.stringify({ cover }) });

/** The private calendar feed's address (made on first use). Anyone holding it can read the feed. */
export const adminCalendarFeed = async (): Promise<{ url: string }> => (await authed("/api/admin/calendar/feed")).json();

/** A new feed address; the old one stops working at once. */
export const adminNewCalendarFeed = async (): Promise<{ url: string }> =>
  (await authed("/api/admin/calendar/feed/token", { method: "POST" })).json();

/** Views per document (all time and 30 days) plus the site's last two 30-day totals. */
export const adminDocumentViews = async (): Promise<DocumentViews> =>
  (await authed("/api/admin/docs/views")).json();

/** The two busiest reading hours of the last 90 days (UTC), empty without enough traffic. */
export const adminPublishingSlots = async (): Promise<PublishingSlot[]> =>
  (await authed("/api/admin/calendar/slots")).json();

/** Every series, draft parts included. */
export const adminListSeries = async (): Promise<SeriesRecord[]> =>
  (await authed("/api/admin/series")).json();

/** What the owner edits on a series; the slug follows the name. An update
 *  replaces every field, outcomes included. */
export type SeriesFields = Pick<SeriesRecord, "name" | "description" | "status" | "planned_parts" | "outcomes" | "completion">;

export const adminCreateSeries = async (fields: SeriesFields): Promise<SeriesRecord> =>
  (await authed("/api/admin/series", { method: "POST", body: JSON.stringify(fields) })).json();

/** Renaming moves the series to the new name's slug; the result carries it. */
export const adminUpdateSeries = async (slug: string, fields: SeriesFields): Promise<SeriesRecord> =>
  (
    await authed(`/api/admin/series/${encodeURIComponent(slug)}`, {
      method: "PUT",
      body: JSON.stringify(fields),
    })
  ).json();

/** Deletes the series; its parts stay as standalone posts. */
export const adminDeleteSeries = (slug: string) =>
  authed(`/api/admin/series/${encodeURIComponent(slug)}`, { method: "DELETE" });

/** Sets a series' complete membership and order in one write: posts not listed
 *  leave it, listed posts join from wherever they were, and every series touched
 *  is renumbered without gaps. */
export const adminSetSeriesParts = (series: string, slugs: string[]) =>
  authed(`/api/admin/series/${encodeURIComponent(series)}/parts`, {
    method: "PUT",
    body: JSON.stringify({ slugs }),
  });

/** Bulk-sets wiki tree placement (book/parent/order) for every chapter
 *  touched by a move in one atomic call — covers in-book reorder and
 *  indent/outdent. `nodes` must be the complete target placement for every
 *  chapter in the request. The backend endpoint itself is not book-scoped
 *  (a caller could reassign a node to a different book), but no admin UI
 *  currently does this — `lib/adminWiki.ts`'s tree operations only ever
 *  move nodes within one book's own tree. */
export const adminReorderBook = (book: string, nodes: { slug: string; parent: string | null; order: number }[]) =>
  authed("/api/admin/wiki/reorder", {
    method: "POST",
    body: JSON.stringify({ book, nodes }),
  });

/** Sends one file as a form and answers with the server's JSON. XHR rather than fetch: only XHR reports upload progress. */
export function uploadForm<T>(path: string, file: File, onProgress?: (fraction: number) => void, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", file);
    const request = new XMLHttpRequest();
    request.open("POST", `${API}${path}`);
    request.withCredentials = true;
    request.responseType = "json";
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    request.onload = () => {
      const body = request.response as (T & { error?: string }) | null;
      if (request.status >= 200 && request.status < 300 && body) resolve(body);
      else reject(new ApiRequestError(path, request.status, body?.error ?? null));
    };
    request.onerror = () => reject(new Error("Upload failed: the connection dropped"));
    request.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    signal?.addEventListener("abort", () => request.abort(), { once: true });
    request.send(form);
  });
}

/** Uploads an image to the media library and returns its public URL. */
export const uploadImage = async (file: File, onProgress?: (fraction: number) => void, signal?: AbortSignal): Promise<string> =>
  (await uploadForm<{ url: string }>("/api/admin/upload", file, onProgress, signal)).url;

export type { AdminNotification } from "./types";

export const adminListNotifications = async (): Promise<AdminNotificationList> =>
  (await authed("/api/admin/notifications?limit=20")).json();

/** Older read notifications, from the newest when `before` is omitted. */
export const adminNotificationHistory = async (before?: string): Promise<{ items: AdminNotification[]; more: boolean }> =>
  (await authed(`/api/admin/notifications/history${before ? `?before=${encodeURIComponent(before)}` : ""}`)).json();

export async function adminMarkNotificationsUnread(ids: string[]): Promise<void> {
  await authed("/api/admin/notifications/unread", { method: "POST", body: JSON.stringify({ ids }) });
}

export async function adminMarkNotificationsRead(ids: string[]): Promise<void> {
  await authed("/api/admin/notifications/read", {
    method: "POST",
    body: JSON.stringify({ ids }),
  });
}

/** Keeps them out of the bell until `until`; without it, they come back now. */
export async function adminSnoozeNotifications(ids: string[], until?: Date): Promise<void> {
  await authed("/api/admin/notifications/snooze", { method: "POST", body: JSON.stringify({ ids, until: until?.toISOString() }) });
}

export async function adminMarkAllNotificationsRead(): Promise<void> {
  await authed("/api/admin/notifications/read-all", { method: "POST", body: "{}" });
}

/** Retries embedding a single document — the "retry" action on a
 *  `reembed_failed` notification, without re-saving the whole document. */
export async function adminReembedDocument(slug: string): Promise<void> {
  await authed(`/api/admin/ai/reembed/${encodeURIComponent(slug)}`, { method: "POST" });
}

export const adminPutNavigation = (settings: import("../navigation").NavigationSettings) =>
  authed("/api/admin/navigation", { method: "PUT", body: JSON.stringify(settings) });

export type EmailTemplate = "new-post" | "confirm" | "welcome" | "digest";

/** A newsletter email rendered for the Settings preview, in both mail-client schemes. */
export interface EmailPreview {
  subject: string;
  preheader: string;
  light: string;
  dark: string;
  /** Where "Send test" goes; null when the server can't send. */
  test_to: string | null;
}

export const adminEmailPreview = async (template: EmailTemplate): Promise<EmailPreview> =>
  (await authed(`/api/admin/newsletter/preview?template=${template}`)).json();

export const adminSendTestEmail = async (template: EmailTemplate): Promise<{ sent_to: string }> =>
  (await authed("/api/admin/newsletter/test", { method: "POST", body: JSON.stringify({ template }) })).json();

/** The owner's digest switch and where it stands. */
export type DigestSettings = {
  enabled: boolean;
  cadence: "weekly" | "monthly";
  /** ISO 8601, UTC. */
  next_send: string;
  /** Confirmed subscribers who chose the digest. */
  subscribers: number;
  /** Posts published since the last send time: what the next digest would carry. */
  posts_so_far: number;
};

export const adminDigestSettings = async (): Promise<DigestSettings> =>
  (await authed("/api/admin/newsletter/digest")).json();

export const adminPutDigestSettings = async (settings: Pick<DigestSettings, "enabled" | "cadence">): Promise<DigestSettings> =>
  (await authed("/api/admin/newsletter/digest", { method: "PUT", body: JSON.stringify(settings) })).json();

/** The note on the next digest: a subject that replaces the usual one and a few lines above the posts. Both may be empty. */
export type DigestNote = {
  subject: string;
  intro: string;
  /** ISO 8601, UTC: when the digest that carried this text went out; null while it is still waiting. */
  sent_at: string | null;
};

export const adminDigestNote = async (): Promise<DigestNote> => (await authed("/api/admin/newsletter/digest/note")).json();

export const adminPutDigestNote = async (note: Pick<DigestNote, "subject" | "intro">): Promise<DigestNote> =>
  (await authed("/api/admin/newsletter/digest/note", { method: "PUT", body: JSON.stringify(note) })).json();

/** The list at a glance: confirmed and unconfirmed addresses, and the last new-post email. */
export type NewsletterStats = {
  confirmed: number;
  pending: number;
  last_issue: { title: string; queued_at: string; recipients: number; delivered: number } | null;
};

export const adminNewsletterStats = async (): Promise<NewsletterStats> =>
  (await authed("/api/admin/newsletter/stats")).json();

export type SubscriberStanding = "all" | "confirmed" | "waiting";

export type ListedSubscriber = {
  id: string;
  email: string;
  confirmed: boolean;
  /** What they get, in words: "Every post", "Systems only". */
  gets: string;
  since: string;
};

export type SubscriberPage = {
  subscribers: ListedSubscriber[];
  /** How many match in all, of which this is one page. */
  matching: number;
  confirmed: number;
  waiting: number;
};

export const adminSubscribers = async (find: string, standing: SubscriberStanding, offset = 0): Promise<SubscriberPage> =>
  (await authed(`/api/admin/newsletter/subscribers?${new URLSearchParams({ find, standing, offset: String(offset) })}`)).json();

/** Takes a reader off the list and erases their address from the send log. */
export const adminRemoveSubscriber = (id: string) => authed(`/api/admin/newsletter/subscribers/${id}`, { method: "DELETE" });

export const adminExportSubscribers = async (): Promise<Blob> => (await authed("/api/admin/newsletter/subscribers/export")).blob();

/** One newsletter that went out, and how far it got. */
export type SentNewsletter = {
  digest: boolean;
  title: string | null;
  posts: number;
  sent: number;
  failed: number;
  waiting: number;
  queued_at: string;
};

export const adminSentNewsletters = async (): Promise<SentNewsletter[]> => (await authed("/api/admin/newsletter/sent")).json();

/** An email that was given up on after its last try. */
export type FailedEmail = {
  id: string;
  /** The outbox event, such as `newsletter.new_post`. */
  kind: string;
  about: string | null;
  to: string | null;
  /** What the mail server said last. */
  reason: string | null;
  queued_at: string;
};

export const adminFailedEmails = async (): Promise<FailedEmail[]> => (await authed("/api/admin/newsletter/failed")).json();

export const adminRetryFailedEmails = async (ids: string[]): Promise<{ queued: number }> =>
  (await authed("/api/admin/newsletter/failed/retry", { method: "POST", body: JSON.stringify({ ids }) })).json();

export type SavedViewFields = { name: string; status: string; query: string; sort: string };

export const adminSavedViews = async (): Promise<SavedViewFields[]> => (await authed("/api/admin/library/views")).json();

export const adminSaveView = (view: SavedViewFields) =>
  authed("/api/admin/library/views", { method: "POST", body: JSON.stringify(view) });

/** One database dump and whether it was proven restorable; the host scripts report these. */
export type BackupRun = {
  id: string;
  kind: string;
  started_at: string;
  finished_at: string;
  bytes: number;
  ok: boolean;
  error: string | null;
  restore_checked_at: string | null;
  restore_ok: boolean | null;
  restore_error: string | null;
};

/** One kind of error the site hit, with how often; the server groups repeats. */
export type ErrorGroup = {
  fingerprint: string;
  source: "server" | "panic" | "browser";
  place: string;
  message: string;
  count: number;
  first_seen: string;
  last_seen: string;
  sample: { kind?: string; status?: number; stack?: string };
};

/** One page of the error log, the newest first, and how many groups there are in all. */
export type ErrorPage = { groups: ErrorGroup[]; total: number; page_size: number };

export const adminErrors = async (offset: number): Promise<ErrorPage> => (await authed(`/api/admin/errors?offset=${offset}`)).json();

export type LinkState = "fine" | "broken" | "timeout" | "refused" | "skipped" | "unreachable" | "unknown" | "pending";

/** Where each outbound link stands: cached for a day, asked of its server when older. */
export const adminCheckLinks = async (urls: string[]): Promise<{ url: string; state: LinkState; status: number | null }[]> =>
  (await authed("/api/admin/links/check", { method: "POST", body: JSON.stringify({ urls }) })).json();

/** Title, authors and a clean address for what a draft cites (a paper, a package, a page); changes nothing. */
export const adminLookupReferences = async (items: LookupItem[]): Promise<LookupAnswer[]> =>
  (await authed("/api/admin/references/lookup", { method: "POST", body: JSON.stringify({ items }) })).json();

/**
 * Related papers for the post from arXiv and OpenAlex, each page opened and title-checked, with the model's line
 * on which passage it supports. Takes one search from the day's budget; changes nothing.
 */
export const adminSuggestReferences = async (query: string, paragraphs: DraftParagraph[], skip: string[]): Promise<Suggestions> =>
  (await authed("/api/admin/references/suggest", { method: "POST", body: JSON.stringify({ query, paragraphs, skip }) })).json();

/**
 * Whether each reference address still answers (the shared daily link cache) and, for a page that is gone, the
 * Wayback Machine's copy. Changes no post.
 */
export const adminCheckReferences = async (urls: string[]): Promise<HealthAnswer[]> =>
  (await authed("/api/admin/references/health", { method: "POST", body: JSON.stringify({ urls }) })).json();

/** Checks one claim of a draft against the page it cites; reads only addresses the draft itself cites. */
export const adminVerifyClaim = async (document: string, claim: string): Promise<ClaimVerdict> =>
  (await authed("/api/admin/claims/verify", { method: "POST", body: JSON.stringify({ document, claim }) })).json();

/** Puts the draft's claims next to those in your other published posts; reads only the claim index, edits nothing. */
export const adminCompareClaims = async (document: string, slug: string): Promise<CompareReport> =>
  (await authed("/api/admin/claims/compare", { method: "POST", body: JSON.stringify({ document, slug }) })).json();

/** Whether the site has a sandbox runner, so "Test all blocks" can work; `reason` says why not. */
export const adminCodeStatus = async (): Promise<{ available: boolean; reason: string | null }> => (await authed("/api/admin/code/status")).json();

/** What the sandbox made of the runnable code a change writes: `fails` is the code's fault, `unchecked` nobody's. */
export interface ProposalReport {
  ran: number;
  problem: { kind: "fails" | "unchecked"; why: string } | null;
}

/** Runs the runnable code `proposed` writes and `replaced` did not hold, before the change is shown. */
export const adminCheckProposal = async (proposed: string, replaced: string): Promise<ProposalReport> =>
  (await authed("/api/admin/code/proposal", { method: "POST", body: JSON.stringify({ proposed, replaced }) })).json();

/** Runs the `block`-th runnable block of the draft twice in the sandbox and compares it with the output the post gives. */
export const adminTestBlock = async (document: string, block: number): Promise<CodeOutcome> =>
  (await authed("/api/admin/code/test", { method: "POST", body: JSON.stringify({ document, block }) })).json();

/** One round of fixing a failing block; `attempts` are the rounds already tried, so the server keeps no state. */
export const adminFixBlock = async (document: string, block: number, attempts: FixAttempt[]): Promise<FixRound> =>
  (await authed("/api/admin/code/fix", { method: "POST", body: JSON.stringify({ document, block, attempts }) })).json();

/** What tries the cases a block of code may not handle: they are named by the model, and each is run in the sandbox. */
export const adminCaseRequests: CaseRequests = {
  cases: async (subject, unbuilt) => (await authed("/api/admin/code/cases", { method: "POST", body: JSON.stringify({ ...subject, unbuilt }) })).json(),
  tryCase: async (subject, one) => (await authed("/api/admin/code/cases/try", { method: "POST", body: JSON.stringify({ ...subject, case: one }) })).json(),
  fix: async (subject, broken, attempts) => (await authed("/api/admin/code/cases/fix", { method: "POST", body: JSON.stringify({ ...subject, broken, attempts }) })).json(),
};

export const adminBackups = async (): Promise<BackupRun[]> => (await authed("/api/admin/backups")).json();

export const adminGuestbook = async (): Promise<OwnerGuestbookNote[]> => (await authed("/api/admin/guestbook")).json();

export const adminApproveGuestbookNote = (id: string) => authed(`/api/admin/guestbook/${id}/approve`, { method: "POST" });

/** Answers a note in public under it; an empty reply takes the answer back. */
export const adminReplyGuestbookNote = (id: string, reply: string) => authed(`/api/admin/guestbook/${id}/reply`, { method: "PUT", body: JSON.stringify({ reply }) });

export const adminRemoveGuestbookNote = (id: string) => authed(`/api/admin/guestbook/${id}`, { method: "DELETE" });

export type PublishMode = "articles-and-code" | "code-only" | "articles-only";
export type PublishLicense = "mit" | "cc-by" | "none";

/** The public GitHub mirror's settings (Settings → Publish). The token is write-only: only its last four characters come back. */
export interface PublishSettingsView {
  repo: string;
  token_hint: string | null;
  mode: PublishMode;
  license: PublishLicense;
  auto_sync: boolean;
}

export interface PublishSettingsUpdate extends Omit<PublishSettingsView, "token_hint"> {
  /** Omitted keeps the stored token; an empty string removes it. */
  token?: string;
}

export interface PublishRun {
  id: string;
  started_at: string;
  trigger: string;
  ok: boolean;
  error: string | null;
  commit_sha: string | null;
  commit_url: string | null;
  files_changed: number;
}

export interface PublishPreviewEntry {
  path: string;
  state: "new" | "edited" | "removed" | "same";
}

export interface PublishSyncResult {
  committed: boolean;
  commit_url: string | null;
  files_changed: number;
}

export const adminGetPublishSettings = async (): Promise<PublishSettingsView> =>
  (await authed("/api/admin/publish/settings")).json();

export const adminPutPublishSettings = (settings: PublishSettingsUpdate) =>
  authed("/api/admin/publish/settings", { method: "PUT", body: JSON.stringify(settings) });

export const adminTestPublish = async (): Promise<{ default_branch: string }> =>
  (await authed("/api/admin/publish/test", { method: "POST" })).json();

export const adminSyncPublish = async (): Promise<PublishSyncResult> =>
  (await authed("/api/admin/publish/sync", { method: "POST" })).json();

export const adminPublishPreview = async (): Promise<PublishPreviewEntry[]> =>
  (await authed("/api/admin/publish/preview")).json();

export const adminPublishHistory = async (): Promise<PublishRun[]> =>
  (await authed("/api/admin/publish/history")).json();

/**
 * Ends every session, this one included, after asking for the passphrase again, and keeps this browser signed in
 * with the fresh sign-in the server returns. Rejects with the server's refusal so the confirm dialog can show it.
 */
export async function signOutEverywhere(passphrase: string): Promise<void> {
  const res = await authed("/api/admin/auth/sign-out-everywhere", { method: "POST", body: JSON.stringify({ passphrase }) });
  rememberSession((await res.json()) as { ends_at: number });
}
