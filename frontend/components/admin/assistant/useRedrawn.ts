import { useEffect, useState } from "react";
import { adminOpenDoc } from "../../../lib/admin/client";
import { redrawn, type Redrawn } from "../../../lib/agent/finished/drawings";
import { postOf, readFinished } from "../../../lib/agent/finished/read";
import type { ToolCall } from "../../../lib/agent/wire";
import { loadRenderer } from "../../../lib/editor/renderWasm";
import { postTags } from "../../../lib/metadata";

/** `reading` until it is known whether there is a drawing to show. */
type Drawings = { drawings: Redrawn[]; reading: boolean };

const NONE: Redrawn[] = [];

/**
 * The drawings a change waiting in a card would put in its post, each with the one it replaces, once they can be drawn. The server
 * puts the change in the post, so what is shown is what Accept makes. Empty for a change with no drawing in it, and when the post
 * or the renderer could not be had: the card then says the change in words, as it does until this has loaded.
 */
export function useRedrawn(call: Pick<ToolCall, "tool" | "args">): Drawings {
  const slug = postOf(call);
  const key = slug ? JSON.stringify([slug, call.tool, call.args]) : "";
  const [read, setRead] = useState<{ key: string; drawings: Redrawn[] }>({ key: "", drawings: NONE });

  useEffect(() => {
    if (!key) return;
    const asked = new AbortController();
    void (async () => {
      const [slug, tool, args] = JSON.parse(key) as [string, string, unknown];
      const doc = await adminOpenDoc(slug);
      const words = { title: doc.title, summary: doc.summary ?? "", tags: postTags(doc.metadata), body: doc.body_markdown };
      const drawings = redrawn(await readFinished(words, [{ id: "c", tool, args, keep: true }], asked.signal));
      if (drawings.length > 0) await loadRenderer();
      if (!asked.signal.aborted) setRead({ key, drawings });
    })().catch(() => void (!asked.signal.aborted && setRead({ key, drawings: NONE })));
    return () => asked.abort();
  }, [key]);

  return read.key === key ? { drawings: read.drawings, reading: false } : { drawings: NONE, reading: true };
}
