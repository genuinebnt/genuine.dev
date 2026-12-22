import type { MouseEvent } from "react";
import { isMarkdownBody } from "../../../lib/admin/notifications";
import type { AdminNotification } from "../../../lib/admin/types";
import { formatDay, formatTime } from "../../../lib/dates";
import { showToast } from "../../../lib/toast";
import RichAnswer from "../../ai/RichAnswer";
import RowActions from "./RowActions";

/** One notification with its whole body, for what a row could only hint at. */
export default function Reading({
  item,
  busy,
  onAction,
  onFollow,
  onLink,
}: {
  item: AdminNotification;
  busy: boolean;
  onAction: (verb: "approve" | "retry") => void;
  onFollow: () => void;
  /** A link to a page of this site, written inside the body. */
  onLink: (href: string) => void;
}) {
  function followInBody(event: MouseEvent) {
    const href = (event.target as Element).closest("a")?.getAttribute("href");
    // A modified click opens a new tab, and the sheet has already taken its own links.
    if (!href?.startsWith("/") || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onLink(href);
  }

  const copy = () => void navigator.clipboard?.writeText(item.body).then(() => showToast({ text: "Copied" }));

  return (
    <article className="nt-read">
      <h3>{item.title}</h3>
      <time dateTime={item.created_at}>
        {formatDay(item.created_at, { local: true })} · {formatTime(item.created_at, { local: true })}
      </time>
      <div className="nt-full" onClick={followInBody}>
        {isMarkdownBody(item) ? <RichAnswer text={item.body} streaming={false} /> : <p className="nt-raw">{item.body}</p>}
      </div>
      <div className="nt-acts">
        <RowActions item={item} busy={busy} onAction={onAction} onFollow={onFollow} />
        <button type="button" className="k-btn xs ghost" onClick={copy}>
          Copy
        </button>
      </div>
    </article>
  );
}
