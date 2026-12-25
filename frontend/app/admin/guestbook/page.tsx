"use client";

import { areaProps } from "@/lib/fieldKinds";
import ReplyDraft from "../../../components/ai/ReplyDraft";
import { MAX_REPLY } from "../../../lib/guestbook";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { adminApproveGuestbookNote, adminGuestbook, adminRemoveGuestbookNote, adminReplyGuestbookNote, failureReason } from "../../../lib/admin/client";
import { hasSession } from "../../../lib/auth";
import type { OwnerGuestbookNote } from "../../../lib/guestbook";
import EmptyState from "../../../components/ui/EmptyState";
import LoadError from "../../../components/admin/LoadError";
import { useLoadError } from "../../../hooks/useLoadError";
import { useChangedMark, useSiteChanges } from "../../../hooks/useSiteChanges";
import { usePageContext } from "../../../hooks/usePageContext";
import { guestbookContext } from "../../../lib/agent/pageWords";
import ErrorNote from "../../../components/ui/ErrorNote";
import { RowsWaiting } from "@/components/ui/Skeleton";

/** Guestbook notes: a note shows on `/guestbook` once approved; the email stays here. */
export default function AdminGuestbookPage() {
  const changed = useChangedMark();
  const confirm = useConfirm();
  const router = useRouter();
  const { reason: loadError, failed, loaded } = useLoadError();
  const [notes, setNotes] = useState<OwnerGuestbookNote[] | null>(null);
  const [problem, setProblem] = useState("");

  const load = () => adminGuestbook().then(setNotes);
  const open = useCallback(() => {
    adminGuestbook().then((list) => {
      loaded();
      setNotes(list);
    }, failed);
  }, [failed, loaded]);
  useSiteChanges(["guestbook"], open);

  useEffect(() => {
    if (!hasSession()) {
      router.push("/admin/login");
      return;
    }
    open();
  }, [open, router]);

  const approve = async (note: OwnerGuestbookNote) => {
    try {
      await adminApproveGuestbookNote(note.id);
      await load();
    } catch (error) {
      setProblem(failureReason(error, "Couldn't show the note."));
    }
  };

  const remove = async (note: OwnerGuestbookNote) => {
    if (!(await confirm({ title: `Delete ${note.name}'s note?`, body: "This cannot be undone.", confirmLabel: "Delete", danger: true }))) return;
    try {
      await adminRemoveGuestbookNote(note.id);
      await load();
    } catch (error) {
      setProblem(failureReason(error, "Couldn't delete the note."));
    }
  };

  usePageContext(guestbookContext(notes ?? []));
  const waiting = notes?.filter((note) => !note.approved) ?? [];
  const shown = notes?.filter((note) => note.approved) ?? [];

  const rows = (list: OwnerGuestbookNote[], canApprove: boolean) => (
    <section className="ly-pn mod-list">
      {list.map((note) => (
        <div key={note.id} className="mod-row" {...changed(note.id)}>
          <div className="mod-main">
            <div className="mod-head">
              <b>{note.name}</b>
              <time>{note.date}</time>
              {note.email && <span>{note.email}</span>}
            </div>
            <p>{note.body}</p>
            <PublicReply note={note} onSaved={load} onProblem={setProblem} />
          </div>
          <div className="mod-acts">
            {canApprove && (
              <button type="button" className="k-btn xs" onClick={() => approve(note)}>
                Show
              </button>
            )}
            <button type="button" className="k-btn xs ghost" onClick={() => remove(note)}>
              Delete
            </button>
          </div>
        </div>
      ))}
    </section>
  );

  return (
    <div className="ly-page set-page">
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <Link href="/admin">Library</Link>
            <i>/</i>
            <span>Guestbook</span>
          </div>
          <h1 className="ly-h1">
            Guestbook <em className="rgb">notes.</em>
          </h1>
        </div>
        <span style={{ flex: 1 }} />
        {notes && <span className="k-pill">{waiting.length} waiting</span>}
      </div>

      {problem && <ErrorNote>{problem}</ErrorNote>}

      {notes === null && loadError ? (
        <LoadError title="The guestbook could not be loaded" reason={loadError} onRetry={open} />
      ) : notes === null ? (
        <RowsWaiting of="the guestbook" height={72} />
      ) : notes.length === 0 ? (
        <EmptyState title="No notes yet" query="guestbook" text="Notes readers leave on the guestbook page wait here until you show them, and ring the bell when they arrive." />
      ) : (
        <>
          <div className="k-sech">
            <span className="t">Waiting for you</span>
            <span className="rule" />
          </div>
          {waiting.length === 0 ? <p className="k-help">Nothing waiting. New notes ring the bell.</p> : rows(waiting, true)}
          {shown.length > 0 && (
            <>
              <div className="k-sech">
                <span className="t">Shown on the page</span>
                <span className="rule" />
              </div>
              {rows(shown, false)}
            </>
          )}
        </>
      )}
    </div>
  );
}

/** The owner's public answer under a note (board 31, M252): shown on the guestbook beneath it, written here. */
function PublicReply({ note, onSaved, onProblem }: { note: OwnerGuestbookNote; onSaved: () => Promise<unknown>; onProblem: (text: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (reply: string) => {
    setBusy(true);
    onProblem("");
    try {
      await adminReplyGuestbookNote(note.id, reply);
      await onSaved();
      setText(null);
    } catch (error) {
      onProblem(failureReason(error, "Couldn't save the reply."));
    } finally {
      setBusy(false);
    }
  };

  if (text === null) {
    return (
      <div className="gb-owner-reply">
        {note.reply && (
          <p className="gb-reply-now">
            <b>Your reply · {note.reply.date}</b> {note.reply.body}
          </p>
        )}
        <div className="k-acts">
          {note.approved && (
            <button type="button" className="k-btn xs" onClick={() => setText(note.reply?.body ?? "")}>
              {note.reply ? "Edit reply" : "Reply under the note"}
            </button>
          )}
          {note.reply && (
            <button type="button" className="k-btn xs ghost" disabled={busy} onClick={() => void save("")}>
              Take reply back
            </button>
          )}
        </div>
        <ReplyDraft source="guestbook" message={note.body} onUse={note.approved ? setText : undefined} />
      </div>
    );
  }
  return (
    <div className="gb-owner-reply">
      <textarea {...areaProps("text")} className="k-inp set-area" rows={3} maxLength={MAX_REPLY} aria-label={`Reply to ${note.name}`} value={text} onChange={(event) => setText(event.target.value)} />
      <div className="k-acts">
        <button type="button" className="k-btn xs go" disabled={busy || !text.trim()} onClick={() => void save(text)}>
          {busy ? "Saving…" : "Show reply"}
        </button>
        <button type="button" className="k-btn xs ghost" onClick={() => setText(null)}>
          Cancel
        </button>
        <small className="k-help">{text.length} of {MAX_REPLY} · visitors see it under the note</small>
      </div>
    </div>
  );
}
