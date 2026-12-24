"use client";

import { useState, type ReactNode } from "react";
import { outfitName, previewAddress, type Outfit } from "../../../../lib/festivals";
import { asItComes, type Place, type Themes } from "../../../../lib/themeChoices";
import { OutfitPicture } from "./OutfitPicture";
import { ThemeOptions } from "./ThemeOptions";
import { ThemeParts } from "./ThemeParts";
import { ThemePreview } from "./ThemePreview";
import { screenOf, screenWith, type ScreenName } from "./screens";

/** One theme up close: its screens in turn, what only it can do, which of its parts are on, and a festival's dates (`children`). */
export function FestivalDetail({ outfit, themes, saved, onChange, children }: { outfit: Outfit; themes: Themes; saved: Themes; onChange: (themes: Themes) => void; children?: ReactNode }) {
  const [screen, setScreen] = useState<ScreenName>("home");
  const name = outfitName(outfit);
  /** What is changed is shown, on another screen if it has to be. */
  const change = (next: Themes, about?: Place) => {
    onChange(next);
    if (about) setScreen(screenWith(about, screen));
  };
  return (
    <section className="ly-pn set-pn fst-det" aria-label={name}>
      <h5 className="ly-pnh">
        <span className="fst-name">
          <OutfitPicture outfit={outfit} />
          {name}
        </span>
        {themes[outfit] && (
          <button type="button" className="set-btn" onClick={() => onChange(asItComes(themes, outfit))}>
            As it comes
          </button>
        )}
      </h5>
      <ThemePreview outfit={outfit} themes={themes} screen={screen} onScreen={setScreen} />
      <ThemeOptions outfit={outfit} name={name} themes={themes} saved={saved} onChange={change} />
      <ThemeParts outfit={outfit} themes={themes} seen={screenOf(screen).shows} onChange={change} />
      {children}
      <div className="fst-go">
        <a className="k-btn" href={previewAddress(outfit)} target="_blank" rel="noreferrer">
          See it on the site
        </a>
        <small className="set-help">Only you, in that tab, as it was last saved.</small>
      </div>
    </section>
  );
}
