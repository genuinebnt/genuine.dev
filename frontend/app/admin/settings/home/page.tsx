"use client";

import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { HomePreview } from "../../../../components/admin/settings/HomePreview";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Segmented, Switch } from "../../../../components/admin/settings/controls";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import { failureReason } from "../../../../lib/admin/client";
import { fetchHomeLayout, saveHomeLayout } from "../../../../lib/siteTheme";
import { DEFAULT_HOME_LAYOUT, HOME_SECTION_LABELS, type CardStyle, type HomeLayout, type HomeSection } from "../../../../lib/homeLayout";

const STYLES: { value: CardStyle; label: string }[] = [
  { value: "cover", label: "Cover" },
  { value: "list", label: "List" },
];

/** Settings → Home (docs/redesign board 29, M289): reorder and hide Home's sections, pick Latest's card style, preview beside. */
export default function HomeSettingsPage() {
  const [saved, setSaved] = useState<HomeLayout>(DEFAULT_HOME_LAYOUT);
  const [draft, setDraft] = useState<HomeLayout>(DEFAULT_HOME_LAYOUT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  const reload = useCallback(() => {
    void fetchHomeLayout().then((value) => {
      setSaved(value);
      setDraft(value);
    });
  }, []);
  useEffect(reload, [reload]);

  /** The hero stays first, so a row may be moved anywhere but above it. */
  function move(from: number, to: number) {
    if (from === 0 || to < 1 || to >= draft.sections.length || from === to) return;
    const sections = [...draft.sections];
    const [row] = sections.splice(from, 1);
    sections.splice(to, 0, row);
    setDraft({ sections });
  }

  function patch(index: number, change: Partial<HomeSection>) {
    setDraft({ sections: draft.sections.map((row, i) => (i === index ? { ...row, ...change } : row)) });
  }

  function onHandleKey(event: KeyboardEvent, index: number) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    move(index, index + (event.key === "ArrowUp" ? -1 : 1));
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveHomeLayout(draft);
      setSaved(draft);
    } catch (failure) {
      setError(failureReason(failure, "not saved"));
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
    <SettingsFrame section="home">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Home</span>
          <button type="button" onClick={() => setDraft(DEFAULT_HOME_LAYOUT)}>
            reset
          </button>
        </h5>
        <div className="set-lay">
          <div className="set-lay-f">
            <SettingField
              id="home-sections"
              label="Sections"
              help="Drag to reorder; the handle also takes the arrow keys. The hero stays first."
              wide
              changed={isChanged(saved, draft, "sections")}
            >
              <div className="set-list">
                {draft.sections.map((row, index) => (
                  <div
                    key={row.key}
                    className={`set-li${dragged === index ? " dragging" : ""}${over === index && dragged !== index ? " over" : ""}${row.on ? "" : " off"}`}
                    draggable={index > 0}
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
                      disabled={index === 0}
                      aria-label={`Move ${HOME_SECTION_LABELS[row.key]}, use the arrow keys`}
                      onKeyDown={(e) => onHandleKey(e, index)}
                    >
                      ⋮⋮
                    </button>
                    <span className="set-name">{HOME_SECTION_LABELS[row.key]}</span>
                    {row.style && (
                      <Segmented
                        label={`${HOME_SECTION_LABELS[row.key]} card style`}
                        value={row.style}
                        options={STYLES}
                        onChange={(style) => patch(index, { style })}
                      />
                    )}
                    {index > 0 && (
                      <Switch on={row.on} label={`Show ${HOME_SECTION_LABELS[row.key]}`} onChange={(on) => patch(index, { on })} />
                    )}
                  </div>
                ))}
              </div>
            </SettingField>
          </div>
          <HomePreview layout={draft} />
        </div>
      </section>
      <ResetSection section="home" name="Home" onDone={reload} />
    </SettingsFrame>
  );
}
