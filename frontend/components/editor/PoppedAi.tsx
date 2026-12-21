"use client";

import { createPlacements } from "../../lib/floating/placements";
import FloatingFrame from "../ui/FloatingFrame";
import { AiTab } from "./AiTab";
import type { Check } from "../../lib/editor/checks";
import type { EditorSession } from "./useEditorSession";

/** Where the editor's AI chat was left when it was popped out of the side panel. */
export const aiPlacements = createPlacements("genuine:editor.ai.float");

/**
 * The editor's AI tab as a pane floating over the page: the same chat, the same one-click asks and the same cards, moved, resized,
 * expanded and put into a layout like the assistant. It reads and writes the editor's own session, so nothing is lost by popping
 * it out and back.
 */
export function PoppedAi({ session, onAction, onPublish, onBringBack }: { session: EditorSession; onAction: (check: Check) => void; onPublish: () => void; onBringBack: () => void }) {
  return (
    <FloatingFrame
      placements={aiPlacements}
      scope="ai"
      label="AI"
      className="ed-ai-fl"
      tile="editor-ai-float"
      title={<span className="ttl">✦ AI</span>}
      actions={
        <button type="button" className="k-chip sm" aria-label="Back in the side panel" data-tip="Back in the side panel" onClick={onBringBack}>
          ⇥
        </button>
      }
      onClose={onBringBack}
    >
      <div className="ed-ai-body">
        <AiTab session={session} onAction={onAction} onPublish={onPublish} />
      </div>
    </FloatingFrame>
  );
}
