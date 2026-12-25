"use client";

import { apart } from "../../../lib/agent/blockAsk";
import { useCopied } from "../../ui/useCopied";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { saveRunAsTest } from "../../../lib/admin/evalCases";
import { failureReason } from "../../../lib/admin/client";
import { adminCreateIdea, adminDeleteIdea } from "../../../lib/contentTools";
import { ideaFrom } from "../../../lib/agent/fromAnswer";
import type { Reply } from "../../../lib/agent/reply";
import type { Place } from "../../../lib/agent/waiting";
import { handDraft, HANDED_DRAFT_HREF } from "../../../lib/editor/draftHandoff";
import { showToast } from "../../../lib/toast";
import { exportRun, traceDirective } from "../../../lib/agent/client";
import { repeatsOutsideWords } from "../../../lib/agent/threads";
import { pinAnswer } from "../../../lib/agent/pinnedAnswers";
import { answeredBy } from "../../../lib/ai/answeredBy";
import { runAction } from "../../../lib/actions/registry";
import { usePhone } from "../../../lib/phone";
import AnswerMenu, { type AnswerChoice } from "./AnswerMenu";
import { Thumbs, WhyRated } from "./AnswerRating";
import { useAssistantThread } from "./AssistantProvider";
import Compare from "./Compare";
import type { Aim } from "./Composer";
import type { Turn } from "./useAssistant";
import LineIcon from "../../ui/LineIcon";

type BotTurn = Extract<Turn, { role: "bot" }>;

/**
 * What the owner can do with a finished answer (board 30), the same in the Assistant page and the floating pane: Copy it, ask again,
 * edit the question and resend, or say what they thought of it with a thumb. Asking again keeps what it replaces: "‹ 2 / 3 ›" goes
 * between the ways the conversation went. More starts something from the answer: another way, a draft, an idea, a copy of the run for a post.
 * In a panel and on a phone it also holds what would push the row onto a second line.
 */
