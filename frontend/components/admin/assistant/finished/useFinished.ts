"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { adminList, adminOpenDoc } from "../../../../lib/admin/client";
import { wasAnswered } from "../../../../lib/agent/client";
import { closeFinished, keepSession, nameOf, sessionOf, type Asked } from "../../../../lib/agent/finished/open";
import { postOf, readFinished, type Apart, type Finished, type Words } from "../../../../lib/agent/finished/read";
import { isApplied, isIn, isShown, itemsOf, reduceSession, toApply, type Item, type View } from "../../../../lib/agent/finished/session";
import { answerWaiting, useJobs } from "../../../../lib/agent/jobsStore";
import { changesOf, listJournal, undoChange, type Change } from "../../../../lib/agent/journal";
import { tellPresence } from "../../../../lib/agent/presence/bus";
import { reworded } from "../../../../lib/agent/reworded";
import { publicDocPath } from "../../../../lib/cmsPages";
import { postTags } from "../../../../lib/metadata";
import { loadRenderer, type Renderer } from "../../../../lib/editor/renderWasm";

type Post = { words: Words; title: string; /** Live or scheduled: an accepted change waits in the editor instead of being saved. */ live: boolean; renderer: Renderer };

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
const said = (error: unknown, otherwise: string) => (error instanceof Error && error.message ? error.message : otherwise);

/** How long a change may take to show in the record of changes after its answer arrived. */
const MADE_WITHIN_MS = 20_000;
const NOT_MADE = "No word came back on whether the draft took it. The conversation says what happened.";

/** What `asked` runs as: with the owner's own words where they typed some on its card. */
const callOf = (one: Asked) => reworded({ id: one.call, tool: one.tool, args: one.args });

/**
 * Everything behind the finished reading of one post: the post, the changes that wait for it, the text with the kept ones in it
 * (worked out by the server, never here), and what Apply, Undo and Put it back do. Nothing is saved before Apply.
 */
