"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import ScrollStrip from "../../ui/ScrollStrip";
import { onTabListKey } from "../../../lib/tabKeys";

export type SettingsTab = { id: string; label: string; panel: ReactNode };

/**
 * A long settings page in tabs (docs/redesign `AssistantScreens`, "AI settings in six tabs"). The open one is in the address (`?tab=`),
 * so it can be linked to and survives a reload; the address of a single setting (`#set-ai-cap`) opens the tab that holds it
 * (`useArriveAtSetting`). Every tab stays mounted: a value typed in one is still there, and still counted by the save bar, from another.
 */
export default function SettingsTabs({ label, tabs }: { label: string; tabs: SettingsTab[] }) {
  const asked = useSearchParams().get("tab");
  const [seen, setSeen] = useState(asked);
  const [chosen, setChosen] = useState(asked);
  // A link to another tab of this page, pressed while it is open.
  if (asked !== seen) {
    setSeen(asked);
    setChosen(asked);
  }
  const current = tabs.find((tab) => tab.id === chosen) ?? tabs[0];

  const strip = useRef<HTMLDivElement>(null);
  const opened = useRef(current.id);
  useLayoutEffect(() => {
    if (opened.current === current.id) return;
    opened.current = current.id;
    // Read from its start: the tab before it may have been scrolled far down.
    const panel = document.getElementById(`set-tab-${current.id}`);
    if (panel && strip.current && panel.getBoundingClientRect().top < strip.current.getBoundingClientRect().bottom) panel.scrollIntoView();
  }, [current.id]);

  const open = (id: string) => {
    setChosen(id);
    window.history.replaceState(null, "", `?tab=${id}`);
  };

  return (
    <>
      <div ref={strip} className="set-tabs">
        <ScrollStrip selected={current.id}>
          <div role="tablist" aria-label={label} onKeyDown={onTabListKey}>
            {tabs.map((tab) => (
              <button
                key={tab.id}
                id={`set-tab-of-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={tab === current}
                aria-controls={`set-tab-${tab.id}`}
                tabIndex={tab === current ? 0 : -1}
                onClick={() => open(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </ScrollStrip>
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} id={`set-tab-${tab.id}`} className="set-tab" role="tabpanel" aria-labelledby={`set-tab-of-${tab.id}`} hidden={tab !== current}>
          {tab.panel}
        </div>
      ))}
    </>
  );
}