export default function AnswerActions({ turn, last, narrow = false, onAskAgain, onAim, onReply }: { turn: BotTurn; last: boolean; /** Shown in a panel, where the whole row does not fit on one line. */ narrow?: boolean; /** Sends the question again in its own place. */ onAskAgain: (place: Place) => void; /** Points the message box at this turn, with the words to start from. */ onAim: (at: Aim, text?: string) => void; /** The next message is about this answer. */ onReply: (reply: Reply) => void }) {
  const router = useRouter();
  const { thread, togglePin, rate, whyRated, setWhyRated, showVersion, busy } = useAssistantThread();
  const short = usePhone() || narrow;
  /** The chat the ways are laid side by side over, while they are. */
  const [compared, setCompared] = useState<Element | null>(null);
  const { copy, said } = useCopied();
  const [exported, setExported] = useState<string | null>(null);
  const [exportFailed, setExportFailed] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const { rating } = turn.view;
  const run = turn.view.runId;
  const by = answeredBy(turn.view.models ?? []);
  const versions = turn.versions ?? [];
  const at = run ? versions.indexOf(run) : -1;

  const goTo = (version: string | undefined) => {
    if (version) void showVersion(version).catch(() => showToast({ tone: "error", text: "That version could not be opened. Try again." }));
  };

  const outside = async () => !run || !thread || repeatsOutsideWords(thread.id, run);

  const exportForPost = async () => {
    if (!turn.view.runId) return;
    setExportFailed(false);
    try {
      const { hash } = await exportRun(turn.view.runId);
      setExported(traceDirective(hash, apart(turn.prompt).words));
    } catch {
      setExportFailed(true);
    }
  };

  const editQuestion = () => {
    if (run) onAim({ place: { insteadOf: run }, kind: "editing", said: "The question as it was is kept as another version" }, turn.prompt);
  };

  const choices: AnswerChoice[] = [
    ...(run && short ? [{ label: "Edit and resend", icon: "edit" as const, about: "keeps this version", run: editQuestion }] : []),
    ...(run && turn.view.status === "done" ? [{ label: "Reply to this answer", icon: "reply" as const, about: "or select a part of it", run: () => onReply({ run, quote: null }) }] : []),
    ...(run && !last ? [{ label: "Go on from here", icon: "right" as const, about: "keeps what followed", run: () => onAim({ place: { after: run }, kind: "branch", said: `Goes on after “${turn.prompt.split("\n")[0]}”` }) }] : []),
    {
      label: "Start a draft from it",
      icon: "draft",
      about: "opens unsaved",
      run: async () => {
        handDraft({ body: turn.view.text, outside: await outside() });
        router.push(HANDED_DRAFT_HREF);
      },
    },
    {
      label: "Add to ideas",
      icon: "idea",
      about: "on the calendar",
      run: async () => {
        // An idea counts as the owner's own words everywhere, so what may be someone else's stays out of it.
        const answer = (await outside()) ? "" : turn.view.text;
        void adminCreateIdea(ideaFrom(apart(turn.prompt).words, answer)).then(
          (idea) => showToast({ tone: "ok", text: "Added to your ideas", detail: idea.title, action: { label: "Undo", run: () => void adminDeleteIdea(idea.id) } }),
          () => showToast({ tone: "error", text: "The idea could not be added. Try again." }),
        );
      },
    },
    ...(run
      ? [
          ...(thread ? [{ label: thread.pinned ? "Unpin this conversation" : "Pin this conversation", icon: "pin" as const, about: thread.pinned ? "it is first in History" : "comes first in History", run: togglePin }] : []),
          { label: "Pin to your home", icon: "pin" as const, about: "to ask it again", run: () => pinAnswer(run) },
          {
            label: "Export for a post",
            icon: "file" as const,
            about: "a copy of this run",
            run: exportForPost,
          },
          {
            label: "Save as a test",
            icon: "play" as const,
            about: "to play again later",
            run: () =>
              void saveRunAsTest(run).then(
                () => showToast({ tone: "ok", text: "Saved as a test", detail: "Played again each time you open the list. No model is called", action: { label: "Open", run: () => router.push("/admin/settings/ai#quality") } }),
                (error: unknown) => showToast({ tone: "error", text: failureReason(error, "The test could not be saved. Try again.") }),
              ),
          },
        ]
      : []),
  ];

  const closeReasons = () => {
    setWhyRated(null);
    row.current?.querySelector<HTMLElement>('.th[aria-pressed="true"]')?.focus({ preventScroll: true });
  };

  return (
    <>
      <div className="acts" ref={row} role="group" aria-label="What to do with this answer">
        {versions.length > 1 && at >= 0 && (
          <span className="ver" role="group" aria-label="Versions of this question">
            <button type="button" aria-label="Earlier version" disabled={busy || at === 0} onClick={() => goTo(versions[at - 1])}>
              <LineIcon name="previous" />
            </button>
            <span className="k-spoken" role="status">{`Version ${at + 1} of ${versions.length}`}</span>
            <span aria-hidden="true">
              {at + 1} / {versions.length}
            </span>
            <button type="button" aria-label="Later version" disabled={busy || at === versions.length - 1} onClick={() => goTo(versions[at + 1])}>
              <LineIcon name="next" />
            </button>
          </span>
        )}
        {versions.length > 1 && run && thread && (
          <button className="k-btn xs ghost vs" type="button" onClick={(event) => setCompared(event.currentTarget.closest("[data-chat]"))}>
            Compare
          </button>
        )}
        <button className="k-btn xs ghost" type="button" onClick={() => void copy(turn.view.text, "answer")}>
          {said("Copy", { which: "answer" })}
        </button>
        {run && (
          <>
            <button className="k-btn xs ghost" type="button" disabled={busy} data-tip={last ? undefined : "Answers again here. What followed is kept"} onClick={() => onAskAgain({ insteadOf: run })}>
              Regenerate
            </button>
            {!short && (
              <button className="k-btn xs ghost" type="button" disabled={busy} onClick={editQuestion}>
                Edit and resend
              </button>
            )}
            <Thumbs rating={rating} onPress={(good) => void runAction("chat.thumb", { run, good })} />
          </>
        )}
        {compared && run && thread && createPortal(<Compare thread={thread.id} run={run} onClose={() => setCompared(null)} />, compared)}
        <AnswerMenu choices={choices} disabled={busy} />
        {by && <span className="ag-cnt">{by}</span>}
        {exportFailed && <span className="ag-cnt">The run could not be exported.</span>}
      </div>
      {exported !== null && (
        <div className="exported">
          <span className="ag-cnt">Copy this into a post. The copy is named by its content, so the post can only ever show what you exported.</span>
          <pre className="exported-line">{exported}</pre>
          <button className="k-btn xs go" type="button" onClick={() => void copy(exported, "line")}>
            {said("Copy", { which: "line" })}
          </button>
        </div>
      )}
      {whyRated === turn.id && rating && <WhyRated key={String(rating.good)} rating={rating} onRate={(next) => rate(turn.id, next)} onClose={closeReasons} />}
    </>
  );
}
