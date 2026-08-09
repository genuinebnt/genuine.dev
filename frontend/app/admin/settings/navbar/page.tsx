"use client";

import { useEffect, useState } from "react";
import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import NavbarPreview from "../../../../components/admin/NavbarPreview";
import UiPillToggle from "../../../../components/ui/UiPillToggle";
import {
  NAVBAR_PRESETS,
  applyNavbarPreset,
  type NavbarPresetId,
} from "../../../../lib/navbarPresets";
import {
  DEFAULT_ORDER,
  NAVBAR_SECTIONS,
  NAVBAR_WIDGETS,
  SECTION_ORDER,
  defaultNavbarSettings,
  readNavbarSettings,
  writeNavbarSettings,
  type NavbarLayout,
  type NavbarSectionId,
  type NavbarSettings,
  type NavbarWidgetId,
} from "../../../../lib/navbar";

/** A labelled segmented control — the same switch the Theme page uses for mode. */
function OptionRow<T extends string>({
  label,
  hint,
  value,
  options,
  onPick,
}: {
  label: string;
  hint: string;
  value: T;
  options: readonly T[];
  onPick: (next: T) => void;
}) {
  return (
    <div className="nb-opt">
      <div className="nb-opt-text">
        <div className="nb-opt-label">{label}</div>
        <div className="nb-opt-hint">{hint}</div>
      </div>
      <div className="ts-mode-switch" role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={value === option}
            className={`ts-mode-btn${value === option ? " on" : ""}`}
            onClick={() => onPick(option)}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

function SwitchRow({
  label,
  hint,
  on,
  onToggle,
}: {
  label: string;
  hint: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="nb-opt">
      <div className="nb-opt-text">
        <div className="nb-opt-label">{label}</div>
        <div className="nb-opt-hint">{hint}</div>
      </div>
      <UiPillToggle on={on} onToggle={onToggle} aria-label={label} />
    </div>
  );
}

export default function NavbarSettingsPage() {
  const [draft, setDraft] = useState<NavbarSettings>(defaultNavbarSettings);
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    setDraft(readNavbarSettings());
  }, []);

  function edit(mutate: (next: NavbarSettings) => void) {
    setDraft((current) => {
      const next: NavbarSettings = {
        layout: { ...current.layout },
        sections: { ...current.sections },
        widgets: { ...current.widgets },
      };
      mutate(next);
      return next;
    });
    setSaved(false);
  }

  function setLayout<K extends keyof NavbarLayout>(key: K, value: NavbarLayout[K]) {
    edit((next) => {
      next.layout[key] = value;
    });
  }

  /** Swaps two entries' `order` values, which is what reorders either table. */
  function move<Id extends string>(
    group: "sections" | "widgets",
    ids: readonly Id[],
    id: Id,
    direction: -1 | 1,
  ) {
    edit((next) => {
      const rows = next[group] as Record<string, { order: number }>;
      const sorted = [...ids].sort((a, b) => rows[a].order - rows[b].order);
      const target = sorted[sorted.indexOf(id) + direction];
      if (!target) return;
      const from = rows[id].order;
      rows[id] = { ...rows[id], order: rows[target].order };
      rows[target] = { ...rows[target], order: from };
    });
  }

  function save() {
    writeNavbarSettings(draft);
    setSaved(true);
  }

  function resetDefaults() {
    const defaults = defaultNavbarSettings();
    setDraft(defaults);
    writeNavbarSettings(defaults);
    setSaved(true);
  }

  function applyPreset(id: NavbarPresetId) {
    setDraft(applyNavbarPreset(id));
    setSaved(true);
  }

  const sections = [...SECTION_ORDER].sort(
    (a, b) => draft.sections[a].order - draft.sections[b].order,
  );
  const widgets = [...DEFAULT_ORDER].sort(
    (a, b) => draft.widgets[a].order - draft.widgets[b].order,
  );

  return (
    <AdminSettingsShell active="navbar">
      <div className="ts-page-title">Navbar</div>
      <div className="ts-page-sub">
        Everything in the bar is one control family — same height, same corner — so the layout
        options below apply to section links and widgets alike. Widgets sit directly in the bar
        in the order listed; enabling one costs real width, which is what the preview is for.
        Theme and light/dark are previews only and reset next session — set the site&rsquo;s real
        theme in Settings&nbsp;&rarr;&nbsp;Theme.
      </div>

      <div className="ts-sec-h">preview</div>
      <NavbarPreview settings={draft} />

      <div className="ts-sec-h">layout</div>
      <div className="nb-opts">
        <OptionRow
          label="Link style"
          hint="How much chrome a section link carries at rest."
          value={draft.layout.linkStyle}
          options={["ghost", "outline", "boxed"] as const}
          onPick={(v) => setLayout("linkStyle", v)}
        />
        <OptionRow
          label="Density"
          hint="Height of every control in the bar."
          value={draft.layout.density}
          options={["compact", "default", "roomy"] as const}
          onPick={(v) => setLayout("density", v)}
        />
        <OptionRow
          label="Corners"
          hint="Corner radius shared by links, buttons and the search field."
          value={draft.layout.corner}
          options={["square", "soft", "round"] as const}
          onPick={(v) => setLayout("corner", v)}
        />
        <OptionRow
          label="Admin entry"
          hint="How /admin appears once you're logged in."
          value={draft.layout.adminEntry}
          options={["button", "link", "hidden"] as const}
          onPick={(v) => setLayout("adminEntry", v)}
        />
        <SwitchRow
          label="Dividers"
          hint="Hairline rules between widgets."
          on={draft.layout.dividers}
          onToggle={() => setLayout("dividers", !draft.layout.dividers)}
        />
        <SwitchRow
          label="Hide on scroll"
          hint="On narrow screens, slide the bar away while scrolling down."
          on={draft.layout.hideOnScroll}
          onToggle={() => setLayout("hideOnScroll", !draft.layout.hideOnScroll)}
        />
      </div>

      <div className="ts-sec-h">sections</div>
      <table className="ts-ov-table navbar-admin-table">
        <thead>
          <tr>
            <th>section</th>
            <th>label</th>
            <th>order</th>
            <th>shown</th>
          </tr>
        </thead>
        <tbody>
          {sections.map((id: NavbarSectionId) => {
            const row = draft.sections[id];
            return (
              <tr key={id}>
                <td>
                  <div className="ts-ot-page">{NAVBAR_SECTIONS[id].label}</div>
                  <div className="ts-ot-url">{NAVBAR_SECTIONS[id].href}</div>
                </td>
                <td>
                  <input
                    className="nb-label-input"
                    value={row.label}
                    placeholder={NAVBAR_SECTIONS[id].label}
                    onChange={(e) =>
                      edit((next) => {
                        next.sections[id] = { ...next.sections[id], label: e.target.value };
                      })
                    }
                    aria-label={`Label for ${NAVBAR_SECTIONS[id].label}`}
                  />
                </td>
                <td>
                  <div className="navbar-order-btns">
                    <button
                      type="button"
                      className="ts-btn"
                      onClick={() => move("sections", SECTION_ORDER, id, -1)}
                      aria-label="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="ts-btn"
                      onClick={() => move("sections", SECTION_ORDER, id, 1)}
                      aria-label="Move down"
                    >
                      ↓
                    </button>
                  </div>
                </td>
                <td>
                  <UiPillToggle
                    on={row.enabled}
                    onToggle={() =>
                      edit((next) => {
                        next.sections[id] = { ...next.sections[id], enabled: !row.enabled };
                      })
                    }
                    aria-label={`Show ${NAVBAR_SECTIONS[id].label}`}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="ts-sec-h">widgets</div>
      <div className="navbar-presets">
        {(Object.keys(NAVBAR_PRESETS) as NavbarPresetId[]).map((id) => (
          <button
            key={id}
            type="button"
            className="ts-btn-lg ts-ghost"
            title={NAVBAR_PRESETS[id].description}
            onClick={() => applyPreset(id)}
          >
            {NAVBAR_PRESETS[id].label}
          </button>
        ))}
      </div>

      <table className="ts-ov-table navbar-admin-table">
        <thead>
          <tr>
            <th>widget</th>
            <th>side</th>
            <th>in admin</th>
            <th>on narrow</th>
            <th>order</th>
            <th>enabled</th>
          </tr>
        </thead>
        <tbody>
          {widgets.map((id: NavbarWidgetId) => {
            const meta = NAVBAR_WIDGETS[id];
            const row = draft.widgets[id];
            return (
              <tr key={id}>
                <td>
                  <div className="ts-ot-page">{meta.label}</div>
                  <div className="ts-ot-url">{meta.description}</div>
                </td>
                <td>
                  <div className="ts-mode-switch" role="radiogroup" aria-label={`${meta.label} side`}>
                    {(["left", "right"] as const).map((side) => (
                      <button
                        key={side}
                        type="button"
                        role="radio"
                        aria-checked={row.side === side}
                        className={`ts-mode-btn${row.side === side ? " on" : ""}`}
                        disabled={!row.enabled}
                        onClick={() =>
                          edit((next) => {
                            next.widgets[id] = { ...next.widgets[id], side };
                          })
                        }
                      >
                        {side}
                      </button>
                    ))}
                  </div>
                </td>
                <td>
                  <UiPillToggle
                    on={row.showInAdmin}
                    onToggle={() =>
                      edit((next) => {
                        next.widgets[id] = { ...next.widgets[id], showInAdmin: !row.showInAdmin };
                      })
                    }
                    disabled={!row.enabled}
                    aria-label={`Show ${meta.label} in admin`}
                  />
                </td>
                <td>
                  <UiPillToggle
                    on={!row.hideOnNarrow}
                    onToggle={() =>
                      edit((next) => {
                        next.widgets[id] = { ...next.widgets[id], hideOnNarrow: !row.hideOnNarrow };
                      })
                    }
                    disabled={!row.enabled}
                    aria-label={`Keep ${meta.label} on narrow screens`}
                  />
                </td>
                <td>
                  <div className="navbar-order-btns">
                    <button
                      type="button"
                      className="ts-btn"
                      onClick={() => move("widgets", DEFAULT_ORDER, id, -1)}
                      aria-label="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="ts-btn"
                      onClick={() => move("widgets", DEFAULT_ORDER, id, 1)}
                      aria-label="Move down"
                    >
                      ↓
                    </button>
                  </div>
                </td>
                <td>
                  <UiPillToggle
                    on={row.enabled}
                    onToggle={() =>
                      edit((next) => {
                        next.widgets[id] = { ...next.widgets[id], enabled: !row.enabled };
                      })
                    }
                    aria-label={`Enable ${meta.label}`}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="ts-save-bar">
        <span className="ts-save-bar-txt">{saved ? "Settings saved." : "Unsaved changes"}</span>
        <button type="button" className="ts-btn-lg ts-ghost" onClick={resetDefaults}>
          Reset defaults
        </button>
        <button type="button" className="ts-btn-lg ts-primary" onClick={save}>
          Save navbar
        </button>
      </div>
    </AdminSettingsShell>
  );
}
