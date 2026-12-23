"use client";

import Link from "next/link";
import { useMemo } from "react";
import { shortReason } from "../../lib/ai/gate";
import type { FormValues } from "../../lib/admin/editWithAi";
import { settingSuggestions, type DocumentSetting } from "../../lib/editor/documentSettings";
import { rankSuggestions } from "../../lib/search/suggest";
import { EditAnswer, Spark } from "../admin/editAi/EditWithAi";
import { useEditWithAi } from "../admin/editAi/useEditWithAi";
import { Typeahead } from "../ui/Typeahead";
import { showSetting } from "./showSetting";

const MAX_INSTRUCTION = 4000;

/**
 * The one field over the Document tab. The name of a setting goes to it; anything else is a change to the title, summary, tags and
 * the rest, put to the assistant and answered as a diff per field.
 */
export function DocumentAsk({ settings, values, onChange, context }: { settings: DocumentSetting[]; values: FormValues; onChange: (changes: FormValues) => void; context: () => string }) {
  const edit = useEditWithAi({ kind: "document", values, onChange, context });
  const { state, gate } = edit;
  const items = useMemo(() => settingSuggestions(settings), [settings]);
  const typed = state.instruction.trim();
  const named = typed ? rankSuggestions(items, typed, 1)[0] : undefined;
  const asking = state.phase === "asking";

  const submit = (text: string) => {
    const name = rankSuggestions(items, text, 1)[0]?.value;
    const setting = text.trim() ? settings.find((candidate) => candidate.name === name) : undefined;
    if (setting) {
      edit.type("");
      showSetting(setting);
    } else if (gate.ready) edit.ask();
  };

  return (
    <div className="ed-seek" role="group" aria-label="Find or change a setting" data-phase={state.phase}>
      <div className="ed-seek-f">
        <Spark />
        <Typeahead
          type="text"
          listsMatches
          aria-label="Find a setting, or say what to change"
          placeholder="Find a setting, or say what to change"
          maxLength={MAX_INSTRUCTION}
          disabled={asking}
          value={state.instruction}
          items={items}
          onChange={edit.type}
          onSubmit={submit}
        />
        {typed && !named && gate.ready && !asking && (
          <button type="button" onClick={edit.ask}>
            Ask ↵
          </button>
        )}
      </div>
      {typed && !named && !gate.ready && gate.state !== "checking" && (
        <p className="ed-seek-n">
          No setting is called that. {shortReason(gate.state, "Asking for a change")}. <Link href="/admin/settings/ai">Open Settings → AI</Link>
        </p>
      )}
      {state.phase !== "idle" && (
        <div className="ea-card">
          <EditAnswer edit={edit} kind="document" />
        </div>
      )}
    </div>
  );
}
