"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { DateTimeField } from "@/components/ui/DateTimeField";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { adminGetPublishSettings, adminNewsletterStats, adminPublishHistory, adminPublishingSlots, failureReason, type PublishRun } from "../../lib/admin/client";
import { publicDocPath } from "../../lib/cmsPages";
import { groupChecks, passedChecks, type Check } from "../../lib/editor/checks";
import { citesPage } from "../../lib/editor/claims";
import { readinessOf } from "../../lib/editor/readiness";
import { uncheckedIn, type Unchecked } from "../../lib/editor/unchecked";
import { toList } from "../../lib/editor/formState";
import { nextSlot, shortWhen, toLocalInput } from "../../lib/editor/publishing";
import { shareVariants, xLength, X_POST_LIMIT } from "../../lib/editor/shareText";
import { SITE_URL } from "../../lib/site";
import { socialImagePath } from "../../lib/socialCard";
import { Dialog, Switch } from "./Dialogs";
import { comparePosts, readSources } from "./evidence";
import { useNowEvery } from "../../hooks/useNowEvery";
import type { EditorSession } from "./useEditorSession";
import { useSetField } from "./useSetField";

/** Written when a publish lands, so the share step survives the editor reloading under a new slug. */
const JUST_PUBLISHED_KEY = "editor-just-published";

export function rememberJustPublished(slug: string, at: number) {
  try {
    sessionStorage.setItem(JUST_PUBLISHED_KEY, JSON.stringify({ slug, at }));
  } catch {}
}

/** The publish that just happened for this document, if the editor was reopened because of it. */
export function takeJustPublished(slug: string): number | null {
  try {
    const raw = sessionStorage.getItem(JUST_PUBLISHED_KEY);
    sessionStorage.removeItem(JUST_PUBLISHED_KEY);
    const parsed = raw ? (JSON.parse(raw) as { slug?: string; at?: number }) : null;
    return parsed && parsed.slug === slug && typeof parsed.at === "number" ? parsed.at : null;
  } catch {
    return null;
  }
}

const SEVERITY_COLOUR: Record<Check["severity"], string> = { error: "var(--bad)", warning: "var(--warn)", note: "var(--dim)" };
const SEVERITY_MARK: Record<Check["severity"], string> = { error: "×", warning: "!", note: "i" };

function CheckRow({ check, aiReady, aiReason, onFix }: { check: Check; aiReady: boolean; aiReason: string | null; onFix: (check: Check) => void }) {
  const unavailable = Boolean(check.action?.ai) && !aiReady;
  const stub = check.id.startsWith("link-");
  return (
    <div className="ckr" style={{ "--c": SEVERITY_COLOUR[check.severity] } as CSSProperties}>
      <i>{SEVERITY_MARK[check.severity]}</i>
      <span>
        <b>{check.title}</b>
        <small>{stub ? `${check.detail} · a draft page is created when you publish` : check.detail}</small>
      </span>
      {check.action && (
        <button type="button" disabled={unavailable} data-tip={unavailable ? (aiReason ?? "AI is off") : undefined} onClick={() => onFix(check)}>
          {check.action.label}
        </button>
      )}
    </div>
  );
}

function Group({ label, tone, checks, children, ...row }: { label: string; tone: string; checks: Check[]; children?: ReactNode; aiReady: boolean; aiReason: string | null; onFix: (check: Check) => void }) {
  return (
    <div className="ckg" style={{ "--c": tone } as CSSProperties}>
      <div className="lb">
        {label} <em>{checks.length}</em>
      </div>
      {checks.map((check) => (
        <CheckRow key={check.id} check={check} {...row} />
      ))}
      {children}
    </div>
  );
}

/**
 * What nobody has looked at yet, and one press to look: the sources, the other posts and the code are checked here, and what they
 * find joins the groups above.
 */
