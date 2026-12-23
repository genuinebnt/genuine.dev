"use client";

import type { CSSProperties } from "react";
import { FESTIVALS, FESTIVAL_NAME, nextSpan, type Day, type Festival, type FestivalSettings, type Outfit } from "../../../../lib/festivals";
import { Switch } from "../controls";
import { FestivalPicture } from "./FestivalPicture";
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
  onPick: (festival: Festival) => void;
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
                <FestivalPicture festival={festival} />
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
    </section>
  );
}
