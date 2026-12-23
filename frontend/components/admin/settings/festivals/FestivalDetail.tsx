"use client";

import { useState, type ReactNode } from "react";
import { outfitName, previewAddress, type Outfit } from "../../../../lib/festivals";
import { useLightMode } from "../../../../lib/useLightMode";
import { Segmented } from "../controls";

const VIEWS = ["home", "article", "footer"] as const;
type View = (typeof VIEWS)[number];
const VIEW_LABEL: Record<View, string> = { home: "Home", article: "Article", footer: "Footer" };

/** What each one does to the page, in the order the list below shows it. */
const DOES: Record<Outfit, { where: string; what: string }[]> = {
  christmas: [
    { where: "Home", what: "Snowy village, a window lit for each post read" },
    { where: "Cards", what: "Snow, which slides off when you point at it" },
    { where: "Progress ring", what: "A wreath with red berries" },
    { where: "Articles", what: "A bookshop in the snow beside the title" },
    { where: "Progress line", what: "A sleigh goes along it to a small fir" },
    { where: "Focus timer", what: "A twig ring that turns into a wreath" },
    { where: "Search", what: "A snowy clearing when nothing is found" },
    { where: "Series", what: "A strand of fir, with holly at each part read" },
    { where: "Finished post", what: "A wreath that gets its berries and a bow" },
    { where: "Footer", what: "Snow and a row of small firs" },
    { where: "Admin", what: "Snow and firs by the title, a tree on the 25th; nothing moves" },
    { where: "Assistant", what: "A small tree whose lights come on while it works" },
  ],
  new_year: [
    { where: "Home", what: "A harbour with fireworks, a lit boat for each post read" },
    { where: "Cards", what: "Confetti, which jumps when you point at it" },
    { where: "Progress ring", what: "A clock; its marks light up as you read" },
    { where: "Articles", what: "New Year’s Eve on the quay beside the title" },
    { where: "Progress line", what: "A sparkler burns along it, and fireworks end it" },
    { where: "Focus timer", what: "A fuse that burns down to fireworks" },
    { where: "Search", what: "The morning after, when nothing is found" },
    { where: "Series", what: "A ribbon, with a rosette at each part read" },
    { where: "Finished post", what: "A paper rosette that gets its ribbons" },
    { where: "Footer", what: "A row of lit houses, and the odd rocket" },
    { where: "Admin", what: "Rockets and a quay by the title, a hat on the 1st; nothing moves" },
    { where: "Assistant", what: "A sparkler that burns while it works" },
  ],
  winter: [
    { where: "Home", what: "A frozen lake with an ice lantern for each post read" },
    { where: "Cards", what: "Clear ice, with cracks and pick marks in the empty corners" },
    { where: "Articles", what: "A fisher and skaters on a frozen lake beside the title" },
    { where: "Progress ring", what: "Ice, with ferns of frost" },
    { where: "Progress line", what: "A skater, with frost growing behind" },
    { where: "Footer", what: "Birches, reeds and a fox" },
  ],
  lunar_new_year: [
    { where: "Home", what: "A canal town; a lantern lights for each post read" },
    { where: "Cards", what: "Gilt corners, plum petals and a flowering twig" },
    { where: "Progress ring", what: "Red lacquer and gilt, with a plum twig" },
    { where: "Articles", what: "A garden gate with the year’s animal in it" },
    { where: "Progress line", what: "The year’s animal walks a red cord to a lantern" },
    { where: "Focus timer", what: "A red cord that is wound round, with blossom" },
    { where: "Search", what: "A garden wall and a round gate when nothing is found" },
    { where: "Series", what: "A red cord; a lantern lights at each part read" },
    { where: "Finished post", what: "A knot and tassel, and blossom that opens" },
    { where: "Footer", what: "A long plum branch with two lanterns" },
    { where: "Admin", what: "Lanterns and kumquats by the title; nothing moves" },
    { where: "Assistant", what: "A small lantern that glows while it works" },
  ],
  valentine: [
    { where: "Home", what: "Two swans; a water lily opens for each post read" },
    { where: "Cards", what: "Petals; a letter looks out when you point" },
    { where: "Progress ring", what: "A wreath of roses" },
    { where: "Progress line", what: "A paper plane flies to a heart" },
    { where: "Footer", what: "A hedge in flower, with two small birds" },
  ],
  spring: [
    { where: "Home", what: "A gate in the water; the cherry flowers as you read" },
    { where: "Cards", what: "Petals, which lift when you point at them" },
    { where: "Progress ring", what: "A branch bent round, partly in flower" },
    { where: "Progress line", what: "A cherry branch that opens its flowers" },
    { where: "Footer", what: "A long branch in flower and falling petals" },
  ],
  holi: [
    { where: "Home", what: "A white river town; colour lands for each post read" },
    { where: "Cards", what: "Powder on the edge, which puffs up when you point" },
    { where: "Progress ring", what: "Coloured powder, as far round as you have read" },
    { where: "Articles", what: "A white pavilion, already well coloured" },
    { where: "Progress line", what: "A parakeet flies along it over the colours" },
    { where: "Focus timer", what: "Colour let fall round the ring as time goes by" },
    { where: "Search", what: "A door and wet handprints when nothing is found" },
    { where: "Series", what: "Clay bowls, heaped once a part is read" },
    { where: "Finished post", what: "A ring of colour that ends in a puff" },
    { where: "Footer", what: "Rooftops, and colour along the edge" },
    { where: "Admin", what: "Palash and plates of colour by the title; nothing moves" },
    { where: "Assistant", what: "A pinch of colour that goes up while it works" },
  ],
  easter: [
    { where: "Home", what: "A rabbit and candy canes; eggs are painted as you read" },
    { where: "Cards", what: "Grass and daisies; a chick looks over the edge" },
    { where: "Progress ring", what: "A nest with eggs" },
    { where: "Progress line", what: "An egg that is painted as it rolls" },
    { where: "Footer", what: "A meadow, with the rabbit at the end" },
  ],
  night_sky: [
    { where: "Home", what: "The Milky Way; a star shines for each post read" },
    { where: "Cards", what: "Stars on the edge, which join up when you point" },
    { where: "Progress ring", what: "An orbit with planets" },
    { where: "Progress line", what: "A figure of stars, joined one by one" },
    { where: "Footer", what: "A stargazer on a hill; the timeline is a figure of stars" },
  ],
  onam: [
    { where: "Home", what: "A flower carpet that gains rings as you read" },
    { where: "Cards", what: "A gold border like the kasavu cloth’s, and petals" },
    { where: "Progress ring", what: "Leaves that turn to flowers as you read" },
    { where: "Articles", what: "Lamps and palms beside the title" },
    { where: "Progress line", what: "A snake boat rows along it to a lamp" },
    { where: "Focus timer", what: "A garland that is strung as time goes by" },
    { where: "Search", what: "A quiet shore with a lamp when nothing is found" },
    { where: "Series", what: "A garland, with a small carpet at each part read" },
    { where: "Finished post", what: "A round garland with marigolds" },
    { where: "Footer", what: "Palms, a canoe and a lit lamp" },
    { where: "Admin", what: "Lamps and baskets of flowers by the title; nothing moves" },
    { where: "Assistant", what: "A clay lamp whose flame rises and falls while it works" },
  ],
  autumn: [
    { where: "Home", what: "A stone bridge; the maples turn red as you read" },
    { where: "Cards", what: "Leaves, which a gust takes when you point" },
    { where: "Progress ring", what: "A wreath of leaves" },
    { where: "Progress line", what: "A maple leaf that turns from green to red" },
    { where: "Footer", what: "Maples over heaps of leaves, and a hedgehog" },
  ],
  halloween: [
    { where: "Home", what: "A great moon and bats, a pumpkin for each post read" },
    { where: "Cards", what: "Webs, and leaves the wind takes when you point" },
    { where: "Progress ring", what: "The moon, which fills as you read" },
    { where: "Progress line", what: "A bat over a vine of small pumpkins" },
    { where: "Footer", what: "Pumpkins, leaves and a spider on a thread" },
  ],
  quest: [
    { where: "Home", what: "A map; each post read inks in one more place" },
    { where: "Cards", what: "Signposts, a chest, books; a trail when you point" },
    { where: "Progress ring", what: "A brass compass" },
    { where: "Footer", what: "A camp in the hills below a castle" },
  ],
  space: [
    { where: "Home", what: "A cockpit; each series read is a planet reached" },
    { where: "Cards", what: "A shuttle, a rover; they wake when you point" },
    { where: "Progress ring", what: "A docking ring; its lamps light as you read" },
    { where: "Footer", what: "An outpost under a planet with rings" },
  ],
  arcade: [
    { where: "Home", what: "A game level; each post read is a gem for the fox" },
    { where: "Cards", what: "Grass, gems and a snail; they hop when you point" },
    { where: "Progress ring", what: "Pixel blocks that fill as you read" },
    { where: "Footer", what: "The end of the level, with the fox at the flag" },
  ],
};

/** One festival, or scenery for the whole year, up close: how it looks on three pages, what it does, and a festival's dates (`children`). */
export function FestivalDetail({ outfit, children }: { outfit: Outfit; children?: ReactNode }) {
  const [view, setView] = useState<View>("home");
  const light = useLightMode();
  const name = outfitName(outfit);
  return (
    <section className="ly-pn set-pn fst-det" aria-label={name}>
      <h5 className="ly-pnh">
        <span>{name}</span>
        <Segmented label="Page shown" value={view} options={VIEWS.map((value) => ({ value, label: VIEW_LABEL[value] }))} onChange={setView} />
      </h5>
      <div className="fst-view">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/festivals/${outfit}-${view}-${light ? "light" : "dark"}.webp`} width={960} height={600} alt={`${VIEW_LABEL[view]}: ${name}`} />
      </div>
      <dl className="fst-does">
        {DOES[outfit].map(({ where, what }) => (
          <div key={where}>
            <dt>{where}</dt>
            <dd>{what}</dd>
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
