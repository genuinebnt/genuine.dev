import type { CSSProperties } from "react";
import { formatDay, DAY_MS } from "../../lib/dates";
import { ModePicture } from "./ModePicture";
import { PACES, SCENERY_GROUPS, SCENERY_NAME, WORLDS, type Pace, type Scenery, type Turn, type World } from "../../lib/festivals";

const pictureOf = (scenery: Scenery) => `/festivals/scene-${scenery}`;

/** Where a slice of a world's picture shows the thing it is known by, from its left side in percent. */
const SLICE_AT: Record<World, number> = { quest: 72, space: 30, arcade: 60, neon: 55, sky: 70, deep: 68, ninja: 78, slice: 62, tiny: 48, clockwork: 46, library: 47, overgrown: 60, megacity: 58 };

function WorldSlices() {
  return (
    <span className="thc-slices">
      {WORLDS.map((world) => (
        <i key={world} style={{ "--in-light": `url(${pictureOf(world)}-light.webp)`, "--in-dark": `url(${pictureOf(world)}-dark.webp)`, "--at": `${SLICE_AT[world]}%` } as CSSProperties} />
      ))}
    </span>
  );
}

/** Home's own corner in one scenery. Plain is the page itself, with nothing on it, and the worlds that take turns show a slice of each. */
export function SceneryPicture({ scenery }: { scenery: Scenery }) {
  if (scenery === "turns") return <WorldSlices />;
  if (scenery === "plain") return <span className="sw2 thc-pic" style={{ "--tb": "var(--bg)", "--tf": "var(--fg)" } as CSSProperties} />;
  return <ModePicture name={pictureOf(scenery)} className="thc-pic" width={800} height={310} alt="" />;
}

const PACE_WORDS: Record<Pace, { name: string; now: string; next: string; mark: string }> = {
  day: { name: "Every day", now: "today", next: "tomorrow", mark: "today" },
  visit: { name: "Every visit", now: "this visit", next: "on the next visit", mark: "now" },
  hour: { name: "Every hour", now: "this hour", next: "in the next hour", mark: "now" },
};
/** "Changes every day" */
export const paceWords = (pace: Pace) => `Changes ${PACE_WORDS[pace].name.toLowerCase()}`;

const EVERY_WORLD = `all ${WORLDS.length}`;

/** The worlds one after the other: a card with a slice of each, which asks for the pace once it is chosen. */
function TakeTurns({ on, turn: { pace, world, from }, onTake, onPace }: { on: boolean; turn: Turn; onTake: () => void; onPace: (pace: Pace) => void }) {
  const words = PACE_WORDS[pace];
  const now = world ? `${SCENERY_NAME[world.now]} ${words.now}` : from ? `from ${formatDay(from * DAY_MS, { month: "long" })}` : EVERY_WORLD;
  const later = world
    ? `${SCENERY_NAME[world.next]} ${words.next}. It changes between pages, never in the middle of one.`
    : from
      ? `Holidays come first. Then a different world ${words.name.toLowerCase()}.`
      : `${SCENERY_NAME[WORLDS[0]]} on someone’s first visit, then the next one each time they come back.`;
  return (
    <div className={`thc-turns${on ? " on" : ""}`}>
      <button type="button" aria-pressed={on} onClick={onTake}>
        <WorldSlices />
        <b>
          {SCENERY_NAME.turns}
          <small>{on ? now : EVERY_WORLD}</small>
        </b>
        <span className="thc-note">{on ? later : "A different world each day, by itself."}</span>
      </button>
      {on && (
        <div className="thp-seg" role="group" aria-label="How often it changes">
          {PACES.map((each) => (
            <button key={each} type="button" className={each === pace ? "on" : ""} aria-pressed={each === pace} onClick={() => onPace(each)}>
              {PACE_WORDS[each].name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The scenery choices as small pictures, in groups (Appearance → Scenery, and Settings → Festivals). */
export function SceneryCards({
  label,
  offered,
  value,
  turn,
  onChange,
  onPace,
}: {
  label: string;
  offered: readonly Scenery[];
  value: Scenery;
  turn: Turn;
  onChange: (scenery: Scenery) => void;
  onPace: (pace: Pace) => void;
}) {
  const worldNow = value === "turns" ? turn.world?.now : null;
  return (
    <div className="thp-groups" role="group" aria-label={label}>
      {SCENERY_GROUPS.map(({ name, scenery: group }) => (
        <div key={name} className="thp-fld">
          <span className="k-lab">{name}</span>
          {group === WORLDS && <TakeTurns on={value === "turns"} turn={turn} onTake={() => onChange("turns")} onPace={onPace} />}
          <div className="thp-g" role="group" aria-label={name}>
            {group
              .filter((scenery) => offered.includes(scenery))
              .map((scenery) => (
                <button key={scenery} type="button" className={`thc${value === scenery ? " on" : ""}`} aria-pressed={value === scenery} onClick={() => onChange(scenery)}>
                  <SceneryPicture scenery={scenery} />
                  <b>
                    <span>{SCENERY_NAME[scenery]}</span>
                  </b>
                  {scenery === worldNow && <em>{PACE_WORDS[turn.pace].mark}</em>}
                </button>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}
