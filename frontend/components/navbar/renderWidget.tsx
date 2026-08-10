import type { ReactNode } from "react";
import type { NavbarWidgetId } from "../../lib/navbar";
import NavbarAppearance from "./NavbarAppearance";
import NavbarClock from "./NavbarClock";
import NavbarCountdown from "./NavbarCountdown";
import NavbarNotifications from "./NavbarNotifications";
import NavbarPomodoro from "./NavbarPomodoro";
import NavbarSearch from "./NavbarSearch";
import NavbarStatus from "./NavbarStatus";
import NavbarThemePicker from "./NavbarThemePicker";

/** Every widget ships one form — the bar has no collapsed state to render into. */
export function renderNavbarWidget(id: NavbarWidgetId, pathname: string): ReactNode {
  switch (id) {
    case "clock":
      return <NavbarClock />;
    case "status":
      return <NavbarStatus />;
    case "appearance":
      return <NavbarAppearance />;
    case "theme":
      return <NavbarThemePicker pathname={pathname} />;
    case "pomodoro":
      return <NavbarPomodoro />;
    case "countdown":
      return <NavbarCountdown />;
    case "notifications":
      return <NavbarNotifications />;
    case "search":
      return <NavbarSearch />;
    default:
      return null;
  }
}
