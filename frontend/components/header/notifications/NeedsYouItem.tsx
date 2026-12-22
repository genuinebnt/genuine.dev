import Link from "next/link";
import type { CSSProperties } from "react";
import { groupTitle, notificationLook, rowActions, shortAge, type NotificationGroup } from "../../../lib/admin/notifications";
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
  onFollow,
}: {
  group: NotificationGroup;
  index: number;
  now: Date;
  leaving: boolean;
  /** True while one of this row's actions is running. */
  busy: boolean;
  onDismiss: () => void;
  onAction: (verb: "approve" | "retry") => void;
  onFollow: () => void;
}) {
  const item = group.latest;
  const look = notificationLook(item);
  return (
    <div className={`nt-item${look.tone ? ` ${look.tone}` : ""}${leaving ? " out" : ""}`} style={{ "--i": index } as CSSProperties}>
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
          <div className="nt-acts">
            {rowActions(item).map((action, i) => {
              const kind = action.do === "approve" ? " go" : i > 0 ? " ghost" : "";
              return action.do === "open" ? (
                <Link key={action.label} className={`k-btn xs${kind}`} href={action.href} onClick={onFollow}>
                  {action.label}
                </Link>
              ) : (
                <button key={action.label} type="button" className={`k-btn xs${kind}`} disabled={busy} onClick={() => onAction(action.do)}>
                  {action.label}
                </button>
              );
            })}
          </div>
        </div>
        <button className="nt-x" type="button" onClick={onDismiss} aria-label={`Dismiss: ${groupTitle(group)}`}>
          <CloseGlyph />
        </button>
      </div>
    </div>
  );
}
