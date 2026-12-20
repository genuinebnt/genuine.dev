"use client";

import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminComments, adminDeleteComment, getToken, type AdminComment } from "../../../lib/auth";
import ReplyDraft from "../../../components/ai/ReplyDraft";
import { initials } from "../../../lib/avatar";
import { postPath } from "../../../lib/cmsPages";
import EmptyState from "../../../components/ui/EmptyState";

export default function AdminCommentsPage() {
  const confirm = useConfirm();
  const router = useRouter();
  const [rows, setRows] = useState<AdminComment[] | null>(null);
  const [err, setErr] = useState("");

  function load() {
    adminComments()
      .then(setRows)
      .catch(() => router.push("/admin/login"));
  }

  useEffect(() => {
    if (!getToken()) {
      router.push("/admin/login");
      return;
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function remove(id: string) {
    if (!(await confirm({ title: "Delete this comment?", body: "This cannot be undone.", confirmLabel: "Delete", danger: true }))) return;
    try {
      await adminDeleteComment(id);
      setRows((prev) => prev?.filter((c) => c.id !== id) ?? null);
    } catch {
      setErr("Failed to delete comment.");
    }
  }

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
        {rows && <span className="k-pill">{rows.length} comments</span>}
      </div>

      {err && <p className="k-help err">{err}</p>}

      {rows === null ? (
        <p className="k-help">Loading…</p>
      ) : rows.length === 0 ? (
        <EmptyState title="No comments yet" text="Comments left on posts show up here for review, and ring the bell when they arrive." />
      ) : (
        <section className="ly-pn cm-mod-list">
          {rows.map((c) => (
            <div key={c.id} className="cm-row">
              <span className="cm-av" aria-hidden>
                {initials(c.name)}
              </span>
              <div className="cm-main">
                <div className="cm-head">
                  <b>{c.name}</b>
                  <time>{c.date}</time>
                  <span>on</span>
                  <Link href={postPath(c.post_slug)} target="_blank">
                    {c.post_title}
                  </Link>
                </div>
                <p className="cm-text">{c.body}</p>
                <ReplyDraft source="comment" message={c.body} postTitle={c.post_title} />
              </div>
              <button type="button" className="k-btn xs ghost" onClick={() => remove(c.id)}>
                Delete
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
