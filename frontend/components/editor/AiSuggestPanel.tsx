"use client";

export type AiPanelState = "closed" | "open" | "loading" | "result" | "error";

export const AI_QUICK_ACTIONS: { label: string; instruction: string }[] = [
  { label: "Rewrite", instruction: "Rewrite this text for clarity, keeping the same meaning and roughly the same length." },
  { label: "Expand", instruction: "Expand this text with more detail and explanation." },
  { label: "Shorten", instruction: "Shorten this text while keeping the key meaning." },
  { label: "Fix tone", instruction: "Fix the tone of this text to be clear and professional, matching a technical blog." },
];

/**
 * The quick-actions/instruction/result/accept-discard UI shared by the
 * selection-based BubbleMenu AI panel and the whole-document toolbar AI
 * panel — same interaction, different source of the text being acted on
 * (a selection vs. the whole document), which the caller owns entirely.
 */
export function AiSuggestPanel({
  state,
  instruction,
  onInstructionChange,
  onRunQuick,
  onRunCustom,
  suggestion,
  error,
  onAccept,
  onDiscard,
}: {
  state: AiPanelState;
  instruction: string;
  onInstructionChange: (value: string) => void;
  onRunQuick: (instruction: string) => void;
  onRunCustom: () => void;
  suggestion: string;
  error: string;
  onAccept: () => void;
  onDiscard: () => void;
}) {
  if (state === "closed") return null;

  return (
    <div className="bm-ai-panel">
      {(state === "open" || state === "error") && (
        <>
          <div className="bm-ai-quick">
            {AI_QUICK_ACTIONS.map((a) => (
              <button
                key={a.label}
                type="button"
                className="bm-ai-quick-btn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onRunQuick(a.instruction)}
              >
                {a.label}
              </button>
            ))}
          </div>
          <div className="bm-ai-instruction-row">
            <input
              className="bm-ai-input"
              placeholder="Or describe what you want…"
              value={instruction}
              onChange={(e) => onInstructionChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onRunCustom();
              }}
            />
            <button
              type="button"
              className="bm-ai-go"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onRunCustom}
              disabled={!instruction.trim()}
            >
              Go
            </button>
          </div>
          {state === "error" && <div className="bm-ai-error">{error}</div>}
        </>
      )}
      {state === "loading" && <div className="bm-ai-loading">Thinking…</div>}
      {state === "result" && (
        <>
          <div className="bm-ai-suggestion">{suggestion}</div>
          <div className="bm-ai-actions">
            <button
              type="button"
              className="bm-ai-accept"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onAccept}
            >
              Accept
            </button>
            <button
              type="button"
              className="bm-ai-discard"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onDiscard}
            >
              Discard
            </button>
          </div>
        </>
      )}
    </div>
  );
}
