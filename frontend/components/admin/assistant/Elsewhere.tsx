"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AgentRefused, wasAnswered } from "../../../lib/agent/client";
import type { NeedsYouJob } from "../../../lib/agent/jobs";
import { answerWaiting, onAnswered as onAnswerSent } from "../../../lib/agent/jobsStore";
import type { Problem } from "../../../lib/agent/messages";
import WaitingCards from "./WaitingCards";
import Changes from "./Changes";
import Disclosure from "../../ui/Disclosure";
import Closable from "./Closable";
import { useStamped } from "./useStamped";
import Notice from "./Notice";
import ProposalCard from "./ProposalCard";
import { failureWords } from "../../../lib/failureWords";

type Failed = { answer: "accept" | "reject"; reason?: string };

const reasonOf = (error: unknown) => failureWords(error, undefined);
/** What to say of an answer that found nothing waiting. A run's change that another screen answered needs no words: it is done. */
function lateProblem(job: NeedsYouJob, error: unknown): Problem | null {
  if (job.proposal) return { id: "proposal_not_made", detail: reasonOf(error) };
  return error instanceof AgentRefused && error.status === 404 ? { id: "answer_too_late" } : null;
}
const slugOf = (job: NeedsYouJob) => (typeof job.args.slug === "string" ? job.args.slug : "");

/**
 * Changes waiting outside the conversation on screen: asked in another one, or left by a routine, an outside client or a
 * publish. Answered here, and what an answer changed is listed in the same place with Undo.
 */
export default function Elsewhere({ jobs, beside, onAnswered, onAdded }: { jobs: NeedsYouJob[]; /** A conversation is on screen above these. */ beside: boolean; onAnswered: () => void; onAdded: () => void }) {
  const [failed, setFailed] = useState<Record<string, Failed>>({});
  /** Why the last change could not be made, once its card is gone. */
  const [late, setLate] = useStamped<Problem>();
  /** The runs whose changes were accepted here, oldest first. */
  const [accepted, setAccepted] = useState<string[]>([]);
  /** The live posts whose accepted edits now wait in the editor. */
  const [staged, setStaged] = useState<string[]>([]);

  // Told by the store rather than by the buttons here, so that what was accepted while reading the post finished has its Undo here too.
  const seen = useRef(new Map<string, NeedsYouJob>());
  useEffect(() => jobs.forEach((job) => seen.current.set(`${job.run} ${job.call}`, job)), [jobs]);
  const tell = useRef(onAnswered);
  useEffect(() => {
    tell.current = onAnswered;
  });
  useEffect(
    () =>
      onAnswerSent(({ run, call, approve }) => {
        const job = seen.current.get(`${run} ${call}`);
        if (!job) return;
        tell.current();
        if (!approve) return;
        const add = (one: string) => (all: string[]) => (all.includes(one) ? all : [...all, one]);
        if (job.stages) setStaged(add(slugOf(job)));
        else setAccepted(add(run));
      }),
    [],
  );

  /** False when the answer did not arrive. One that came too late did, so the rest of "Accept all" still goes. */
  const answer = async (job: NeedsYouJob, approve: boolean, words?: string): Promise<boolean> => {
    onAnswered();
    try {
      await answerWaiting(job, approve, words);
    } catch (error) {
      if (wasAnswered(error)) {
        const problem = lateProblem(job, error);
        if (problem) setLate(problem);
        return true;
      }
      setFailed((all) => ({ ...all, [job.call]: { answer: approve ? "accept" : "reject", reason: reasonOf(error) } }));
      return false;
    }
    return true;
  };
  const answerOne = (job: NeedsYouJob, approve: boolean, words?: string) => {
    setLate(null);
    void answer(job, approve, words);
  };
  const calls = jobs.map((job) => ({ id: job.call, tool: job.tool, args: job.args, job }));

  const waiting = (
    <WaitingCards
      calls={calls}
      askedOf={(call) => call.job}
      card={(call) => (
        <ProposalCard
          call={call}
          asker={call.job}
          unsent={failed[call.id]}
          stages={call.job.stages}
          editable={!call.job.proposal}
          inChat={!call.job.proposal && !call.job.routine}
          onAllow={(words) => answerOne(call.job, true, words)}
          onRefuse={() => answerOne(call.job, false)}
        />
      )}
      onAnswer={(call, approve, words) => answer(call.job, approve, words)}
    />
  );

  if (jobs.length + staged.length + accepted.length === 0 && !late) return null;
  return (
    <div className="ag-tr">
      {/* Folded beside a conversation, so that a pile of older changes never pushes the answer just asked for out of view. */}
      {beside && calls.length > 0 ? (
        <Disclosure title={calls.length === 1 ? "1 other change waits for you" : `${calls.length} other changes wait for you`}>{waiting}</Disclosure>
      ) : (
        waiting
      )}
      {late && (
        <Closable name={`late ${late.at}`}>
          <Notice problem={late.what} />
        </Closable>
      )}
      {staged.map((slug) => (
        <p className="note" role="status" key={slug}>
          Waiting in the editor of “{slug}”, which is live. <Link href={`/admin/edit/${encodeURIComponent(slug)}`}>Open it to apply and save</Link>
        </p>
      ))}
      {accepted.length > 0 && <Changes runs={accepted} live onAdded={onAdded} />}
    </div>
  );
}
