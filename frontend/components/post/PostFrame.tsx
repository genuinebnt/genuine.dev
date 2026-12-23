import type { ReactNode } from "react";
import { FestivalLayer } from "../FestivalLayer";

/**
 * The post page's three columns: contents on the left, the article, the side panel on the right.
 * Either rail is shown or hidden from the header (`PanelToggles`), and the article takes the room.
 */
export function PostFrame({ left, right, children }: { left: ReactNode; right: ReactNode; children: ReactNode }) {
  return (
    <div className="post-frame">
      <aside className="post-rail l k-stag" data-panel="left" aria-label="Contents">
        {left}
        <FestivalLayer />
      </aside>
      {children}
      <aside className="post-rail r k-stag" data-panel="right" aria-label="Series and related">
        {right}
        <FestivalLayer />
      </aside>
    </div>
  );
}
