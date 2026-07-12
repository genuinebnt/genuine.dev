"use client";

import { useEffect, useState } from "react";
import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import UiPillToggle from "../../../../components/ui/UiPillToggle";
import {
  NAVBAR_PRESETS,
  applyNavbarPreset,
  type NavbarPresetId,
} from "../../../../lib/navbarPresets";
import {
  NAVBAR_WIDGETS,
  defaultNavbarSettings,
  readNavbarSettings,
  writeNavbarSettings,
  type NavbarSettings,
  type NavbarWidgetId,
} from "../../../../lib/navbar";

const ORDER: NavbarWidgetId[] = ["clock", "status", "appearance", "theme", "pomodoro", "countdown", "notifications", "search"];

export default function NavbarSettingsPage() {
  const [draft, setDraft] = useState<NavbarSettings>(defaultNavbarSettings);
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    setDraft(readNavbarSettings());
  }, []);

  function toggle(id: NavbarWidgetId) {
    setDraft((d) => ({
      ...d,
      widgets: {
        ...d.widgets,
        [id]: { ...d.widgets[id], enabled: !d.widgets[id].enabled },
      },
    }));
    setSaved(false);
  }

  function toggleRail(id: NavbarWidgetId) {
    setDraft((d) => ({
      ...d,
      widgets: {
        ...d.widgets,
        [id]: { ...d.widgets[id], showCollapsed: !d.widgets[id].showCollapsed },
      },
    }));
    setSaved(false);
  }

  function toggleAdmin(id: NavbarWidgetId) {
    setDraft((d) => ({
      ...d,
      widgets: {
        ...d.widgets,
        [id]: { ...d.widgets[id], showInAdmin: !d.widgets[id].showInAdmin },
      },
    }));
    setSaved(false);
  }

  function move(id: NavbarWidgetId, dir: -1 | 1) {
    setDraft((d) => {
      const sorted = [...ORDER].sort((a, b) => d.widgets[a].order - d.widgets[b].order);
      const idx = sorted.indexOf(id);
      const swap = sorted[idx + dir];
      if (!swap) return d;
      const next = { ...d, widgets: { ...d.widgets } };
      const aOrder = next.widgets[id].order;
      next.widgets[id] = { ...next.widgets[id], order: next.widgets[swap].order };
      next.widgets[swap] = { ...next.widgets[swap], order: aOrder };
      return next;
    });
    setSaved(false);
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

  const sorted = [...ORDER].sort((a, b) => draft.widgets[a].order - draft.widgets[b].order);

  return (
    <AdminSettingsShell active="navbar">
        <div className="ts-page-title">Navbar widgets</div>
        <div className="ts-page-sub">
          Enabled widgets appear in the navbar pill by default; expand for full controls. Search is a ⌕
          circle inside the bar (⌘K shortcut only). Theme preview and light/dark toggles do not persist for
          visitors — save site theme separately. &ldquo;In admin&rdquo; shows the widget on /admin pages too, independent
          of the public site — off by default for theme preview, since Settings → Theme already controls that.
        </div>

        <div className="ts-sec-h">presets</div>
        <div className="navbar-presets">
          {(Object.keys(NAVBAR_PRESETS) as NavbarPresetId[]).map((id) => (
            <button key={id} type="button" className="ts-btn-lg ts-ghost" onClick={() => applyPreset(id)}>
              {NAVBAR_PRESETS[id].label}
            </button>
          ))}
        </div>

        <table className="ts-ov-table navbar-admin-table">
          <thead>
            <tr>
              <th>widget</th>
              <th>shown in</th>
              <th>rail</th>
              <th>in admin</th>
              <th>order</th>
              <th>enabled</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((id) => {
              const meta = NAVBAR_WIDGETS[id];
              const row = draft.widgets[id];
              return (
                <tr key={id}>
                  <td>
                    <div className="ts-ot-page">{meta.label}</div>
                    <div className="ts-ot-url">{meta.description}</div>
                  </td>
                  <td>
                    <span className="ts-theme-pill">{meta.tray ? "tray" : "navbar"}</span>
                  </td>
                  <td>
                    <UiPillToggle
                      on={row.showCollapsed}
                      onToggle={() => toggleRail(id)}
                      disabled={!row.enabled}
                      aria-label={`Rail for ${meta.label}`}
                    />
                  </td>
                  <td>
                    <UiPillToggle
                      on={row.showInAdmin}
                      onToggle={() => toggleAdmin(id)}
                      disabled={!row.enabled}
                      aria-label={`Show ${meta.label} in admin`}
                    />
                  </td>
                  <td>
                    <div className="navbar-order-btns">
                      <button type="button" className="ts-btn" onClick={() => move(id, -1)} aria-label="Move up">
                        ↑
                      </button>
                      <button type="button" className="ts-btn" onClick={() => move(id, 1)} aria-label="Move down">
                        ↓
                      </button>
                    </div>
                  </td>
                  <td>
                    <UiPillToggle
                      on={row.enabled}
                      onToggle={() => toggle(id)}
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
