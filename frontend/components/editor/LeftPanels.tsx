"use client";

import { useEffect, type CSSProperties } from "react";
import type { RevisionDetail } from "../../lib/admin/types";
import type { EditorSession } from "./useEditorSession";
import { PINS_STORAGE_KEY, RECENT_STORAGE_KEY, togglePin, touchRecent } from "../../lib/editor/recents";
import type { Check } from "../../lib/editor/checks";
import { AiSlot } from "./AiSlot";
import { ChecksTab } from "./ChecksTab";
import { Explorer } from "./ExplorerPanel";
import { Find } from "./FindPanel";
import { History, type RevisionsState } from "./HistoryPanel";
import { Outline } from "./OutlinePanel";
import type { CuttingsState } from "./useCuttings";
import type { PurposeCheck } from "./usePurposeCheck";
import { useStoredList } from "./useStoredList";
import { PanelGrip } from "./PanelGrip";
import { PanelHeader } from "./PanelHeader";

type ResizeHandler = (side: "left" | "right", width: number | null, final?: boolean) => void;

const TITLES = { files: "Explorer", outline: "Outline", find: "Find", history: "History", checks: "Checks", ai: "✦ AI" } as const;

/** The left panel: Explorer, Outline, Find or History, per the activity bar, and Checks or AI once they are moved here (M315). */
export function LeftPanel({ session, width, onResize, onResizing, history, cuttings, purposes, onCompare, onCheckAction, aiHost, findSeed, onFindSeeded }: { session: EditorSession; width: number; onResize: ResizeHandler; onResizing: (on: boolean) => void; history: RevisionsState; cuttings: CuttingsState; purposes: PurposeCheck; onCompare: (revision: RevisionDetail, label: string) => void; onCheckAction: (check: Check) => void; aiHost: HTMLElement; findSeed: string | null; onFindSeeded: () => void }) {
  const { layout, initial } = session;
  const [pins, setPins] = useStoredList(PINS_STORAGE_KEY);
  const [recent, setRecent] = useStoredList(RECENT_STORAGE_KEY);
  // Every document opened here goes to the top of Recent, whichever panel is showing.
  useEffect(() => {
    if (initial.slug) setRecent((current) => touchRecent(current, initial.slug));
  }, [initial.slug, setRecent]);
  return (
    <section className={`pane l${layout.leftOpen ? "" : " gone"}`} style={{ "--pw": `${width}px` } as CSSProperties} aria-hidden={!layout.leftOpen}>
      <div className="inner" data-chat="">
        <PanelHeader session={session} side="left">
          <span className="lab">{TITLES[layout.left]}</span>
        </PanelHeader>
        <div className="pbody">
          {layout.left === "files" && <Explorer session={session} pins={pins} onPin={(slug) => setPins((current) => togglePin(current, slug))} recent={recent} />}
          {layout.left === "outline" && <Outline session={session} check={purposes} />}
          {layout.left === "find" && <Find session={session} seed={findSeed} onSeeded={onFindSeeded} />}
          {layout.left === "history" && <History session={session} history={history} cuttings={cuttings} onCompare={onCompare} />}
          {layout.left === "checks" && <ChecksTab session={session} onAction={onCheckAction} />}
          {layout.left === "ai" && <AiSlot host={aiHost} />}
        </div>
      </div>
      {layout.leftOpen && <PanelGrip side="left" width={width} onResize={onResize} onResizing={onResizing} />}
    </section>
  );
}
