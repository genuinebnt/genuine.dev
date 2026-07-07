import type { ReactNode } from "react";
import type { NavbarWidgetId } from "../../lib/navbar";
import NavbarAppearance, { NavbarAppearanceCompact } from "./NavbarAppearance";
import NavbarClock, { NavbarClockCompact } from "./NavbarClock";
import NavbarCountdown, { NavbarCountdownCompact } from "./NavbarCountdown";
import NavbarPomodoro, { NavbarPomodoroCompact } from "./NavbarPomodoro";
import NavbarSearch from "./NavbarSearch";
import NavbarNotifications from "./NavbarNotifications";
import NavbarStatus, { NavbarStatusCompact } from "./NavbarStatus";
import NavbarThemePreview from "./NavbarThemePreview";
import { NavbarThemeCompact } from "./NavbarThemeCompact";

export function renderNavbarWidget(id: NavbarWidgetId, pathname: string): ReactNode {
  switch (id) {
    case "clock":
      return <NavbarClock />;
    case "status":
      return <NavbarStatus />;
    case "appearance":
      return <NavbarAppearance />;
    case "theme":
      return <NavbarThemePreview pathname={pathname} />;
    case "pomodoro":
      return <NavbarPomodoro />;
    case "countdown":
      return <NavbarCountdown />;
    default:
      return null;
  }
}

export function renderNavbarWidgetCompact(id: NavbarWidgetId): ReactNode {
  switch (id) {
    case "clock":
      return (
        <div className="nav-tray-rail-cell nav-tray-rail-clock">
          <NavbarClockCompact />
        </div>
      );
    case "status":
      return <NavbarStatusCompact />;
    case "appearance":
      return <NavbarAppearanceCompact />;
    case "theme":
      return <NavbarThemeCompact />;
    case "pomodoro":
      return <NavbarPomodoroCompact />;
    case "countdown":
      return <NavbarCountdownCompact />;
    case "notifications":
      return <NavbarNotifications />;
    case "search":
      return <NavbarSearch />;
    default:
      return null;
  }
}
