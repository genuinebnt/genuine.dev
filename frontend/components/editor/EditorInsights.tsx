"use client";

import { useAgentInsights } from "../../lib/admin/useAgentInsights";
import { InsightLines } from "../admin/InsightLines";

/**
 * What the engine has noticed about the open post (AGENT-PLAN §38, board 38 J): a long paragraph, a heading that skips a
 * level, a draft that is nearly done. It is the engine's `editor` surface narrowed to this post, and is not drawn while
 * there is nothing to say or the post has not been saved yet.
 */
export function EditorInsights({ slug }: { slug: string }) {
  const insights = useAgentInsights("editor", { subject: { kind: "post", id: slug } });
  return <InsightLines insights={insights} />;
}