function NotChecked({ session }: { session: EditorSession }) {
  const { rendered, claimVerdicts, comparedClaims, codeBlocks } = session;
  const [doing, setDoing] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  const claims = useMemo(() => rendered?.claims ?? [], [rendered]);
  const gaps = uncheckedIn({
    claims,
    verdicts: claimVerdicts,
    compared: comparedClaims,
    runnable: codeBlocks.targets.length,
    tested: codeBlocks.targets.filter((target) => codeBlocks.results[target.index]?.outcome).length,
    sandbox: codeBlocks.status,
  });
  if (gaps.length === 0 && !doing && !failed) return null;

  const check = async () => {
    const has = (id: Unchecked["id"]) => gaps.some((gap) => gap.id === id && gap.canRun);
    setFailed(null);
    // The sandbox works beside the reading; each finishes on its own.
    const code = has("code") ? codeBlocks.testAll() : Promise.resolve();
    try {
      if (has("posts")) {
        setDoing("Comparing with your other posts");
        await comparePosts(session);
      }
      if (has("sources")) {
        const unread = claims.filter((claim) => citesPage(claim) && !claimVerdicts[claim.id]);
        const problem = await readSources(session, unread, {
          onStep: (done) => setDoing(`Opening the pages you cite · ${done + 1} of ${unread.length}`),
          stopped: () => gone.current,
        });
        if (problem) setFailed(problem);
      }
      setDoing("Running the code");
      await code;
    } catch (error) {
      setFailed(failureReason(error, "Your other posts could not be compared. Try again in a moment."));
    } finally {
      setDoing(null);
    }
  };

  return (
    <div className="ckg" style={{ "--c": "var(--dim)" } as CSSProperties}>
      <div className="lb">
        Not checked yet <em>{gaps.length}</em>
      </div>
      {gaps.map((gap) => (
        <div key={gap.id} className="ckr" style={{ "--c": "var(--dim)" } as CSSProperties}>
          <i>?</i>
          <span>
            <b>{gap.title}</b>
            <small>{gap.detail}</small>
          </span>
        </div>
      ))}
      {failed && (
        <p className="err" role="alert">
          {failed}
        </p>
      )}
      {(doing || gaps.some((gap) => gap.canRun)) && (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button type="button" className="k-btn sm" disabled={doing !== null} onClick={() => void check()}>
            {doing ? "Checking…" : "Check now"}
          </button>
          <span className="k-help" role="status">
            {doing ?? "Reads only the pages you link; you can publish without it"}
          </span>
        </div>
      )}
    </div>
  );
}

const hostOf = (url: string) => new URL(url).host;

