import type { Outfit } from "../../../../lib/festivals";
import { IN_SCENE, PLACES, isOn, placesOf, switchPart, type Place, type Themes } from "../../../../lib/themeChoices";
import { Switch } from "../controls";
import { doesAt } from "./does";

/** Every part of a theme with what it does there and its switch. `seen` are the ones on the screen that is shown over them. */
export function ThemeParts({ outfit, themes, seen, onChange }: { outfit: Outfit; themes: Themes; seen: readonly Place[]; onChange: (themes: Themes, about: Place) => void }) {
  const places = placesOf(outfit);
  const count = places.filter((place) => isOn(themes, outfit, place)).length;
  return (
    <div className="fst-parts">
      <h6>
        What is on{" "}
        <span>
          {count} of {places.length}
        </span>
      </h6>
      <ul>
        {places.map((place) => {
          const on = isOn(themes, outfit, place);
          // Without Home's scene there is nothing for these to be in.
          const isIdle = IN_SCENE.includes(place) && !isOn(themes, outfit, "home");
          return (
            <li key={place} className={[seen.includes(place) && "seen", (!on || isIdle) && "off"].filter(Boolean).join(" ")}>
              <b>{PLACES[place]}</b>
              <small>{doesAt(outfit, place)}</small>
              <Switch on={on} disabled={isIdle} label={PLACES[place]} onChange={(next) => onChange(switchPart(themes, outfit, place, next), place)} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
