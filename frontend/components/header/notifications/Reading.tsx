import type { MouseEvent } from "react";
import { makeSeriesPrompt, planSections } from "../../../lib/admin/notificationPlan";
import { isMarkdownBody, noticeThread } from "../../../lib/admin/notifications";
import type { AdminNotification } from "../../../lib/admin/types";
import type { DockRequest } from "../../../lib/agent/dock";
import { formatDay, formatTime } from "../../../lib/dates";
import { showToast } from "../../../lib/toast";
import AskAiButton from "../../ai/AskAiButton";
import RichAnswer from "../../ai/RichAnswer";
import RowActions from "./RowActions";

/** One notification with its whole body, for what a row could only hint at. */
export default function Reading({
  item,
  busy,
  onAction,
  onFollow,
  onLink,
  onAsk,
}: {
  item: AdminNotification;
  busy: boolean;
  onAction: (verb: "approve" | "retry") => void;
  onFollow: () => void;
  /** A link to a page of this site, written inside the body. */
  onLink: (href: string) => void;
  /** Hands something to the assistant, which opens in place of the panel. */
  onAsk: (request: DockRequest) => void;
}) {
  const thread = noticeThread(item);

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
        {isMarkdownBody(item) ? (
          planSections(item.body).map((section, i) => (
            <section key={i}>
              <RichAnswer text={section.text} streaming={false} />
              {section.series && (
                <AskAiButton
                  feature="agent"
                  aria-label={`Make this series: ${section.series}`}
                  onAsk={() => onAsk({ thread: thread ?? undefined, prompt: makeSeriesPrompt(section, thread !== null) })}
                >
                  Make this series
                </AskAiButton>
              )}
            </section>
          ))
        ) : (
          <p className="nt-raw">{item.body}</p>
        )}
      </div>
      <div className="nt-acts">
        <RowActions item={item} busy={busy} onAction={onAction} onFollow={onFollow} />
        {thread && (
          <AskAiButton feature="agent" onAsk={() => onAsk({ thread })}>
            Discuss with the assistant
          </AskAiButton>
        )}
        <button type="button" className="k-btn xs ghost" onClick={copy}>
          Copy
        </button>
      </div>
    </article>
  );
}
