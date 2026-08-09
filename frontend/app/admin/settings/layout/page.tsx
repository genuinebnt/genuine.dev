"use client";

import { useEffect, useState } from "react";
import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import {
  PAGE_SURFACES,
  PAGE_WIDTHS,
  SURFACE_ORDER,
  defaultPageLayout,
  readPageLayout,
  writePageLayout,
  type PageLayoutSettings,
  type PageSurfaceId,
  type PageWidth,
} from "../../../../lib/pageLayout";

const WIDTH_ORDER: PageWidth[] = ["full", "wide", "narrow"];

export default function LayoutSettingsPage() {
  const [draft, setDraft] = useState<PageLayoutSettings>(defaultPageLayout);
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    setDraft(readPageLayout());
  }, []);

  function pick(id: PageSurfaceId, width: PageWidth) {
    setDraft((current) => ({ ...current, surfaces: { ...current.surfaces, [id]: width } }));
    setSaved(false);
  }

  function pickNav(width: PageWidth) {
    setDraft((current) => ({ ...current, nav: width }));
    setSaved(false);
  }

  function save() {
    writePageLayout(draft);
    setSaved(true);
  }

  function resetDefaults() {
    const defaults = defaultPageLayout();
    setDraft(defaults);
    writePageLayout(defaults);
    setSaved(true);
  }

  return (
    <AdminSettingsShell active="layout">
      <div className="ts-page-title">Layout</div>
      <div className="ts-page-sub">
        How wide each surface runs. <b>Full bleed</b> removes the cap — right where width
        <i> is</i> the content, like the graph canvas or Discover&rsquo;s three panes. <b>Wide</b> and
        <b> narrow</b> centre on a measure, which is what a page you actually read wants. The
        editor isn&rsquo;t listed: its file tree, document and inspector are one three-column
        instrument, and capping it would break the layout rather than restyle it.
      </div>

      <div className="ts-sec-h">navbar</div>
      <div className="nb-opts">
        <div className="nb-opt">
          <div className="nb-opt-text">
            <div className="nb-opt-label">Navbar width</div>
            <div className="nb-opt-hint">
              Full bleed spans the viewport. The centred measures line the bar&rsquo;s contents
              up with the page beneath it.
            </div>
          </div>
          <div className="ts-mode-switch" role="radiogroup" aria-label="Navbar width">
            {WIDTH_ORDER.map((width) => (
              <button
                key={width}
                type="button"
                role="radio"
                aria-checked={draft.nav === width}
                title={PAGE_WIDTHS[width].description}
                className={`ts-mode-btn${draft.nav === width ? " on" : ""}`}
                onClick={() => pickNav(width)}
              >
                {PAGE_WIDTHS[width].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="ts-sec-h">surfaces</div>
      <table className="ts-ov-table navbar-admin-table">
        <thead>
          <tr>
            <th>surface</th>
            <th>width</th>
          </tr>
        </thead>
        <tbody>
          {SURFACE_ORDER.map((id) => {
            const meta = PAGE_SURFACES[id];
            return (
              <tr key={id}>
                <td>
                  <div className="ts-ot-page">{meta.label}</div>
                  <div className="ts-ot-url">{meta.description}</div>
                </td>
                <td className="set-col">
                  <div className="ts-mode-switch" role="radiogroup" aria-label={`${meta.label} width`}>
                    {WIDTH_ORDER.map((width) => (
                      <button
                        key={width}
                        type="button"
                        role="radio"
                        aria-checked={draft.surfaces[id] === width}
                        title={PAGE_WIDTHS[width].description}
                        className={`ts-mode-btn${draft.surfaces[id] === width ? " on" : ""}`}
                        onClick={() => pick(id, width)}
                      >
                        {PAGE_WIDTHS[width].label}
                      </button>
                    ))}
                  </div>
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
          Save layout
        </button>
      </div>
    </AdminSettingsShell>
  );
}