/** How the post reads in a search result and when its link is pasted, from the fields as they stand. */
function Appearance({ session, url }: { session: EditorSession; url: string }) {
  const { fields } = session;
  const description = fields.metaDescription.trim() || fields.summary.trim();
  const cover = fields.ogImage.trim() || fields.coverImage;
  return (
    <div className="g2">
      <div className="ckg">
        <span className="lb">In search</span>
        <div className="snip">
          <small>{url.replace(/^https?:\/\//, "").replaceAll("/", " › ")}</small>
          <b>{fields.title || "Untitled"}</b>
          <span>{description ? (description.length > 160 ? `${description.slice(0, 157)}…` : description) : "No summary: search shows a snippet of the first paragraph."}</span>
        </div>
      </div>
      <div className="ckg">
        <span className="lb">When shared</span>
        <div className="og">
          <div className="im" style={cover ? { backgroundImage: `linear-gradient(to top, color-mix(in oklab, var(--bg) 78%, transparent), transparent), url(${cover})` } : undefined}>
            {fields.title || "Untitled"}
          </div>
          <div className="tx">{hostOf(url).toUpperCase()}</div>
        </div>
      </div>
    </div>
  );
}

/**
 * Publish, in two steps (WritingFlow board). First the checks: only an empty title, an empty
 * body or a taken slug stop a publish, everything else is advice with a button that closes this
 * and jumps to the field or block. Then, once live, the link, the share text and what the
 * publish set in motion. Wikilinks with no page get a draft stub first, so the published post
 * has no broken links.
 */
export function PublishDialog({
  session,
  initialMode,
  resumeAt,
  onClose,
  onFix,
}: {
  session: EditorSession;
  initialMode: "now" | "schedule";
  /** When set, the post went live at this time and the dialog opens on the share step. */
  resumeAt?: number;
  onClose: () => void;
  onFix: (check: Check) => void;
}) {
  const { fields, checks, stats, rendered, persist, createStub, notify, aiModel, aiReason } = session;
  const setField = useSetField();
  const [mode, setMode] = useState(initialMode);
  const [at, setAt] = useState(() => fields.scheduleAt || toLocalInput(new Date(Date.now() + 24 * 3600 * 1000)));
  const [slotNote, setSlotNote] = useState("✦ best slot for your readers");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ kind: "published" | "scheduled"; at: number } | null>(
    resumeAt ? { kind: fields.status === "scheduled" ? "scheduled" : "published", at: resumeAt } : null,
  );
  const groups = useMemo(() => groupChecks(checks), [checks]);
  const passed = useMemo(
    () => passedChecks(checks, { title: fields.title, summary: fields.summary, tagCount: toList(fields.tags).length, seriesName: fields.seriesName, seriesPart: fields.seriesPart, stats }),
    [checks, fields.title, fields.summary, fields.tags, fields.seriesName, fields.seriesPart, stats],
  );
  const missing = [...new Set((rendered?.links ?? []).filter((link) => !link.resolved).map((link) => link.target))];
  const now = useNowEvery(30_000);
  const past = mode === "schedule" && new Date(at).getTime() <= now;
  const ready = useMemo(() => readinessOf(checks), [checks]);
  const blocked = ready.blockers > 0;
  const publicPath = publicDocPath({ slug: fields.slug, kind: fields.kind });
  const url = publicPath ? `${SITE_URL}${publicPath}` : "";

  const jumpTo = useCallback(
    (check: Check) => {
      onClose();
      onFix(check);
    },
    [onClose, onFix],
  );

  const bestSlot = async () => {
    try {
      const slot = nextSlot(await adminPublishingSlots(), new Date());
      if (slot) {
        setAt(slot);
        setSlotNote(`✦ ${shortWhen(slot)} is when most of your readers read`);
      } else {
        setSlotNote("Not enough reading data yet to pick a slot");
      }
    } catch {
      setSlotNote("Couldn't load reading times");
    }
  };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      for (const target of missing) await createStub(target);
    } catch {
      setError("Couldn't create the missing pages; nothing was published");
      setBusy(false);
      return;
    }
    const ok = await persist(mode === "now" ? { status: "published", scheduleAt: "" } : { status: "scheduled", scheduleAt: at });
    setBusy(false);
    if (!ok) {
      setError(session.saveProblem() ?? "Couldn't save; nothing was published");
      return;
    }
    const when = Date.now();
    rememberJustPublished(fields.slug, when);
    notify(
      mode === "now"
        ? { icon: "↑", tone: "var(--grn)", text: `Published “${fields.title}”`, detail: missing.length ? `${missing.length} stub page${missing.length === 1 ? "" : "s"} created` : undefined }
        : { icon: "◷", tone: "var(--fnc)", text: `Scheduled for ${shortWhen(at)}`, detail: fields.title },
    );
    setDone({ kind: mode === "now" ? "published" : "scheduled", at: when });
  };

  if (done) {
    return <SharedStep session={session} done={done} scheduleAt={at} url={url} onClose={onClose} />;
  }

  const aiReady = Boolean(aiModel);
  const row = { aiReady, aiReason, onFix: jumpTo };

  return (
    <Dialog
      title={`Publish “${fields.title || "Untitled"}”`}
      aside={
        <span className="k-pill c" style={{ marginLeft: "auto", "--c": ready.tone } as CSSProperties}>
          {ready.label}
        </span>
      }
      onClose={onClose}
      footer={
        <>
          <button className="k-btn sm" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="k-btn go sm" type="button" disabled={busy || past || blocked} onClick={() => void confirm()}>
            {busy ? "Publishing…" : mode === "now" ? (ready.advice ? `Publish with ${ready.advice} to look at` : "Publish now") : `Schedule for ${shortWhen(at)}`}
          </button>
        </>
      }
    >
      {groups.blockers.length > 0 && <Group label="Must fix" tone="var(--bad)" checks={groups.blockers} {...row} />}
      {groups.warnings.length > 0 && <Group label="Worth a look" tone="var(--warn)" checks={groups.warnings} {...row} />}
      {groups.notes.length > 0 && <Group label="Notes" tone="var(--dim)" checks={groups.notes} {...row} />}
      <NotChecked session={session} />
      <div className="ckg" style={{ "--c": "var(--grn)" } as CSSProperties}>
        <div className="lb">
          Looks good <em>{passed.length}</em>
        </div>
        {passed.map((item) => (
          <div key={item.id} className="ckr" style={{ "--c": "var(--grn)" } as CSSProperties}>
            <i>✓</i>
            <span>
              <b>{item.title}</b>
              <small>{item.detail}</small>
            </span>
          </div>
        ))}
      </div>
      {url && <Appearance session={session} url={url} />}
      <div className="g2">
        <div className="k-fld">
          <span className="k-fld-l">When</span>
          <div className="k-seg" style={{ width: "100%" }}>
            <button type="button" className={mode === "now" ? "on" : ""} aria-pressed={mode === "now"} onClick={() => setMode("now")}>
              Now
            </button>
            <button type="button" className={mode === "schedule" ? "on" : ""} aria-pressed={mode === "schedule"} onClick={() => setMode("schedule")}>
              Schedule
            </button>
          </div>
          {mode === "schedule" && (
            <>
              <DateTimeField ariaLabel="Date" value={at} onChange={setAt} />
              <button type="button" className={`k-help${past ? " err" : ""}`} style={{ textAlign: "left", color: past ? undefined : "var(--vio)" }} onClick={() => void bestSlot()}>
                {past ? "That time has passed" : slotNote}
              </button>
            </>
          )}
        </div>
        <div className="k-fld">
          <span className="k-fld-l">Then</span>
          {fields.kind === "post" && <Switch on={fields.emailSubscribers} label="Email subscribers" onChange={(on) => setField("emailSubscribers", on)} />}
          <Switch on={fields.featured} label="Feature on home" onChange={(on) => setField("featured", on)} />
        </div>
      </div>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}

