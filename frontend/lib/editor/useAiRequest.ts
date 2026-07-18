import { useRef, useState } from "react";
import { aiErrorMessage } from "./aiErrorMessage";
import type { AiPanelState } from "../../components/editor/AiSuggestPanel";

/**
 * Shared open/run/close state machine behind every `AiSuggestPanel` call
 * site (EditorBubbleMenu's selection panel, Toolbar's whole-document panel).
 * Both had independently hand-rolled the same shape and the same race: `run`
 * is async, so closing the panel — or reopening it for a new
 * selection/target — while a request is in flight must not let that stale
 * response land on top of newer panel state. This is that guard written
 * once instead of copy-pasted per call site.
 */
export function useAiRequest() {
  const [state, setState] = useState<AiPanelState>("closed");
  const [instruction, setInstruction] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [error, setError] = useState("");
  const requestIdRef = useRef(0);

  function open() {
    requestIdRef.current += 1;
    setInstruction("");
    setSuggestion("");
    setError("");
    setState("open");
  }

  function close() {
    requestIdRef.current += 1;
    setState("closed");
  }

  async function run(finalInstruction: string, request: () => Promise<string>) {
    if (!finalInstruction.trim()) return;
    const requestId = requestIdRef.current;
    setState("loading");
    try {
      const result = await request();
      if (requestIdRef.current !== requestId) return;
      setSuggestion(result);
      setState("result");
    } catch (err) {
      if (requestIdRef.current !== requestId) return;
      setError(aiErrorMessage(err));
      setState("error");
    }
  }

  return { state, instruction, setInstruction, suggestion, error, open, close, run };
}