export function useFinished(slug: string, asked: Asked[]) {
  const [post, setPost] = useState<Post | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [calls, setCalls] = useState<Asked[]>(asked);
  const [session, dispatch] = useReducer(reduceSession, slug, sessionOf);
  const { jobs, loaded } = useJobs();
  /** What was seen in the list of waiting changes, so that one that leaves it unanswered here is known to be answered elsewhere. */
  const listed = useRef(new Set<string>());
  /** The texts already worked out in this reading, by what is in them. */
  const read = useRef(new Map<string, Promise<Finished>>());
  const [shown, setShown] = useState<Finished | null>(null);
  const [apart, setApart] = useState<Apart[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setFailed(null);
    void Promise.all([adminOpenDoc(slug), loadRenderer(), adminList().catch(() => [])])
      .then(([doc, renderer, pages]) => {
        renderer.setLinkTargets(pages.flatMap((page) => (publicDocPath(page) ? [{ slug: page.slug, href: publicDocPath(page) ?? "", title: page.title }] : [])));
        if (live) setPost({ words: { title: doc.title, summary: doc.summary ?? "", tags: postTags(doc.metadata), body: doc.body_markdown }, title: doc.title, live: doc.status !== "draft", renderer });
      })
      .catch((error: unknown) => live && setFailed(said(error, "The post couldn’t be opened. Try again in a moment.")));
    return () => {
      live = false;
    };
  }, [slug, tries]);

  // Changes for this post that wait anywhere else belong in the same reading; one answered elsewhere leaves it.
  useEffect(() => {
    if (!loaded) return;
    const waiting = jobs.needs_you.filter((job) => postOf(job) === slug && !job.out_of_date);
    const names = new Set(waiting.map(nameOf));
    const gone = [...listed.current].filter((name) => !names.has(name) && !session.outcomes[name] && session.keep[name] !== undefined);
    names.forEach((name) => listed.current.add(name));
    if (gone.length > 0) dispatch({ t: "gone", ids: gone });
    setCalls((before) => {
      const known = new Set(before.map(nameOf));
      const fresh = waiting.filter((job) => !known.has(nameOf(job)));
      const stay = before.filter((one) => !gone.includes(nameOf(one)));
      return fresh.length > 0 || stay.length < before.length ? [...stay, ...fresh] : before;
    });
  }, [jobs, loaded, slug, session.keep, session.outcomes]);

  const finish = useCallback(
    (words: Words, keeps: (id: string) => boolean): Promise<Finished> => {
      const changes = calls.map((one) => ({ id: nameOf(one), tool: one.tool, args: callOf(one).call.args, keep: keeps(nameOf(one)) }));
      const key = JSON.stringify([words, changes]);
      const known = read.current.get(key);
      if (known) return known;
      const asking = readFinished(words, changes);
      read.current.set(key, asking);
      asking.catch(() => read.current.delete(key));
      return asking;
    },
    [calls],
  );

  const listedHere = useMemo(() => new Set(session.items.map((item) => item.id)), [session.items]);
  // A change that is not in the list yet is read in the text first, which is how it is told what it is.
  const inText = calls.map((one) => !listedHere.has(nameOf(one)) || isShown(session, nameOf(one))).join();
  const original = session.view === "Original";
  useEffect(() => {
    if (!post || calls.length === 0) return;
    let live = true;
    const inside = new Map(calls.map((one, at) => [nameOf(one), inText.split(",")[at] === "true"]));
    void (async () => {
      const finished = await finish(post.words, (id) => inside.get(id) ?? false);
      const now = original ? await finish(post.words, () => false) : finished;
      if (!live) return;
      setApart(finished.apart);
      setShown(now);
      setFailed(null);
      dispatch({ t: "read", items: itemsOf(calls.map((one) => ({ id: nameOf(one), ...pick(one), doubted: (one.findings?.length ?? 0) > 0 })), finished) });
    })().catch((error: unknown) => live && setFailed(said(error, "The finished text couldn’t be worked out. Try again in a moment.")));
    return () => {
      live = false;
    };
  }, [post, calls, inText, original, finish, tries]);

  /** Waits until the record of changes has what `names` asked for, and says of each whether the draft took it. */
  const settle = async (sent: Asked[]) => {
    const missing = new Map(sent.map((one) => [nameOf(one), one]));
    const until = Date.now() + MADE_WITHIN_MS;
    for (let pause = 250; missing.size > 0 && Date.now() < until; pause = Math.min(pause * 1.5, 2_000)) {
      await wait(pause);
      const runs = [...new Set([...missing.values()].map((one) => one.run))];
      const made = new Map(await Promise.all(runs.map(async (run) => [run, changesOf(await listJournal(run).catch(() => []))] as const)));
      for (const [name, one] of missing) {
        const change = made.get(one.run)?.find((each) => each.call === one.call);
        if (!change) continue;
        missing.delete(name);
        dispatch({ t: "outcome", ids: [name], outcome: madeOf(change) });
      }
    }
    if (missing.size > 0) dispatch({ t: "outcome", ids: [...missing.keys()], outcome: { state: "failed", reason: NOT_MADE } });
  };

  /** Puts `items` into the draft in the order they were asked: accepts the ones that wait, and puts back the ones taken back. */
  const put = async (items: Item[]) => {
    if (busy || items.length === 0 || !post) return;
    setBusy(true);
    const wanted = new Set(items.map((item) => item.id));
    const sent: Asked[] = [];
    dispatch({ t: "outcome", ids: [...wanted], outcome: { state: "sending" } });
    for (const one of calls.filter((each) => wanted.has(nameOf(each)))) {
      const name = nameOf(one);
      const before = session.outcomes[name];
      try {
        if (before?.state === "made") {
          dispatch({ t: "outcome", ids: [name], outcome: { ...before, head: (await undoChange(before.head)).id, inEffect: true } });
          tellPresence({ t: "journal", run: one.run, from: "card" });
          continue;
        }
        await answerWaiting(one, true, callOf(one).words);
        if (post.live) dispatch({ t: "outcome", ids: [name], outcome: { state: "staged" } });
        else sent.push(one);
      } catch (error) {
        const reason = wasAnswered(error) && !one.proposal ? "It was answered somewhere else already." : said(error, "Your answer did not arrive.");
        dispatch({ t: "outcome", ids: [name], outcome: before?.state === "made" ? before : { state: "failed", reason } });
        if (before?.state === "made") setRefusal({ id: name, reason });
      }
    }
    if (sent.length > 0) await settle(sent);
    tellPresence({ t: "check", slug });
    setBusy(false);
  };

  /** Why one that was made could not be taken back or put back. */
  const [refusal, setRefusal] = useState<{ id: string; reason: string } | null>(null);

  /** Takes `items` back out of the draft, the newest first, so each finds the text it was made on. */
  const takeBack = async (items: Item[]) => {
    if (busy) return;
    setBusy(true);
    setRefusal(null);
    const wanted = new Set(items.map((item) => item.id));
    for (const one of calls.filter((each) => wanted.has(nameOf(each))).reverse()) {
      const name = nameOf(one);
      const made = session.outcomes[name];
      if (made?.state !== "made" || !made.inEffect || !made.canUndo) continue;
      try {
        dispatch({ t: "outcome", ids: [name], outcome: { ...made, head: (await undoChange(made.head)).id, inEffect: false } });
        tellPresence({ t: "journal", run: one.run, from: "card" });
      } catch (error) {
        setRefusal({ id: name, reason: said(error, "It couldn’t be undone. Try again in a moment.") });
        dispatch({ t: "select", id: name });
      }
    }
    tellPresence({ t: "check", slug });
    setBusy(false);
  };

  /** Leaves the screen. Once something was applied, what was left out is told so; before that every tick is kept for next time. */
  const close = () => {
    const touched = Object.keys(session.outcomes).length > 0;
    if (touched) {
      for (const one of calls) {
        const name = nameOf(one);
        if (session.keep[name] === false && !session.outcomes[name]) void answerWaiting(one, false).catch(() => undefined);
      }
    }
    keepSession(slug, touched ? null : session);
    closeFinished();
  };

  const findings = useMemo(() => new Map(calls.map((one) => [nameOf(one), one.findings ?? []])), [calls]);
  return {
    slug,
    post,
    shown,
    failed,
    retry: () => setTries((n) => n + 1),
    session,
    apart,
    busy,
    refusal,
    findings,
    calls: useMemo(() => new Map(calls.map((one) => [nameOf(one), callOf(one).call])), [calls]),
    applied: isApplied(session),
    ready: toApply(session, apart),
    inDraft: session.items.filter((item) => isIn(session, item.id)),
    look: (view: View) => dispatch({ t: "view", view }),
    select: (id: string) => dispatch({ t: "select", id }),
    step: (by: 1 | -1) => dispatch({ t: "step", by }),
    decide: (id: string, keep: boolean) => dispatch({ t: "keep", id, keep }),
    put,
    takeBack,
    close,
  };
}

export type FinishedReading = ReturnType<typeof useFinished>;

const pick = (one: Asked) => {
  const { call } = callOf(one);
  return { tool: call.tool, args: call.args };
};

const madeOf = (change: Change) => ({ state: "made" as const, head: change.head, inEffect: change.inEffect, canUndo: change.canUndo });
