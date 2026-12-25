import Link from "next/link";
import { groupTitle, needsReading, notificationLook, rowSummary, type NotificationGroup } from "../../../lib/admin/notifications";
import LineIcon from "../../ui/LineIcon";

/**
 * One line of the panel's timeline: an update or an earlier notification. A body too long for the row opens whole in the panel;
 * otherwise the row links to its page when it has one.
 */
export default function TimelineRow({
  group,
  when,
  onFollow,
  onRead,
}: {
  group: NotificationGroup;
  when: string;
  onFollow: () => void;
  onRead: () => void;
}) {
  const item = group.latest;
  const look = notificationLook(item);
  // A folded row speaks for several items, so one item's detail would mislead.
  const single = group.ids.length === 1;
  const detail = single ? [item.resolved_at ? "Fixed" : "", rowSummary(item)].filter(Boolean).join(" · ") : "";
  const long = single && needsReading(item.body);
  const content = (
    <>
      <i className="nt-ico">
        <LineIcon name={look.outcome === "er" ? "alert" : look.outcome === "ok" ? "check" : look.icon} size={13} />
      </i>
      <span className="nt-tx">
        <span>
          {groupTitle(group)}
          {group.ids.length > 1 && <b className="nt-count">{group.ids.length}</b>}
        </span>
        {detail && <small>{detail}</small>}
        {long && <em className="nt-more">Read all</em>}
      </span>
      <time>{when}</time>
    </>
  );
  return (
    <li className={`nt-note${look.outcome ? ` ${look.outcome}` : ""}`}>
      {long ? (
        <button type="button" onClick={onRead}>
          {content}
        </button>
      ) : item.href ? (
        <Link href={item.href} onClick={onFollow}>
          {content}
        </Link>
      ) : (
        <div>{content}</div>
      )}
    </li>
  );
}
