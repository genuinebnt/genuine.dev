"use client";

import { Fragment } from "react";
import type { NavbarSettings, NavbarSide } from "../../lib/navbar";
import { widgetsForSide } from "../../lib/navbar";
import { renderNavbarWidget } from "./renderWidget";

/**
 * One side of the navbar's utility controls. Widgets sit directly in the bar —
 * there is no container to expand — so a cluster is just an ordered row.
 */
export default function NavbarCluster({
  settings,
  side,
  pathname,
  admin,
}: {
  settings: NavbarSettings;
  side: NavbarSide;
  pathname: string;
  admin: boolean;
}) {
  const ids = widgetsForSide(settings, side, { admin });
  if (ids.length === 0) return null;

  return (
    <div className={`nav-cluster nav-cluster-${side}`}>
      {ids.map((id, index) => (
        <Fragment key={id}>
          {index > 0 && settings.layout.dividers && <span className="nav-div" aria-hidden />}
          <div
            className={`nav-w nav-w-${id}${settings.widgets[id].hideOnNarrow ? " hide-narrow" : ""}`}
          >
            {renderNavbarWidget(id, pathname)}
          </div>
        </Fragment>
      ))}
    </div>
  );
}
