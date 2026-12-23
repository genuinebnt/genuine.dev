"use client";

import type { CSSProperties } from "react";
import { FESTIVALS, FESTIVAL_NAME, type Festival, type FestivalSettings } from "../../../../lib/festivals";
import { Switch } from "../controls";
import { FestivalPicture } from "./FestivalPicture";
import { FESTIVAL_COLOR, seasonWords, statusWords } from "./words";

/** Every festival with its dates, whether it is on now and its own switch. Picking one opens it beside the list. */
export function FestivalList({
  settings,
  today,
  picked,
  onPick,
  onSwitch,
}: {
  settings: FestivalSettings;
  today: string | null;
  picked: Festival;
  onPick: (festival: Festival) => void;
  onSwitch: (festival: Festival, on: boolean) => void;
}) {
  return (
    <section className="ly-pn fst-list" aria-label="Every festival">
      {FESTIVALS.map((festival) => {
        const season = settings.seasons[festival];
        const status = statusWords(settings, festival, today);
        const isPicked = festival === picked;
        return (
          <div key={festival} className={`fst-item${isPicked ? " on" : ""}${season.on ? "" : " off"}`} style={{ "--c": FESTIVAL_COLOR[festival] } as CSSProperties}>
            <button type="button" className="fst-pick" aria-pressed={isPicked} onClick={() => onPick(festival)}>
              <span className="fst-pic">
                <FestivalPicture festival={festival} />
              </span>
              <span className="fst-nm">
                <b>{FESTIVAL_NAME[festival]}</b>
                <small>{seasonWords(season)}</small>
              </span>
              <span className={`fst-st${status.now ? " now" : ""}`}>{status.text}</span>
            </button>
            <Switch on={season.on} label={FESTIVAL_NAME[festival]} onChange={(on) => onSwitch(festival, on)} />
          </div>
        );
      })}
    </section>
  );
}
