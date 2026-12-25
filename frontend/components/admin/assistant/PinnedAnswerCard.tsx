import { apart } from "../../../lib/agent/blockAsk";
import { plainLine } from "../../../lib/agent/chatText";
import { openAssistant } from "../../../lib/agent/dock";
import { pinnedMeta, type PinnedAnswer } from "../../../lib/agent/pinnedAnswers";
import CloseIcon from "../../ui/CloseIcon";
import LineIcon from "@/components/ui/LineIcon";

/** More than the card has lines for, so the cut is where the lines end. */
const SHOWN_CHARS = 400;

/** A question pinned to the admin home with its newest answer (board 28, M283: "Pin any answer or saved question"). A press opens the conversation. */
export default function PinnedAnswerCard({ card, onAskAgain, onUnpin }: { card: PinnedAnswer; onAskAgain: () => void; onUnpin: () => void }) {
  const question = plainLine(apart(card.prompt).words);
  return (
    <div className="ag-pin qa" aria-busy={card.asking}>
      <button type="button" className="open" onClick={() => openAssistant({ thread: card.thread_id })}>
        <b>{question}</b>
        <span>{plainLine(card.answer, SHOWN_CHARS)}</span>
      </button>
      {card.problem && (
        <span className="why" role="status">
          Not asked again: {card.problem}
        </span>
      )}
      <span className="m">
        <button type="button" className="ag-pin-again" aria-label={`Ask “${question}” again`} disabled={card.asking} onClick={onAskAgain}>
          <LineIcon name="retry" size={12} /> Ask again
        </button>
        <span role="status">· {pinnedMeta(card)}</span>
      </span>
      <button type="button" className="ag-pin-x" aria-label={`Unpin “${question}”`} onClick={onUnpin}>
        <CloseIcon size={14} />
      </button>
    </div>
  );
}
