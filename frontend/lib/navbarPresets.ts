import {
  DEFAULT_ORDER,
  defaultNavbarSettings,
  writeNavbarSettings,
  type NavbarSettings,
  type NavbarWidgetId,
} from "./navbar";

export type NavbarPresetId = "default" | "minimal" | "writer" | "everything";

/** Enables exactly `ids`, in the given order; everything else is switched off. */
function only(base: NavbarSettings, ids: NavbarWidgetId[]): NavbarSettings {
  DEFAULT_ORDER.forEach((id) => {
    const index = ids.indexOf(id);
    const widget = base.widgets[id];
    widget.enabled = index !== -1;
    widget.showInAdmin = index !== -1;
    if (index !== -1) widget.order = index;
  });
  return base;
}

export const NAVBAR_PRESETS: Record<
  NavbarPresetId,
  { label: string; description: string; apply: () => NavbarSettings }
> = {
  default: {
    label: "Default",
    description: "Clock, appearance, theme, timers, notifications, search.",
    apply: defaultNavbarSettings,
  },
  minimal: {
    label: "Minimal",
    description: "Search and light/dark only.",
    apply: () => only(defaultNavbarSettings(), ["appearance", "search"]),
  },
  writer: {
    label: "Writer",
    description: "Focus timers up front, then search.",
    apply: () => only(defaultNavbarSettings(), ["pomodoro", "countdown", "appearance", "search"]),
  },
  everything: {
    label: "Everything",
    description: "Every widget in the bar, on the public site and in admin.",
    apply: () => only(defaultNavbarSettings(), [...DEFAULT_ORDER]),
  },
};

export function applyNavbarPreset(id: NavbarPresetId): NavbarSettings {
  const settings = NAVBAR_PRESETS[id].apply();
  writeNavbarSettings(settings);
  return settings;
}