type MirrorState = { kind: "off" } | { kind: "waiting" } | { kind: "later" } | { kind: "synced"; run: PublishRun } | { kind: "failed"; run: PublishRun } | { kind: "unknown" };

const MIRROR_POLL_MS = 3000;
const MIRROR_POLL_TRIES = 10;

/** Whether the GitHub mirror picked the publish up: off, still waiting, or the run that did. */
function useMirrorStatus(publishedAt: number, willSyncNow: boolean): MirrorState {
  const [state, setState] = useState<MirrorState>({ kind: "waiting" });
  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const settle = async (tries: number) => {
      try {
        const run = (await adminPublishHistory()).find((candidate) => new Date(candidate.started_at).getTime() >= publishedAt - 5000);
        if (cancelled) return;
        if (run) return setState(run.ok ? { kind: "synced", run } : { kind: "failed", run });
      } catch {
        if (!cancelled) setState({ kind: "unknown" });
        return;
      }
      if (tries + 1 >= MIRROR_POLL_TRIES) return setState({ kind: "unknown" });
      timer = window.setTimeout(() => void settle(tries + 1), MIRROR_POLL_MS);
    };
    adminGetPublishSettings()
      .then((settings) => {
        if (cancelled) return;
        if (!settings.repo) return setState({ kind: "off" });
        if (!willSyncNow) return setState({ kind: "later" });
        void settle(0);
      })
      .catch(() => !cancelled && setState({ kind: "unknown" }));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [publishedAt, willSyncNow]);
  return state;
}

const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), 1800);
    return () => window.clearTimeout(timer);
  }, [state]);
  return (
    <button className="k-btn xs" type="button" onClick={() => void copyText(text).then((ok) => setState(ok ? "copied" : "failed"))}>
      {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label}
    </button>
  );
}

function StatusLine({ tone, children }: { tone: string; children: ReactNode }) {
  return (
    <div className="st" style={{ "--c": tone } as CSSProperties}>
      <i />
      <span>{children}</span>
    </div>
  );
}

