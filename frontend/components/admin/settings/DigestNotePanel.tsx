"use client";

import { useEffect, useState } from "react";
import { adminDigestNote, adminPutDigestNote, failureReason, type DigestNote } from "../../../lib/admin/client";
import { formatDay } from "../../../lib/dates";
import { areaProps, fieldProps } from "../../../lib/fieldKinds";
import EditWithAi from "../editAi/EditWithAi";
import ErrorNote from "../../ui/ErrorNote";

const SUBJECT_MAX = 120;
const INTRO_MAX = 600;

/**
 * Settings → Newsletter → Next digest (board 5c-3): a subject and a few lines that ride on the next digest only. Edit
 * with AI fills the two fields; Save keeps them and the preview below re-renders from `onSaved`.
 */
export default function DigestNotePanel({ goesOut, onSaved }: { goesOut: string | null; onSaved: () => void }) {
  const [saved, setSaved] = useState<DigestNote | null>(null);
  const [subject, setSubject] = useState("");
  const [intro, setIntro] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void adminDigestNote()
      .then((note) => {
        setSaved(note);
        setSubject(note.subject);
        setIntro(note.intro);
      })
      .catch(() => setError("The note didn't load. Reload the page to try again."));
  }, []);

  if (!saved) return error ? <ErrorNote>{error}</ErrorNote> : null;

  const changed = subject !== saved.subject || intro !== saved.intro;
  const written = subject.trim() !== "" || intro.trim() !== "";
  const wentOut = saved.sent_at !== null && !changed && written;

  const save = async (next: { subject: string; intro: string }) => {
    setBusy(true);
    setError(null);
    try {
      const note = await adminPutDigestNote(next);
      setSaved(note);
      setSubject(note.subject);
      setIntro(note.intro);
      onSaved();
    } catch (e) {
      setError(failureReason(e, "The note wasn't saved. A subject is one line of at most 120 characters."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="ly-pn set-pn set-lead ea-digest" aria-label="Next digest">
      <h5 className="ly-pnh">
        <span>Next digest</span>
        {wentOut ? <span className="k-pill">sent {formatDay(saved.sent_at ?? "", { weekday: "short" })}</span> : goesOut && <span>goes out {goesOut}</span>}
      </h5>
      <EditWithAi
        kind="digest_note"
        values={{ subject, intro }}
        onChange={(changes) => {
          if (changes.subject !== undefined) setSubject(changes.subject);
          if (changes.intro !== undefined) setIntro(changes.intro);
        }}
      />
      {wentOut && (
        <p className="k-help">
          This note went out with the last digest and will not go out again. Change either field and Save to write the next one.
        </p>
      )}
      {!written && !wentOut && (
        <p className="k-help">
          Add a subject or a few lines and they go out with the next digest, once. Leave both empty and it uses its usual subject and just lists the posts.
        </p>
      )}
      <label className="k-fld-l" htmlFor="digest-note-subject">
        Subject
      </label>
      <input
        {...fieldProps("text")}
        id="digest-note-subject"
        className="k-inp"
        maxLength={SUBJECT_MAX}
        placeholder="usual subject"
        value={subject}
        onChange={(event) => setSubject(event.target.value)}
      />
      <span className="k-help">
        {subject.length} of {SUBJECT_MAX} · replaces the usual subject
      </span>
      <label className="k-fld-l" htmlFor="digest-note-intro">
        Intro
      </label>
      <textarea
        {...areaProps("text")}
        id="digest-note-intro"
        className="k-inp set-area"
        rows={3}
        maxLength={INTRO_MAX}
        value={intro}
        onChange={(event) => setIntro(event.target.value)}
      />
      <span className="k-help">
        {intro.length} of {INTRO_MAX} · shown above the posts, plain text
      </span>
      {error && (
        <ErrorNote>
          {error}
        </ErrorNote>
      )}
      <div className="ea-digest-acts">
        <button type="button" className="set-btn p" disabled={busy || !changed} onClick={() => void save({ subject, intro })}>
          Save
        </button>
        <button
          type="button"
          className="set-btn"
          disabled={busy || !changed}
          onClick={() => {
            setSubject(saved.subject);
            setIntro(saved.intro);
            setError(null);
          }}
        >
          Discard changes
        </button>
        <button type="button" className="set-btn" disabled={busy || (!written && !saved.subject && !saved.intro)} onClick={() => void save({ subject: "", intro: "" })}>
          Clear note
        </button>
      </div>
    </section>
  );
}
