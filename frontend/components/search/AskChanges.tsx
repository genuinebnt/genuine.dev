"use client";

import { describeCall } from "../../lib/agent/memory";
import { askedOf, changeStamp, isGoing, mayHaveChanged } from "../../lib/agent/reducer";
import type { IndexDocument } from "../../lib/api";
import { withTitles } from "../../lib/search/pageTitles";
import type { AskConversation, AskTurn } from "../../lib/search/useAskConversation";
import Changes from "../admin/assistant/Changes";
import ProposalCard from "../admin/assistant/ProposalCard";
import WaitingCards from "../admin/assistant/WaitingCards";

/**
 * What an answer in ⌘K would change and what it changed: the chat's own cards, so a change is answered and undone here as it is there.
 * Loaded once the assistant has answered something, because a reader's ⌘K never needs it.
 */
export default function AskChanges({ turn: { view }, waiting, pages, onAnswer, onAdded }: { turn: AskTurn; /** The changes of this answer that wait for the owner. */ waiting: AskConversation["waiting"]; pages: IndexDocument[]; onAnswer: AskConversation["decide"]; onAdded: () => void }) {
  return (
    <>
      <WaitingCards
        calls={waiting.map(({ call }) => call)}
        askedOf={(call) => askedOf(view, call)}
        card={(call) => {
          const unsent = waiting.find((item) => item.call === call)?.unsent;
          return (
            <ProposalCard
              call={call}
              asker={askedOf(view, call)}
              findings={view.checks?.[call.id]}
              unsent={unsent && { answer: unsent }}
              title={withTitles(describeCall(call).title, pages)}
              byKey={waiting.length === 1}
              onAllow={(words) => void onAnswer(call.id, true, words)}
              onRefuse={() => void onAnswer(call.id, false)}
            />
          );
        }}
        onAnswer={(call, approve, words) => onAnswer(call.id, approve, words)}
      />
      {view.runId && mayHaveChanged(view) && <Changes runs={[view.runId]} heading={null} live={isGoing(view)} stamp={changeStamp(view)} onAdded={onAdded} />}
    </>
  );
}
