import { Fragment } from "react";
import RefusedNote from "../../ui/RefusedNote";
import PinnedAnswerCard from "./PinnedAnswerCard";
import { usePinnedAnswers, type PinnedAnswers } from "./usePinnedAnswers";

/** The cards of the pinned questions, for a grid of pins. */
export function PinnedQuestions({ pinned: { answers, askAgain, unpin } }: { pinned: PinnedAnswers }) {
  return answers.map((card) => {
    const refused = askAgain.refusalOf(card.run_id) ? askAgain : unpin.refusalOf(card.run_id) ? unpin : null;
    return (
      <Fragment key={card.run_id}>
        <PinnedAnswerCard card={card} onAskAgain={() => void askAgain.run(card)} onUnpin={() => void unpin.run(card)} />
        {refused && <RefusedNote reason={refused.refusalOf(card.run_id)?.reason} onRetry={() => void refused.retry(card.run_id)} />}
      </Fragment>
    );
  });
}

/** The pinned questions on a phone's admin home, which has no column at the side: there once the owner pinned one. */
export default function PinnedOnPhone() {
  const pinned = usePinnedAnswers();
  if (pinned.answers.length === 0) return null;
  return (
    <section className="ag-pins paged" aria-label="Pinned">
      <PinnedQuestions pinned={pinned} />
    </section>
  );
}
