"use client";

import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminComments, adminDeleteComment, getToken, type AdminComment } from "../../../lib/auth";
import { PageHeader } from "../../../components/ui/PageHeader";
import AdminLogout from "../../../components/AdminLogout";
import { postPath } from "../../../lib/cmsPages";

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
    <div className="admin-page">
      <PageHeader
        eyebrow="Admin"
        title={`Comments${rows ? ` · ${rows.length}` : ""}`}
        action={
          <div className="admin-toolbar">
            <Link className="btn ghost" href="/admin">
              ← Content
            </Link>
            <AdminLogout />
          </div>
        }
      />

      {err && <p className="form-error">{err}</p>}

      {rows === null ? (
        <p className="muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="muted" style={{ fontFamily: "var(--mono)", fontSize: "12px" }}>
          No comments yet.
        </p>
      ) : (
        <div className="cmt-mod-list">
          {rows.map((c) => (
            <div key={c.id} className="cmt-mod">
              <div className="cmt-mod-av" aria-hidden>
                {c.name.charAt(0).toUpperCase()}
              </div>
              <div className="cmt-mod-main">
                <div className="cmt-mod-head">
                  <span className="cmt-mod-name">{c.name}</span>
                  <span className="cmt-mod-date">{c.date}</span>
                  <span className="cmt-mod-on">on</span>
                  <Link className="cmt-mod-post" href={postPath(c.post_slug)} target="_blank">
                    {c.post_title}
                  </Link>
                </div>
                <div className="cmt-mod-text">{c.body}</div>
              </div>
              <button type="button" className="ra del" onClick={() => remove(c.id)}>
                delete
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
