"use client";

import { useEffect, useState } from "react";
import { notFound } from "next/navigation";
import { API } from "../lib/api";
import type { PostDetail } from "../lib/api";
import { getToken } from "../lib/auth";
import DocArticle from "./DocArticle";

type State = { status: "checking" } | { status: "found"; doc: PostDetail } | { status: "missing" };

/**
 * Renders an unpublished doc at its public URL, but only for a signed-in admin. The
 * public endpoint 404s on drafts; when the viewer has a session, this fetches the same
 * rendered detail from the admin-guarded endpoint so a draft can be previewed — and
 * published — at the address it will actually live at. Everyone else gets a real 404.
 */
export default function AdminDraftDoc({ slug, kind }: { slug: string; kind: "projects" | "posts" | "pages" }) {
  const [state, setState] = useState<State>({ status: "checking" });

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setState({ status: "missing" });
      return;
    }
    let live = true;
    fetch(`${API}/api/admin/docs/${slug}/rendered`, {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
    })
      .then((res) => (res.ok ? (res.json() as Promise<PostDetail>) : null))
      .then((doc) => {
        if (!live) return;
        setState(doc ? { status: "found", doc } : { status: "missing" });
      })
      .catch(() => live && setState({ status: "missing" }));
    return () => {
      live = false;
    };
  }, [slug]);

  useEffect(() => {
    if (state.status === "missing") notFound();
  }, [state.status]);

  if (state.status !== "found") return null;

  return (
    <>
      <div className="draft-preview-banner">
        Draft preview — not published. Only you can see this.
      </div>
      <DocArticle doc={state.doc} meta={kind === "posts"} />
    </>
  );
}
