"use client";

import { areaProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useState } from "react";
import { addLine, loadStyleSheet, MAX_SHEET_BYTES, readVoice, saveStyleSheet, sheetBytes, sheetFill, sheetSize, voiceSummary, type Voice } from "../../../lib/agent/styleSheet";
import { failureWords } from "../../../lib/failureWords";

/**
 * The style sheet (docs/AGENT-PLAN.md §48, board A12): a short text the assistant always has in front of it, apart from the
 * memories it recalls. "Read my posts" measures how you write (in code, no model) and offers lines to start from; none is
 * added until you press Add.
 */
export default function StyleSheetPanel() {
  const [saved, setSaved] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [voice, setVoice] = useState<{ voice: Voice; sheet: string } | null>(null);
  const [busy, setBusy] = useState<"read" | "save" | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadStyleSheet(controller.signal)
      .then((text) => {
        setSaved(text);
        setDraft(text);
      })
      .catch(() => !controller.signal.aborted && setFailed("The style sheet couldn’t be loaded. Try again in a moment."));
    return () => controller.abort();
  }, []);

  const save = useCallback(async () => {
    setBusy("save");
    try {
      const text = await saveStyleSheet(draft);
      setSaved(text);
      setDraft(text);
      setFailed(null);
    } catch (error) {
      setFailed(failureWords(error, "The style sheet didn’t save. Try again in a moment."));
    } finally {
      setBusy(null);
    }
  }, [draft]);

  const read = async () => {
    setBusy("read");
    try {
      setVoice(await readVoice());
      setFailed(null);
    } catch (error) {
      setFailed(failureWords(error, "Your posts couldn’t be read. Try again in a moment."));
    } finally {
      setBusy(null);
    }
  };

  const over = sheetBytes(draft) > MAX_SHEET_BYTES;
  const dirty = saved !== null && draft.trim() !== saved.trim();
  return (
    <section className="ag-styl" aria-label="Style sheet">
      <div className="top">
        <div>
          <b>Style sheet</b>
          <span className="ag-cnt">Always in the prompt. Anything not on it is recalled by meaning, only when it helps.</span>
        </div>
        <button type="button" className="k-btn xs" disabled={busy !== null} onClick={() => void read()}>
          {busy === "read" ? "Reading your posts…" : "Read my posts"}
        </button>
      </div>
      <textarea {...areaProps("text")}
        aria-label="Style sheet"
        placeholder="Voice: plain, direct, first person. Short intros. Code early."
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        disabled={saved === null && !failed}
      />
      <div className="rdbar">
        <div className="t"><span>Size</span><b className={over ? "bad" : ""}>{sheetSize(draft)}</b></div>
        <i><u style={{ width: `${sheetFill(draft)}%` }} /></i>
      </div>
      {failed && <p className="err" role="alert">{failed}</p>}
      <div className="a">
        <button type="button" className="k-btn xs go" disabled={busy !== null || !dirty || over} onClick={() => void save()}>Save the sheet</button>
        {dirty && <button type="button" className="k-btn xs ghost" onClick={() => setDraft(saved ?? "")}>Discard changes</button>}
      </div>
      {voice && (
        <div className="found" role="status">
          <span className="ag-cnt">{voiceSummary(voice.voice)}</span>
          {voice.voice.lines.length > 0 && (
            <>
              <ul>
                {voice.voice.lines.map((line) => (
                  <li key={line.text}>
                    <span>{line.text}</span>
                    <small>{line.evidence}</small>
                    <button type="button" onClick={() => setDraft((now) => addLine(now, line.text))}>Add</button>
                  </li>
                ))}
              </ul>
              <div className="a">
                <button type="button" className="k-btn xs" onClick={() => setDraft((now) => voice.voice.lines.reduce((sheet, line) => addLine(sheet, line.text), now))}>Add all</button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
