import Link from "next/link";
import { notificationLook, type NotificationGroup, groupTitle } from "../../../lib/admin/notifications";

/** One line of the panel's timeline: an update or an earlier notification, linked to its page when it has one. */
export default function TimelineRow({ group, when, onFollow }: { group: NotificationGroup; when: string; onFollow: () => void }) {
  const item = group.latest;
  const look = notificationLook(item);
  // A folded row speaks for several items, so one item's detail would mislead.
  const detail = group.ids.length > 1 ? "" : [item.resolved_at ? "Fixed" : "", item.body].filter(Boolean).join(" · ");
  const content = (
    <>
      <i className="nt-ico">{look.outcome === "er" ? "!" : look.outcome === "ok" ? "✓" : look.icon}</i>
      <span className="nt-tx">
        <span>
          {groupTitle(group)}
          {group.ids.length > 1 && <b className="nt-count">{group.ids.length}</b>}
        </span>
        {detail && <small>{detail}</small>}
      </span>
      <time>{when}</time>
    </>
  );
  return (
    <li className={`nt-note${look.outcome ? ` ${look.outcome}` : ""}`}>
      {item.href ? (
        <Link href={item.href} onClick={onFollow}>
          {content}
        </Link>
      ) : (
        <div>{content}</div>
      )}
    </li>
  );
}
