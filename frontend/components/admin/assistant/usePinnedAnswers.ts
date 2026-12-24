import { useCallback, useEffect, useState } from "react";
import { useOptimisticAction, type OptimisticAction } from "../../../hooks/useOptimisticAction";
import { askPinnedAgain, getPinnedAnswers, onPinnedAnswers, unpinAnswer, type PinnedAnswer } from "../../../lib/agent/pinnedAnswers";

/** How often the cards are read again: soon while an answer is on its way, now and then otherwise. */
const ASKING_MS = 3_000;
const RESTING_MS = 60_000;

export type PinnedAnswers = { answers: PinnedAnswer[]; askAgain: OptimisticAction<PinnedAnswer>; unpin: OptimisticAction<PinnedAnswer> };

/** The questions pinned to the admin home, and what their cards do. Both answer the press at once and say so when refused. */
export function usePinnedAnswers(): PinnedAnswers {
  const [answers, setAnswers] = useState<PinnedAnswer[]>([]);
  const load = useCallback(() => {
    // One that did not arrive leaves the cards as they are; the next one is not far.
    void getPinnedAnswers().then(setAnswers, () => undefined);
  }, []);
  const asking = answers.some((answer) => answer.asking);
  useEffect(() => {
    load();
    return onPinnedAnswers(load);
  }, [load]);
  useEffect(() => {
    const timer = window.setInterval(load, asking ? ASKING_MS : RESTING_MS);
    return () => window.clearInterval(timer);
  }, [load, asking]);

  const put = (card: PinnedAnswer) => setAnswers((current) => current.map((one) => (one.run_id === card.run_id ? card : one)));
  const askAgain = useOptimisticAction<PinnedAnswer>({
    keyOf: (card) => card.run_id,
    apply: (card) => put({ ...card, asking: true, problem: null }),
    send: (card) => askPinnedAgain(card.run_id),
    rollback: put,
    settle: load,
  });
  const unpin = useOptimisticAction<PinnedAnswer>({
    keyOf: (card) => card.run_id,
    apply: (card) => setAnswers((current) => current.filter((one) => one.run_id !== card.run_id)),
    send: (card) => unpinAnswer(card.run_id),
    rollback: load,
    settle: load,
  });
  return { answers, askAgain, unpin };
}
