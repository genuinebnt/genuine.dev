"use client";

import ReplyDraft from "../../../components/ai/ReplyDraft";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { adminApproveGuestbookNote, adminGuestbook, adminRemoveGuestbookNote, failureReason } from "../../../lib/admin/client";
import { getToken } from "../../../lib/auth";
import type { OwnerGuestbookNote } from "../../../lib/guestbook";
import EmptyState from "../../../components/ui/EmptyState";

/** Guestbook notes: a note shows on `/guestbook` once approved; the email stays here. */
export default function AdminGuestbookPage() {
  const confirm = useConfirm();
  const router = useRouter();
  const [notes, setNotes] = useState<OwnerGuestbookNote[] | null>(null);
  const [problem, setProblem] = useState("");

  const load = () => adminGuestbook().then(setNotes);

  useEffect(() => {
    if (!getToken()) {
      router.push("/admin/login");
      return;
    }
    load().catch(() => router.push("/admin/login"));
  }, [router]);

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

  const waiting = notes?.filter((note) => !note.approved) ?? [];
  const shown = notes?.filter((note) => note.approved) ?? [];

  const rows = (list: OwnerGuestbookNote[], canApprove: boolean) => (
    <section className="ly-pn mod-list">
      {list.map((note) => (
        <div key={note.id} className="mod-row">
          <div className="mod-main">
            <div className="mod-head">
              <b>{note.name}</b>
              <time>{note.date}</time>
              {note.email && <span>{note.email}</span>}
            </div>
            <p>{note.body}</p>
            <ReplyDraft source="guestbook" message={note.body} />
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

      {problem && <p className="k-help err">{problem}</p>}

      {notes === null ? (
        <p className="k-help">Loading…</p>
      ) : notes.length === 0 ? (
        <EmptyState title="No notes yet" text="Notes readers leave on the guestbook page wait here until you show them, and ring the bell when they arrive." />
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
