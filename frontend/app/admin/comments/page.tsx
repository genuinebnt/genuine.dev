"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminApproveComment, adminComments, adminDeleteComment, adminReplyToComment, getToken, type AdminComment } from "../../../lib/auth";
import { showTrashedToast } from "../../../lib/admin/trash";
import { areaProps } from "@/lib/fieldKinds";
import ReplyDraft from "../../../components/ai/ReplyDraft";
import { initials } from "../../../lib/avatar";
import { postPath } from "../../../lib/cmsPages";
import EmptyState from "../../../components/ui/EmptyState";
import LoadError from "../../../components/admin/LoadError";
import { useLoadError } from "../../../hooks/useLoadError";
import { codeParts } from "../../../lib/inlineCode";
import { formatDay } from "../../../lib/dates";

export default function AdminCommentsPage() {
  const router = useRouter();
  const { reason: loadError, failed, loaded } = useLoadError();
  const [rows, setRows] = useState<AdminComment[] | null>(null);
  const [err, setErr] = useState("");
  const [replying, setReplying] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  function load() {
    adminComments().then(
      (comments) => {
        loaded();
        setRows(comments);
      },
      failed,
    );
  }

  useEffect(() => {
    if (!getToken()) {
      router.push("/admin/login");
      return;
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Moves a comment and its replies to the Trash, where they wait 30 days. */
  async function remove({ id, name }: AdminComment) {
    try {
      const entry = await adminDeleteComment(id);
      setRows((prev) => prev?.filter((c) => c.id !== id && c.parent_id !== id) ?? null);
      showTrashedToast(`the comment by ${name}`, [entry], load);
    } catch {
      setErr("Failed to delete comment.");
    }
  }

  async function approve(id: string) {
    setErr("");
    try {
      await adminApproveComment(id);
      setRows((prev) => prev?.map((c) => (c.id === id ? { ...c, held: false } : c)) ?? null);
    } catch {
      setErr("Failed to approve the comment.");
    }
  }

  async function sendReply(id: string) {
    if (!draft.trim()) return;
    setSending(true);
    setErr("");
    try {
      const reply = await adminReplyToComment(id, draft);
      setRows((prev) => (prev ? [reply, ...prev] : [reply]));
      setReplying(null);
      setDraft("");
    } catch {
      setErr("Failed to send the reply.");
    } finally {
      setSending(false);
    }
  }

  const waiting = rows?.filter((c) => c.held).length ?? 0;

  return (
    <div className="ly-page set-page">
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <Link href="/admin">Library</Link>
            <i>/</i>
            <span>Comments</span>
          </div>
          <h1 className="ly-h1">
            Reader <em className="rgb">comments.</em>
          </h1>
        </div>
        <span style={{ flex: 1 }} />
        {waiting > 0 && <span className="k-pill warn">{waiting} waiting</span>}
        {rows && <span className="k-pill">{rows.length} comments</span>}
      </div>

      {err && <p className="k-help err">{err}</p>}

      {rows === null && loadError ? (
        <LoadError title="The comments could not be loaded" reason={loadError} onRetry={load} />
      ) : rows === null ? (
        <p className="k-help">Loading…</p>
      ) : rows.length === 0 ? (
        <EmptyState title="No comments yet" text="Comments left on posts show up here for review, and ring the bell when they arrive." />
      ) : (
        <section className="ly-pn cm-mod-list">
          {rows.map((c) => (
            <div key={c.id} className={`cm-row${c.parent_id ? " re" : ""}${c.held ? " held" : ""}`}>
              <span className="cm-av" aria-hidden>
                {initials(c.name)}
              </span>
              <div className="cm-main">
                <div className="cm-head">
                  <b>{c.name}</b>
                  {c.by_owner && <span className="cm-own">author</span>}
                  {c.held && <span className="cm-hold">waiting</span>}
                  {c.parent_name && <span>replying to {c.parent_name}</span>}
                  <time>{formatDay(c.date, { year: "auto", local: true })}</time>
                  <span className="cm-on">
                    on{" "}
                    <Link href={postPath(c.post_slug)} target="_blank">
                      {c.post_title}
                    </Link>
                  </span>
                </div>
                <p className="cm-text">{codeParts(c.body).map((part, at) => (part.code ? <code key={at}>{part.text}</code> : part.text))}</p>
                {replying === c.id ? (
                  <div className="cm-reply">
                    <textarea {...areaProps("text")} className="k-inp set-area" aria-label={`Reply to ${c.name}`} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={4000} rows={3} autoFocus />
                    <div className="cm-reply-ac">
                      <button type="button" className="k-btn xs fg" disabled={sending || !draft.trim()} onClick={() => sendReply(c.id)}>
                        {sending ? "Sending…" : "Send reply"}
                      </button>
                      <button type="button" className="k-btn xs ghost" onClick={() => setReplying(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <ReplyDraft source="comment" message={c.body} postTitle={c.post_title} />
                )}
              </div>
              <div className="cm-acts">
                {c.held && (
                  <button type="button" className="k-btn xs fg" onClick={() => approve(c.id)}>
                    Approve
                  </button>
                )}
                {!c.held && replying !== c.id && (
                  <button type="button" className="k-btn xs" onClick={() => { setReplying(c.id); setDraft(""); }}>
                    Reply
                  </button>
                )}
                <button type="button" className="k-btn xs ghost cm-del" onClick={() => remove(c)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
