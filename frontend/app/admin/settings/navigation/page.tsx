"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useSortable } from "../../../../hooks/useSortable";
import { moveEntry } from "../../../../lib/sortable";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Switch } from "../../../../components/admin/settings/controls";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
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
import { useSiteChanges } from "../../../../hooks/useSiteChanges";
import { useAdopt } from "../../../../hooks/useAdopt";

const WIDGET_LABELS: Record<keyof HeaderWidgets, string> = {
  search: "Search",
  theme: "Theme",
  reading: "Reading settings",
  clock: "Clock",
  pomodoro: "Focus timer",
};

const GREEN = { "--c": "var(--grn)" } as CSSProperties;

/** Settings → Navigation (docs/redesign `SettingsMore`, the Navigation panel). */
export default function NavigationSettingsPage() {
  const [saved, setSaved] = useState<NavigationSettings>(defaultNavigation);
  const [draft, setDraft] = useState<NavigationSettings>(defaultNavigation);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getNavigation().then((value) => {
      const parsed = parseNavigation(value);
      setSaved(parsed);
      setDraft(parsed);
    }, () => undefined);
  }, []);
  const adopt = useAdopt(saved, setSaved, setDraft);
  useSiteChanges(["settings"], () => getNavigation().then((value) => adopt(parseNavigation(value))));

  function move(from: number, to: number) {
    if (to < 0 || to >= draft.areas.length || from === to) return;
    setDraft({ ...draft, areas: moveEntry(draft.areas, from, to) });
  }
  const sortable = useSortable(move);

  function patchArea(index: number, patch: Partial<AreaSetting>) {
    setDraft({ ...draft, areas: draft.areas.map((row, i) => (i === index ? { ...row, ...patch } : row)) });
  }

  // The handle also takes arrow keys, so the order is reachable without a pointer.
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

  useSettingsDraft({
    changes: countChanges(saved, draft),
    saving,
    error,
    onSave: save,
    onDiscard: () => setDraft(saved),
  });

  return (
    <SettingsFrame section="navigation">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Navigation</span>
          <button type="button" onClick={() => setDraft(defaultNavigation())}>
            reset
          </button>
        </h5>
        <SettingField
          id="areas"
          label="Areas"
          help="Drag a row by its handle, or use the arrow keys on it."
          wide
          changed={isChanged(saved, draft, "areas")}
          onReset={() => setDraft((current) => ({ ...current, areas: saved.areas }))}
        >
          <div ref={sortable} className="set-list">
            {draft.areas.map((row, index) => {
              const area = PUBLIC_AREAS[row.area];
              return (
                <div
                  key={row.area}
                  className="set-li"
                  style={{ "--c": area.color } as CSSProperties}
                  data-sortable
                >
                  <button
                    type="button"
                    className="h"
                    data-grip
                    aria-label={`Move ${area.label}, use the arrow keys`}
                    onKeyDown={(e) => onHandleKey(e, index)}
                  >
                    ⋮⋮
                  </button>
                  <i className="dot" />
                  <input {...fieldProps("text")}
                    className="inline"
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
        </SettingField>
        <SettingField
          id="header-widgets"
          label="Header widgets"
          wide
          changed={isChanged(saved, draft, "widgets")}
          onReset={() => setDraft((current) => ({ ...current, widgets: saved.widgets }))}
        >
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
        </SettingField>
      </section>
    </SettingsFrame>
  );
}
