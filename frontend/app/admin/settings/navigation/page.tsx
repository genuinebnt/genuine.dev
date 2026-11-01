"use client";

import { useEffect, useState, type CSSProperties } from "react";
import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import UiPillToggle from "../../../../components/ui/UiPillToggle";
import { adminPutNavigation } from "../../../../lib/admin/client";
import { getNavigation } from "../../../../lib/api";
import {
  PUBLIC_AREAS,
  defaultNavigation,
  parseNavigation,
  type HeaderWidgets,
  type NavigationSettings,
} from "../../../../lib/navigation";

const WIDGET_LABELS: Record<keyof HeaderWidgets, string> = {
  search: "Search",
  theme: "Theme",
  reading: "Reading settings",
  clock: "Clock",
  pomodoro: "Pomodoro",
  countdown: "Countdown",
};

type SaveState = "saved" | "dirty" | "saving" | "error";

/** Settings → Navigation: the header's areas (order, visibility, names) and optional widgets. */
export default function NavigationSettingsPage() {
  const [draft, setDraft] = useState<NavigationSettings>(defaultNavigation);
  const [state, setState] = useState<SaveState>("saved");
  const [dragged, setDragged] = useState<number | null>(null);

  useEffect(() => {
    getNavigation().then((value) => setDraft(parseNavigation(value)), () => undefined);
  }, []);

  function update(next: NavigationSettings) {
    setDraft(next);
    setState("dirty");
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= draft.areas.length || from === to) return;
    const areas = [...draft.areas];
    const [row] = areas.splice(from, 1);
    areas.splice(to, 0, row);
    update({ ...draft, areas });
  }

  function patchArea(index: number, patch: Partial<NavigationSettings["areas"][number]>) {
    update({ ...draft, areas: draft.areas.map((row, i) => (i === index ? { ...row, ...patch } : row)) });
  }

  async function save() {
    setState("saving");
    try {
      const response = await adminPutNavigation(draft);
      setState(response.ok ? "saved" : "error");
    } catch {
      setState("error");
    }
  }

  return (
    <AdminSettingsShell active="navigation">
      <div className="ts-page-title">Navigation</div>

      <div className="ts-sec-h">areas</div>
      <div className="ts-opts">
        {draft.areas.map((row, index) => (
          <div
            key={row.area}
            className={`ts-opt nav-area-row${dragged === index ? " is-dragging" : ""}`}
            draggable
            onDragStart={() => setDragged(index)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragged !== null) move(dragged, index);
              setDragged(null);
            }}
            onDragEnd={() => setDragged(null)}
          >
            <span className="nav-area-handle" aria-hidden="true">⋮⋮</span>
            <i className="nav-area-sw" style={{ "--c": PUBLIC_AREAS[row.area].color } as CSSProperties} />
            <input
              className="ts-label-input"
              value={row.label}
              placeholder={PUBLIC_AREAS[row.area].label}
              maxLength={24}
              aria-label={`${PUBLIC_AREAS[row.area].label} label`}
              onChange={(e) => patchArea(index, { label: e.target.value })}
            />
            <span className="nav-area-move">
              <button type="button" className="ts-btn" aria-label="Move up" disabled={index === 0} onClick={() => move(index, index - 1)}>
                ↑
              </button>
              <button
                type="button"
                className="ts-btn"
                aria-label="Move down"
                disabled={index === draft.areas.length - 1}
                onClick={() => move(index, index + 1)}
              >
                ↓
              </button>
            </span>
            <UiPillToggle
              on={row.enabled}
              onToggle={() => patchArea(index, { enabled: !row.enabled })}
              aria-label={`Show ${PUBLIC_AREAS[row.area].label}`}
            />
          </div>
        ))}
      </div>

      <div className="ts-sec-h">header widgets</div>
      <div className="nav-widget-chips" role="group" aria-label="Header widgets">
        {(Object.keys(WIDGET_LABELS) as (keyof HeaderWidgets)[]).map((key) => (
          <button
            key={key}
            type="button"
            className={`nav-widget-chip${draft.widgets[key] ? " on" : ""}`}
            aria-pressed={draft.widgets[key]}
            onClick={() => update({ ...draft, widgets: { ...draft.widgets, [key]: !draft.widgets[key] } })}
          >
            {draft.widgets[key] ? "✓ " : ""}
            {WIDGET_LABELS[key]}
          </button>
        ))}
      </div>

      <div className="ts-save-bar">
        <span className="ts-save-bar-txt">
          {{ saved: "Saved.", dirty: "Unsaved changes", saving: "Saving…", error: "Could not save — check your session." }[state]}
        </span>
        <button
          type="button"
          className="ts-btn-lg ts-ghost"
          onClick={() => update(defaultNavigation())}
        >
          Reset
        </button>
        <button type="button" className="ts-btn-lg" disabled={state === "saved" || state === "saving"} onClick={save}>
          Save
        </button>
      </div>
    </AdminSettingsShell>
  );
}
