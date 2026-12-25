"use client";

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { Typeahead } from "../../ui/Typeahead";
import LoadError from "../LoadError";
import { useDraftSummary } from "./draft";
import InsightBanner from "./InsightBanner";
import SaveBar from "./SaveBar";
import { SettingsPicker } from "./SettingsIndex";
import { useArriveAtSetting } from "./useArriveAtSetting";
import { useRailHeight } from "./useRailHeight";
import { useUnsavedGuard } from "./useUnsavedGuard";
import { loadRailFacts, NO_FACTS } from "../../../lib/admin/settingsFacts";
import { PHONE_QUERY } from "../../../lib/phone";
import { sectionsMatching, SETTINGS_GROUPS, SETTINGS_SECTIONS, type SettingsSection } from "../../../lib/admin/settingsSections";
import { FestivalLayer } from "../../FestivalLayer";
import { PanelsWaiting } from "../../ui/Skeleton";

export type SettingsTile = { label: string; value: ReactNode; small?: ReactNode; hot?: boolean; color?: string };

/**
 * The one Settings page (docs/redesign `Settings`): the head, the rail of sections and
 * the section's own panels. A section page renders its panels as `children` and may add
 * head tiles and a right-hand `aside`. On a phone the rail is one row under the title (`SettingsPicker`).
 */
export default function SettingsFrame({
  section,
  tiles = [],
  aside,
  waiting: pageWaits = false,
  children,
}: {
  section: SettingsSection;
  tiles?: SettingsTile[];
  aside?: ReactNode;
  /** What the page itself has asked for is not there yet; its panels report their own (`useSettingsRead`). */
  waiting?: boolean;
  children: ReactNode;
}) {
  const [facts, setFacts] = useState(NO_FACTS);
  const [query, setQuery] = useState("");
  const { changes, saving, error, unread, waiting: panelsWait, unsaved, saveAll, discardAll, readAgain } = useDraftSummary();
  const waiting = !unread && (pageWaits || panelsWait);
  useUnsavedGuard(unsaved);
  useArriveAtSetting();
  const right = useRailHeight<HTMLElement>();

  // ⌘S / Ctrl+S saves what the bar counts, instead of the browser's "save page".
  useEffect(() => {
    if (!unsaved) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveAll().catch(() => {});
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [unsaved, saveAll]);

  useEffect(() => {
    // A phone has no rail; its picker asks when it is opened.
    if (!window.matchMedia(PHONE_QUERY).matches) void loadRailFacts().then(setFacts);
  }, []);

  const suggestions = useMemo(() => SETTINGS_SECTIONS.map((s) => ({ value: s.title, detail: s.group, keywords: [s.why] })), []);
  const current = SETTINGS_SECTIONS.find((s) => s.id === section) ?? SETTINGS_SECTIONS[0];
  const visible = sectionsMatching(query);
  const groups = SETTINGS_GROUPS.map((group) => ({ group, rows: visible.filter((s) => s.group === group) })).filter((g) => g.rows.length > 0);

  return (
    <div className="ly-page set-page">
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb" style={{ "--c": current.color } as CSSProperties}>
            <Link href="/admin/settings">Settings</Link>
            <i>/</i>
            <span>{current.title}</span>
          </div>
          <h1 className="ly-h1">{current.title}</h1>
        </div>
        <SettingsPicker section={section} />
        {tiles.length > 0 && !unread && (
          <div className="ly-tiles">
            {tiles.map((tile) => (
              <div
                key={tile.label}
                className={`ly-tl${tile.hot && !waiting ? " hot" : ""}`}
                style={tile.color ? ({ "--c": tile.color } as CSSProperties) : undefined}
              >
                <em>{tile.label}</em>
                <strong>{waiting ? "–" : tile.value}</strong>
                {tile.small && <small>{waiting ? "\u00a0" : tile.small}</small>}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className={`ly-lay${aside ? "" : " two"}`}>
        <aside className="ly-lp rail" data-panel="left" aria-label="Settings sections">
          <div className="rail-head">
            <div className="rail-h">Settings</div>
            <Typeahead
              className="rail-in"
              placeholder="Find a setting…"
              aria-label="Find a setting"
              value={query}
              onChange={setQuery}
              items={suggestions}
              recentScope="settings"
            />
          </div>
          <div className="rail-list">
            {groups.map(({ group, rows }) => (
              <div key={group} className="rail-g">
                <div className="rail-gh">
                  <span>{group}</span>
                  <span>{rows.length}</span>
                </div>
                {rows.map((row) => (
                  <Link
                    key={row.id}
                    href={`/admin/settings/${row.id}`}
                    className={`rail-row${row.id === section ? " on" : ""}`}
                    aria-current={row.id === section ? "page" : undefined}
                  >
                    <span className="rail-top">
                      <span className="rail-t">{row.title}</span>
                      <span className="rail-m">{facts.meta[row.id] ?? ""}</span>
                    </span>
                    <span className="rail-why">{row.why}</span>
                    {(facts.values[row.id]?.length ?? 0) > 0 && (
                      <span className="rail-vals">
                        {facts.values[row.id]?.map((value) => (
                          <span key={value} className="rail-val">
                            {value}
                          </span>
                        ))}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            ))}
            <FestivalLayer />
          </div>
        </aside>
        {unread && (
          <div className="ly-cp" data-panel-main>
            <section className="ly-pn set-pn">
              <LoadError title="These settings could not be loaded" reason={unread} onRetry={readAgain} />
            </section>
          </div>
        )}
        {waiting && (
          <div className="ly-cp" data-panel-main>
            <PanelsWaiting of="these settings" />
          </div>
        )}
        {/* Hidden, not taken away: the panels are what reads the settings. */}
        <div className="ly-cp" data-panel-main={(!unread && !waiting) || undefined} hidden={unread !== null || waiting}>
          <InsightBanner section={section} />
          {children}
          {(unsaved || saving) && <SaveBar changes={changes} saving={saving} error={error} onSave={() => void saveAll().catch(() => {})} onDiscard={discardAll} />}
        </div>
        {aside && <aside ref={right} className="ly-rp" data-panel="right" hidden={unread !== null}>{aside}<FestivalLayer /></aside>}
      </div>
    </div>
  );
}
