import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { groupTitle, notificationLook, rowActions, shortAge, type NotificationGroup } from "../../../lib/admin/notifications";
import { areaProps } from "../../../lib/fieldKinds";
import CloseGlyph from "./CloseGlyph";

/** A notification that waits on the owner, with what can be done about it right there. */
export default function NeedsYouItem({
  group,
  index,
  now,
  leaving,
  busy,
  onDismiss,
  onAction,
  onReply,
  onFollow,
}: {
  group: NotificationGroup;
  index: number;
  now: Date;
  leaving: boolean;
  /** True while one of this row's actions is running. */
  busy: boolean;
  onDismiss: () => void;
  onAction: (verb: "approve" | "delete" | "retry") => void;
  /** Resolves to false when the reply did not go out, so what was typed stays. */
  onReply: (text: string) => Promise<boolean>;
  onFollow: () => void;
}) {
  const item = group.latest;
  const look = notificationLook(item);
  const [replying, setReplying] = useState(false);
  const [draft, setDraft] = useState("");

  async function send() {
    if (!draft.trim() || busy) return;
    if (await onReply(draft.trim())) setReplying(false);
  }

  return (
    <div className={`nt-item${look.tone ? ` ${look.tone}` : ""}${replying ? " open" : ""}${leaving ? " out" : ""}`} style={{ "--i": index } as CSSProperties}>
      <div className="nt-in">
        <span className="nt-ico2" aria-hidden="true">
          {look.icon}
        </span>
        <div className="nt-tx">
          <div className="nt-top">
            {item.href ? (
              <Link href={item.href} onClick={onFollow}>
                {groupTitle(group)}
              </Link>
            ) : (
              <span>{groupTitle(group)}</span>
            )}
            {group.ids.length > 1 && <b className="nt-count">{group.ids.length}</b>}
            <time>{shortAge(item.created_at, now)}</time>
          </div>
          {item.body && <small>{item.body}</small>}
          {item.quote && <p className="nt-quote">{item.quote}</p>}
          {replying ? (
            <>
              <textarea
                {...areaProps("text")}
                className="k-inp nt-reply"
                aria-label="Your reply"
                rows={3}
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  // Escape belongs to the reply box first; the panel stays open.
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setReplying(false);
                  }
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
                }}
              />
              <div className="nt-acts">
                <button type="button" className="k-btn xs go" disabled={busy || !draft.trim()} onClick={() => void send()}>
                  Approve and reply
                </button>
                <button type="button" className="k-btn xs ghost" onClick={() => setReplying(false)}>
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <div className="nt-acts">
              {rowActions(item).map((action, i) => {
                const kind = action.do === "approve" ? " go" : i > 0 && action.do !== "reply" ? " ghost" : "";
                return action.do === "open" ? (
                  <Link key={action.label} className={`k-btn xs${kind}`} href={action.href} onClick={onFollow}>
                    {action.label}
                  </Link>
                ) : (
                  <button
                    key={action.label}
                    type="button"
                    className={`k-btn xs${kind}`}
                    disabled={busy}
                    onClick={() => (action.do === "reply" ? setReplying(true) : onAction(action.do))}
                  >
                    {action.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <button className="nt-x" type="button" onClick={onDismiss} aria-label={`Dismiss: ${groupTitle(group)}`}>
          <CloseGlyph />
        </button>
      </div>
    </div>
  );
}
