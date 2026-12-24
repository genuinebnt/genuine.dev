"use client";

import { useRouter } from "next/navigation";
import { useAssistantOn } from "../../../lib/agent/available";
import { closeTopLayer } from "../../../lib/layerHistory";
import type { LibraryRow } from "../../../lib/library";
import { MenuRow } from "../../ui/MenuRow";
import Sheet from "../../ui/Sheet";
import { AskAbout } from "../assistant/ItemAssist";
import RowActions, { type RowHandlers } from "./RowActions";
import SchedulePrompt from "./SchedulePrompt";

export type RowSheetView = "menu" | "schedule" | "ask";

/** A row's "⋯" on a phone: the same actions as the desktop menu in the shared sheet, with a date to schedule for and a question to the assistant as its other views. */
export default function RowSheet({ open, onView, onClose, onLifecycle, onDelete, onDuplicate }: RowHandlers & {
  open: { row: LibraryRow; view: RowSheetView } | null;
  onView: (view: RowSheetView) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const assistant = useAssistantOn();
  // The sheet leaves the history first, so what follows (a question, another page) starts from the Library.
  const pick = (run: () => void) => () => void closeTopLayer().then(run);
  return (
    <Sheet open={open !== null} onClose={onClose} title={open?.row.title ?? ""} view={open?.view} onBack={open && open.view !== "menu" ? () => onView("menu") : undefined}>
      {open?.view === "menu" && (
        <div role="menu" aria-label={`Actions for ${open.row.title}`}>
          <RowActions
            row={open.row}
            onLifecycle={onLifecycle}
            onDelete={onDelete}
            onDuplicate={onDuplicate}
            onSchedule={() => onView("schedule")}
            pick={pick}
            onOpen={(href) => pick(() => router.push(href))()}
          >
            {assistant && (
              <MenuRow icon="star" onClick={() => onView("ask")}>
                Ask the assistant
              </MenuRow>
            )}
          </RowActions>
        </div>
      )}
      {open?.view === "schedule" && (
        <SchedulePrompt label="Publish at" initial={open.row.scheduled_at} onCancel={() => onView("menu")} onSchedule={(at) => pick(() => onLifecycle("scheduled", at))()} />
      )}
      {open?.view === "ask" && (
        <div className="ag-ia lb-ask">
          <AskAbout item={{ kind: "document", id: open.row.slug }} title={open.row.title} />
        </div>
      )}
    </Sheet>
  );
}
