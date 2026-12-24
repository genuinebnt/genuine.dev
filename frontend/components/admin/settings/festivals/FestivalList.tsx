"use client";

import type { CSSProperties } from "react";
import { FESTIVALS, FESTIVAL_NAME, WORLDS, nextSpan, outfitName, type Day, type Festival, type FestivalSettings, type Outfit } from "../../../../lib/festivals";
import { Switch } from "../controls";
import { OutfitPicture } from "./OutfitPicture";
import { OUTFIT_COLOR, spanWords, statusWords } from "./words";

/** Every festival with its dates, whether it is on now and its own switch. Picking one opens it beside the list. */
export function FestivalList({
  settings,
  today,
  picked,
  onPick,
  onSwitch,
}: {
  settings: FestivalSettings;
  today: Day | null;
  picked: Outfit;
  onPick: (outfit: Outfit) => void;
  onSwitch: (festival: Festival, on: boolean) => void;
}) {
  return (
    <section className="ly-pn fst-list" aria-label="Every festival">
      {FESTIVALS.map((festival) => {
        const { on } = settings.seasons[festival];
        const status = today === null ? { text: "", now: false } : statusWords(settings, festival, today);
        const isPicked = festival === picked;
        return (
          <div key={festival} className={`fst-item${isPicked ? " on" : ""}${on ? "" : " off"}`} style={{ "--c": OUTFIT_COLOR[festival] } as CSSProperties}>
            <button type="button" className="fst-pick" aria-pressed={isPicked} onClick={() => onPick(festival)}>
              <span className="fst-pic">
                <OutfitPicture outfit={festival} />
              </span>
              <span className="fst-nm">
                <b>{FESTIVAL_NAME[festival]}</b>
                <small>{today !== null && spanWords(nextSpan(settings.seasons, festival, today))}</small>
              </span>
              <span className={`fst-st${status.now ? " now" : ""}`}>{status.text}</span>
            </button>
            <Switch on={on} label={FESTIVAL_NAME[festival]} onChange={(next) => onSwitch(festival, next)} />
          </div>
        );
      })}
      <h5 className="ly-pnh fst-group">
        <span>Worlds, all year</span>
      </h5>
      {WORLDS.map((world) => (
        <div key={world} className={`fst-item${world === picked ? " on" : ""}`} style={{ "--c": OUTFIT_COLOR[world] } as CSSProperties}>
          <button type="button" className="fst-pick" aria-pressed={world === picked} onClick={() => onPick(world)}>
            <span className="fst-pic">
              <OutfitPicture outfit={world} />
            </span>
            <span className="fst-nm">
              <b>{outfitName(world)}</b>
            </span>
            <span className={`fst-st${world === settings.between ? " now" : ""}`}>{world === settings.between ? "picked" : ""}</span>
          </button>
        </div>
      ))}
    </section>
  );
}