/** After the publish: the link, the share text and card, and what the publish set in motion. */
function SharedStep({ session, done, scheduleAt, url, onClose }: { session: EditorSession; done: { kind: "published" | "scheduled"; at: number }; scheduleAt: string; url: string; onClose: () => void }) {
  const { fields, stats } = session;
  const live = done.kind === "published";
  const [variantId, setVariantId] = useState<"short" | "thread" | "linkedin">("short");
  const [subscribers, setSubscribers] = useState<number | null>(null);
  const emails = fields.kind === "post" && fields.emailSubscribers;
  const mirror = useMirrorStatus(done.at, live);
  const tags = toList(fields.tags);
  const variants = useMemo(
    () => shareVariants({ title: fields.title, summary: fields.summary, tags, url, readingMinutes: stats.readingMinutes }),
    // `tags` is rebuilt each render; the joined fields are what it derives from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fields.title, fields.summary, fields.tags, url, stats.readingMinutes],
  );
  const variant = variants.find((candidate) => candidate.id === variantId) ?? variants[0];
  const length = variant.id === "short" ? xLength(variant.text, url) : [...variant.text].length;
  const card = socialImagePath(fields.slug, { title: fields.title, reading_min: stats.readingMinutes, cover_image: fields.coverImage, metadata: { topic: fields.topic, tags, coverFocus: fields.coverFocus } });

  useEffect(() => {
    if (!emails) return;
    adminNewsletterStats()
      .then((list) => setSubscribers(list.confirmed))
      .catch(() => setSubscribers(null));
  }, [emails]);

  return (
    <Dialog
      title={`${live ? "Published" : "Scheduled"} “${fields.title}”`}
      aside={
        <span className="k-pill c" style={{ marginLeft: "auto", "--c": live ? "var(--grn)" : "var(--fnc)" } as CSSProperties}>
          {live ? "live" : `scheduled · ${shortWhen(scheduleAt)}`}
        </span>
      }
      onClose={onClose}
      footer={
        <>
          {url && (
            <a className="k-btn sm" href={url} target="_blank" rel="noopener noreferrer">
              Open post
            </a>
          )}
          <button className="k-btn go sm" type="button" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      {live && url && (
        <>
          <div className="cp">
            <input {...fieldProps("url")} className="k-inp mono" readOnly value={url} aria-label="Link to the post" onFocus={(event) => event.currentTarget.select()} />
            <CopyButton text={url} label="Copy link" />
          </div>
          <div className="g2">
            <div className="k-fld">
              <span className="k-fld-l">Share text</span>
              <div className="k-seg" style={{ width: "100%" }}>
                {variants.map((candidate) => (
                  <button key={candidate.id} type="button" className={candidate.id === variantId ? "on" : ""} aria-pressed={candidate.id === variantId} onClick={() => setVariantId(candidate.id)}>
                    {candidate.label}
                  </button>
                ))}
              </div>
              <div className="sh">
                <span>{variant.text}</span>
                <div className="r">
                  <span className={`cap${variant.limit && length > variant.limit ? " over" : ""}`}>{variant.limit ? `${length} / ${variant.limit}` : `${length} characters`}</span>
                  <span className="sp" />
                  {variant.id === "short" && (
                    <a className="k-btn xs" href={`https://x.com/intent/post?text=${encodeURIComponent(variant.text)}`} target="_blank" rel="noopener noreferrer">
                      Open in X
                    </a>
                  )}
                  {variant.id === "linkedin" && (
                    <a className="k-btn xs" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">
                      Open LinkedIn
                    </a>
                  )}
                  <CopyButton text={variant.text} label="Copy text" />
                </div>
                {variant.limit === X_POST_LIMIT && length > X_POST_LIMIT && <span className="err">Over the limit: shorten the summary.</span>}
              </div>
            </div>
            <div className="k-fld">
              <span className="k-fld-l">Share card</span>
              <div className="og">
                {/* The card is generated by the site at this address; it is an arbitrary-size image, not a build asset. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="card" src={card} alt={`Share card for ${fields.title}`} />
                <div className="tx">{hostOf(url).toUpperCase()}</div>
              </div>
            </div>
          </div>
        </>
      )}
      <div className="ckg">
        <span className="lb">{live ? "What happened" : "What will happen"}</span>
        {fields.kind === "post" && (
          <StatusLine tone={emails ? "var(--grn)" : "var(--dim)"}>
            {emails
              ? `Email: ${live ? "queued for" : "goes to"} ${subscribers === null ? "your subscribers" : `${subscribers} subscriber${subscribers === 1 ? "" : "s"}`}${live ? "" : " when it goes live"}`
              : "Email: off for this post"}
          </StatusLine>
        )}
        {mirror.kind !== "off" && (
          <StatusLine tone={mirror.kind === "synced" ? "var(--grn)" : mirror.kind === "failed" ? "var(--bad)" : "var(--dim)"}>
            {mirror.kind === "synced" && (
              <>
                GitHub: synced {mirror.run.files_changed} file{mirror.run.files_changed === 1 ? "" : "s"}
                {mirror.run.commit_url && (
                  <>
                    {" "}
                    · <a href={mirror.run.commit_url} target="_blank" rel="noopener noreferrer">commit</a>
                  </>
                )}
              </>
            )}
            {mirror.kind === "failed" && `GitHub: sync failed${mirror.run.error ? `, ${mirror.run.error}` : ""}`}
            {mirror.kind === "waiting" && "GitHub: syncing…"}
            {mirror.kind === "later" && "GitHub: syncs when it goes live"}
            {mirror.kind === "unknown" && (
              <>
                GitHub: no sync seen yet · <a href="/admin/settings/publish">Settings → Publish</a>
              </>
            )}
          </StatusLine>
        )}
        <StatusLine tone={fields.featured ? "var(--grn)" : "var(--dim)"}>{fields.featured ? "Home: featured" : "Home: not featured"}</StatusLine>
      </div>
    </Dialog>
  );
}
