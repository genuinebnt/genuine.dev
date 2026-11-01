"use client";

import { useEffect, useState, type CSSProperties, type KeyboardEvent } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { SaveState, Switch } from "../../../../components/admin/settings/controls";
import { adminPutNavigation } from "../../../../lib/admin/client";
import { getNavigation } from "../../../../lib/api";
import {
  PUBLIC_AREAS,
  defaultNavigation,
  parseNavigation,
  type AreaSetting,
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

const GREEN = { "--c": "var(--grn)" } as CSSProperties;

/** Settings → Navigation (docs/redesign `SettingsMore`, the Navigation panel). */
export default function NavigationSettingsPage() {
  const [saved, setSaved] = useState<NavigationSettings>(defaultNavigation);
  const [draft, setDraft] = useState<NavigationSettings>(defaultNavigation);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  useEffect(() => {
    getNavigation().then((value) => {
      const parsed = parseNavigation(value);
      setSaved(parsed);
      setDraft(parsed);
    }, () => undefined);
  }, []);

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  function move(from: number, to: number) {
    if (to < 0 || to >= draft.areas.length || from === to) return;
    const areas = [...draft.areas];
    const [row] = areas.splice(from, 1);
    areas.splice(to, 0, row);
    setDraft({ ...draft, areas });
  }

  function patchArea(index: number, patch: Partial<AreaSetting>) {
    setDraft({ ...draft, areas: draft.areas.map((row, i) => (i === index ? { ...row, ...patch } : row)) });
  }

  // Dragging needs a pointer; the handle also takes arrow keys so the order is reachable without one.
  function onHandleKey(event: KeyboardEvent, index: number) {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      move(index, index + (event.key === "ArrowUp" ? -1 : 1));
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const response = await adminPutNavigation(draft);
      if (!response.ok) throw new Error(String(response.status));
      setSaved(draft);
    } catch {
      setError("not saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsFrame section="navigation">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Navigation</span>
          {dirty || saving || error ? (
            <SaveState dirty={dirty} saving={saving} error={error} onSave={() => void save()} />
          ) : (
            <button type="button" onClick={() => setDraft(defaultNavigation())}>
              reset
            </button>
          )}
        </h5>
        <div>
          <div className="set-lab" style={{ marginBottom: 8 }}>
            Areas · drag to reorder
          </div>
          {draft.areas.map((row, index) => {
            const area = PUBLIC_AREAS[row.area];
            return (
              <div
                key={row.area}
                className={`set-area${dragged === index ? " dragging" : ""}${over === index && dragged !== index ? " over" : ""}`}
                style={{ "--c": area.color } as CSSProperties}
                draggable
                onDragStart={() => setDragged(index)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(index);
                }}
                onDrop={() => {
                  if (dragged !== null) move(dragged, index);
                  setDragged(null);
                  setOver(null);
                }}
                onDragEnd={() => {
                  setDragged(null);
                  setOver(null);
                }}
              >
                <button
                  type="button"
                  className="h"
                  aria-label={`Move ${area.label}, use the arrow keys`}
                  onKeyDown={(e) => onHandleKey(e, index)}
                >
                  ⋮⋮
                </button>
                <i />
                <input
                  value={row.label}
                  placeholder={area.label}
                  maxLength={24}
                  aria-label={`${area.label} label`}
                  onChange={(e) => patchArea(index, { label: e.target.value })}
                />
                <Switch on={row.enabled} label={`Show ${area.label}`} onChange={(enabled) => patchArea(index, { enabled })} />
              </div>
            );
          })}
        </div>
        <div>
          <div className="set-lab" style={{ margin: "6px 0 8px" }}>
            Header widgets
          </div>
          <div className="k-chips" role="group" aria-label="Header widgets">
            {(Object.keys(WIDGET_LABELS) as (keyof HeaderWidgets)[]).map((key) => {
              const on = draft.widgets[key];
              return (
                <button
                  key={key}
                  type="button"
                  className={`k-chip sm${on ? " on" : ""}`}
                  style={on ? GREEN : undefined}
                  aria-pressed={on}
                  onClick={() => setDraft({ ...draft, widgets: { ...draft.widgets, [key]: !on } })}
                >
                  {WIDGET_LABELS[key]}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </SettingsFrame>
  );
}
