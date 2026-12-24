"use client";

import { useState } from "react";
import { areaProps } from "../../../lib/fieldKinds";
import { failureWords } from "../../../lib/failureWords";
import { MAX_MEMORY_CHARS } from "../../../lib/agent/memory";
import { wordAsOne, type DuplicateGroup } from "../../../lib/agent/memoryCleanup";

/** One wording for a group of notes that say the same thing: asked for, changed by hand, and kept in their place or left. */
export default function OneWording({ group, onKeep }: { group: DuplicateGroup; onKeep: (body: string) => void }) {
  const [words, setWords] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const ask = async () => {
    setAsking(true);
    setProblem(null);
    try {
      const answer = await wordAsOne(group);
      if (!answer.available) setProblem("The assistant is off or has no model to ask. Switch it on in Settings → AI.");
      else if (answer.wording === null) setProblem("The assistant found no single wording. Keep the newest one, or write your own.");
      else setWords(answer.wording);
    } catch (error) {
      setProblem(failureWords(error, "The assistant couldn’t word them. Try again in a moment."));
    } finally {
      setAsking(false);
    }
  };

  if (words === null) {
    return (
      <>
        <div className="a">
          <button type="button" className="k-btn xs ghost" disabled={asking} onClick={() => void ask()}>{asking ? "Wording…" : "Word them as one"}</button>
        </div>
        {problem && <span role="status">{problem}</span>}
      </>
    );
  }
  return (
    <>
      <textarea {...areaProps("text")} className="edit" aria-label="One wording for these notes" maxLength={MAX_MEMORY_CHARS} value={words} onChange={(event) => setWords(event.target.value)} />
      <div className="a">
        <button type="button" className="k-btn xs go" disabled={!words.trim()} onClick={() => onKeep(words.trim())}>Keep this wording</button>
        <button type="button" className="k-btn xs ghost" onClick={() => setWords(null)}>Leave them</button>
      </div>
    </>
  );
}
