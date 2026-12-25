"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useState } from "react";
import { adminAddChange, adminChanges, adminRemoveChange } from "../../lib/admin/client";
import type { ChangeEntry } from "../../lib/changes";
import { changeDay } from "../../lib/changes";
import { ChangeNoteText } from "../post/ChangeNotes";
import { failureWords } from "../../lib/failureWords";
import CloseIcon from "../ui/CloseIcon";
import ErrorNote from "../ui/ErrorNote";

/**
 * "Notes for readers" on a live document: the lines its readers see under "What changed"
 * and in the "Updated since you read it" callout. `code`, ~~old~~ and ++new++ mark words.
 */
export function ReaderNotes({ slug }: { slug: string }) {
  const [notes, setNotes] = useState<ChangeEntry[] | null>(null);
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    adminChanges(slug)
      .then((list) => !cancelled && setNotes(list))
      .catch((error: unknown) => !cancelled && setProblem(failureWords(error, "The notes could not be loaded")));
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const add = async () => {
    if (!draft.trim()) return;
    try {
      const made = await adminAddChange(slug, draft);
      setNotes((list) => [made, ...(list ?? [])]);
      setDraft("");
      setProblem(null);
    } catch (error) {
      setProblem(failureWords(error, "Couldn't add the note"));
    }
  };

  const remove = async (id: string) => {
    await adminRemoveChange(slug, id);
    setNotes((list) => (list ?? []).filter((note) => note.id !== id));
  };

  return (
    <div className="ed-notes">
      <div className="k-lab">Notes for readers</div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input {...fieldProps("text")} className="k-inp" value={draft} maxLength={280} placeholder="What changed, in a line" aria-label="What changed" onChange={(e) => setDraft(e.target.value)} />
        <button className="k-btn xs" type="submit" disabled={!draft.trim()}>
          Add
        </button>
      </form>
      {problem && <ErrorNote>{problem}</ErrorNote>}
      {notes?.map((note) => (
        <div key={note.id} className="ed-note">
          <b>{changeDay(note.date)}</b>
          <span>
            <ChangeNoteText note={note.note} />
          </span>
          <button type="button" aria-label="Delete the note" onClick={() => void remove(note.id)}>
            <CloseIcon size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
