"use client";

import { useState, type ReactNode } from "react";
import { outfitName, previewAddress, type Outfit } from "../../../../lib/festivals";
import { useLightMode } from "../../../../lib/useLightMode";
import { Segmented } from "../controls";
import { DOES, PLACES, type Place } from "./does";
import { OutfitPicture } from "./OutfitPicture";

const VIEWS = ["home", "article", "footer"] as const;
type View = (typeof VIEWS)[number];
const VIEW_LABEL: Record<View, string> = { home: "Home", article: "Article", footer: "Footer" };

/** One festival, or scenery for the whole year, up close: how it looks on three pages, what it does, and a festival's dates (`children`). */
export function FestivalDetail({ outfit, children }: { outfit: Outfit; children?: ReactNode }) {
  const [view, setView] = useState<View>("home");
  const light = useLightMode();
  const name = outfitName(outfit);
  return (
    <section className="ly-pn set-pn fst-det" aria-label={name}>
      <h5 className="ly-pnh">
        <span className="fst-name">
          <OutfitPicture outfit={outfit} />
          {name}
        </span>
        <Segmented label="Page shown" value={view} options={VIEWS.map((value) => ({ value, label: VIEW_LABEL[value] }))} onChange={setView} />
      </h5>
      <div className="fst-view">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/festivals/${outfit}-${view}-${light ? "light" : "dark"}.webp`} width={960} height={600} alt={`${VIEW_LABEL[view]}: ${name}`} />
      </div>
      <dl className="fst-does">
        {(Object.keys(PLACES) as Place[]).map((place) => (
          <div key={place}>
            <dt>{PLACES[place]}</dt>
            <dd>{DOES[outfit][place]}</dd>
          </div>
        ))}
      </dl>
      {children}
      <div className="fst-go">
        <a className="k-btn" href={previewAddress(outfit)} target="_blank" rel="noreferrer">
          See it on the site
        </a>
        <small className="set-help">Only you, in that tab.</small>
      </div>
    </section>
  );
}
