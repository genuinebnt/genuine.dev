import Link from "next/link";
import { rowActions } from "../../../lib/admin/notifications";
import type { AdminNotification } from "../../../lib/admin/types";

/** The buttons for what can be done about a notification, on its row and on its whole view. */
export default function RowActions({
  item,
  busy,
  onAction,
  onFollow,
}: {
  item: AdminNotification;
  /** True while one of these actions is running. */
  busy: boolean;
  onAction: (verb: "approve" | "retry") => void;
  onFollow: () => void;
}) {
  return rowActions(item).map((action, i) => {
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
  });
}
