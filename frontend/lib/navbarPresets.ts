import {
  defaultNavbarSettings,
  writeNavbarSettings,
  type NavbarSettings,
} from "./navbar";

export type NavbarPresetId = "default" | "minimal" | "writer" | "demo";

export const NAVBAR_PRESETS: Record<
  NavbarPresetId,
  { label: string; description: string; apply: () => NavbarSettings }
> = {
  default: {
    label: "Default",
    description: "Clock, appearance, theme preview, timers, search.",
    apply: defaultNavbarSettings,
  },
  minimal: {
    label: "Minimal",
    description: "Search and light/dark only.",
    apply: () => {
      const base = defaultNavbarSettings();
      for (const id of Object.keys(base.widgets) as (keyof typeof base.widgets)[]) {
        base.widgets[id].enabled = id === "search" || id === "appearance";
        base.widgets[id].showCollapsed = id === "search" || id === "appearance";
        base.widgets[id].showInAdmin = id === "search" || id === "appearance";
      }
      return base;
    },
  },
  writer: {
    label: "Writer",
    description: "Pomodoro, countdown, search — focus timers up front.",
    apply: () => {
      const base = defaultNavbarSettings();
      const order = ["pomodoro", "countdown", "search", "appearance", "clock", "theme"];
      order.forEach((id, idx) => {
        const w = base.widgets[id as keyof typeof base.widgets];
        w.order = idx;
        w.enabled = ["pomodoro", "countdown", "search", "appearance"].includes(id);
        w.showCollapsed = ["pomodoro", "countdown", "search"].includes(id);
        w.showInAdmin = ["pomodoro", "countdown", "search"].includes(id);
      });
      return base;
    },
  },
  demo: {
    label: "Demo",
    description: "All widgets visible in rail and tray.",
    apply: () => {
      const base = defaultNavbarSettings();
      for (const id of Object.keys(base.widgets) as (keyof typeof base.widgets)[]) {
        base.widgets[id].enabled = true;
        base.widgets[id].showCollapsed = true;
        base.widgets[id].showInAdmin = true;
      }
      return base;
    },
  },
};

export function applyNavbarPreset(id: NavbarPresetId): NavbarSettings {
  const settings = NAVBAR_PRESETS[id].apply();
  writeNavbarSettings(settings);
  return settings;
}
