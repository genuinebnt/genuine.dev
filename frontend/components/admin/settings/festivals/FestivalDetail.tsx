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
    { where: "Cards", what: "Snow that slides off when you point at it, and a parcel, a robin or a lantern on top" },
    { where: "Progress ring", what: "A wreath with red berries" },
    { where: "Articles", what: "A bookshop in the snow beside the title" },
    { where: "Progress line", what: "A sleigh goes along it, past firs and houses, to a small fir" },
    { where: "Focus timer", what: "A twig ring that turns into a wreath" },
    { where: "Search", what: "A fox asleep on its edge, a snowy field in the cards" },
    { where: "Series", what: "A toy railway for a line, and a ribbon with holly at each part read" },
    { where: "Finished post", what: "A wreath that gets its berries and a bow" },
    { where: "Footer", what: "A log cabin among firs, red caps on the tall days of the timeline" },
    { where: "Admin", what: "Snow and firs by the title, a tree on the 25th; nothing moves" },
    { where: "Assistant", what: "A small tree whose lights come on while it works" },
  ],
  new_year: [
    { where: "Home", what: "A harbour with fireworks, a lit boat for each post read" },
    { where: "Cards", what: "Confetti that jumps when you point at it, and a calendar, a clock or rockets on top" },
    { where: "Progress ring", what: "A clock; its marks light up as you read" },
    { where: "Articles", what: "New Year’s Eve on the quay beside the title" },
    { where: "Progress line", what: "A sparkler burns along it, and fireworks end it" },
    { where: "Focus timer", what: "A fuse that burns down to fireworks" },
    { where: "Search", what: "Two people on a bench, the harbour in the cards" },
    { where: "Series", what: "The minutes to midnight for a line, a rosette at each part read" },
    { where: "Finished post", what: "A paper rosette that gets its ribbons" },
    { where: "Footer", what: "Lit houses, a couple on a bench, and the odd rocket" },
    { where: "Admin", what: "Rockets and a quay by the title, a hat on the 1st; nothing moves" },
    { where: "Assistant", what: "A sparkler that burns while it works" },
  ],
  winter: [
    { where: "Home", what: "A frozen lake with an ice lantern for each post read" },
    { where: "Cards", what: "Clear ice, and a snowman, a pair of skates or a bird feeder on top" },
    { where: "Articles", what: "A fisher and skaters on a frozen lake beside the title" },
    { where: "Progress ring", what: "Ice, with ferns of frost" },
    { where: "Progress line", what: "A skater, with frost growing behind" },
    { where: "Focus timer", what: "The ring freezes, with crystals at the end" },
    { where: "Search", what: "A fox by the birches, the frozen lake in the cards" },
    { where: "Series", what: "Footprints in the snow, and a crystal at each part read" },
    { where: "Finished post", what: "The medal set in ice" },
    { where: "Footer", what: "Birches, reeds, a fox and a fishing hut" },
    { where: "Admin", what: "Skaters and a hut by the title; nothing moves" },
    { where: "Assistant", what: "A snowflake that grows while it works" },
  ],
  lunar_new_year: [
    { where: "Home", what: "A dragon over a palace by a lake; a lantern for each post read" },
    { where: "Cards", what: "Gilt corners and petals, and a lion's head, a rabbit lantern or dumplings on top" },
    { where: "Progress ring", what: "Red lacquer and gilt, with a plum twig" },
    { where: "Articles", what: "A dragon dance in front of an old town" },
    { where: "Progress line", what: "A small dragon flies along a red cord to a lantern" },
    { where: "Focus timer", what: "A red cord that is wound round, with blossom" },
    { where: "Search", what: "A dragon over its edge, the old town in the cards" },
    { where: "Series", what: "A red cord; a lantern lights at each part read" },
    { where: "Finished post", what: "A knot and tassel, and blossom that opens" },
    { where: "Footer", what: "A plum branch with two lanterns, and tea laid out under a third" },
    { where: "Admin", what: "Dinner in a pavilion, firecrackers by the calendar" },
    { where: "Assistant", what: "A small lantern that glows while it works" },
  ],
  valentine: [
    { where: "Home", what: "Two swans; a water lily opens for each post read" },
    { where: "Cards", what: "Petals, and a rose, two cups or a pair of birds on top; a letter looks out" },
    { where: "Progress ring", what: "A wreath of roses" },
    { where: "Articles", what: "A flower cart and a letter box beside the title" },
    { where: "Progress line", what: "A paper plane flies to a heart" },
    { where: "Focus timer", what: "A rose stem grows round and opens its flowers" },
    { where: "Search", what: "Birds by the letter box, a garden in the cards" },
    { where: "Series", what: "A sewn thread, a wax seal at each part read" },
    { where: "Finished post", what: "A rose that opens round the medal" },
    { where: "Footer", what: "A hedge in flower with two birds, and a letter box" },
    { where: "Admin", what: "A garden by the title, a letter on the 14th; nothing moves" },
    { where: "Assistant", what: "A heart sewn stitch by stitch while it works" },
  ],
  spring: [
    { where: "Home", what: "A gate in the water; the cherry flowers as you read" },
    { where: "Cards", what: "Petals that lift when you point, and tea, a lantern or a paper crane on top" },
    { where: "Progress ring", what: "A branch bent round, partly in flower" },
    { where: "Articles", what: "A garden with a tea bench beside the title" },
    { where: "Progress line", what: "A cherry branch that opens its flowers" },
    { where: "Focus timer", what: "A branch that grows round and comes into flower" },
    { where: "Search", what: "Tea under a parasol, a brook in the cards" },
    { where: "Series", what: "A stream for a line, and a twig in flower at each part read" },
    { where: "Finished post", what: "A cherry flower that opens round the medal" },
    { where: "Footer", what: "A long branch in flower, falling petals and a stone lantern" },
    { where: "Admin", what: "The garden by the title; nothing moves" },
    { where: "Assistant", what: "A cherry flower that opens petal by petal while it works" },
  ],
  easter: [
    { where: "Home", what: "A rabbit and candy canes; eggs are painted as you read" },
    { where: "Cards", what: "Grass with a basket, a lamb or a bird box in it; a chick looks over the edge" },
    { where: "Progress ring", what: "A nest with eggs" },
    { where: "Articles", what: "An egg hunt beside the title" },
    { where: "Progress line", what: "An egg that is painted as it rolls" },
    { where: "Focus timer", what: "Grass and flowers grow round it, with eggs hidden in them" },
    { where: "Search", what: "A rabbit by a full basket, a meadow in the cards" },
    { where: "Series", what: "A stalk, with a painted egg at each part read" },
    { where: "Finished post", what: "A nest that gets its eggs" },
    { where: "Footer", what: "A meadow, with the rabbit at the end" },
    { where: "Admin", what: "The hunt by the title, a basket on the Sunday; nothing moves" },
    { where: "Assistant", what: "An egg that is painted while it works" },
  ],
  night_sky: [
    { where: "Home", what: "The Milky Way; a star shines for each post read" },
    { where: "Cards", what: "Stars that join up when you point, and a telescope, a fox or a tent on top" },
    { where: "Progress ring", what: "An orbit with planets" },
    { where: "Articles", what: "A stargazers’ camp beside the title" },
    { where: "Progress line", what: "A figure of stars, joined one by one" },
    { where: "Focus timer", what: "The moon goes through its phases" },
    { where: "Search", what: "An observatory, a ridge under the stars in the cards" },
    { where: "Series", what: "A figure of stars, one out for each part read" },
    { where: "Finished post", what: "A bright star whose rays come out" },
    { where: "Footer", what: "A stargazer by a tent; the timeline is a figure of stars" },
    { where: "Admin", what: "The camp by the title; nothing moves" },
    { where: "Assistant", what: "Two moons that go round while it works" },
  ],
  autumn: [
    { where: "Home", what: "A stone bridge; the maples turn red as you read" },
    { where: "Cards", what: "Leaves a gust takes when you point, and a squirrel, boots or a mug on top" },
    { where: "Progress ring", what: "A wreath of leaves" },
    { where: "Articles", what: "An orchard at harvest beside the title" },
    { where: "Progress line", what: "A maple leaf that turns from green to red" },
    { where: "Focus timer", what: "A wreath that turns from green to red" },
    { where: "Search", what: "A squirrel on a wall, the orchard in the cards" },
    { where: "Series", what: "A fence for a line, and a red leaf at each part read" },
    { where: "Finished post", what: "A fan of leaves that opens round the medal" },
    { where: "Footer", what: "Maples over heaps of leaves, a hedgehog and a crate of apples" },
    { where: "Admin", what: "The orchard by the title; nothing moves" },
    { where: "Assistant", what: "Leaves that whirl round while it works" },
  ],
  halloween: [
    { where: "Home", what: "A great moon and bats, a pumpkin for each post read" },
    { where: "Cards", what: "Webs, leaves, and a pumpkin, candles or a hat on top; point at the hat" },
    { where: "Progress ring", what: "The moon, which fills as you read" },
    { where: "Articles", what: "A pumpkin patch with an owl beside the title" },
    { where: "Progress line", what: "A bat over a vine of small pumpkins" },
    { where: "Focus timer", what: "A spider spins a web round it" },
    { where: "Search", what: "An owl on the fence, the patch in the cards" },
    { where: "Series", what: "Iron railings for a line, and a candle lit at each part read" },
    { where: "Finished post", what: "The moon behind the medal, with bats" },
    { where: "Footer", what: "Pumpkins, an owl on a fence and a spider on a thread" },
    { where: "Admin", what: "The patch by the title, a pumpkin on the 31st; nothing moves" },
    { where: "Assistant", what: "Bats that circle while it works" },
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
  neon: [
    { where: "Home", what: "A city in the rain; each post read lights a sign" },
    { where: "Cards", what: "A food stall, a drone; they wake when you point" },
    { where: "Progress ring", what: "A neon tube, lit as far as you have read" },
    { where: "Footer", what: "Roofs with small signs, and a noodle stall" },
  ],
  sky: [
    { where: "Home", what: "Towers in the clouds; each post read adds a floor" },
    { where: "Cards", what: "A robot gardener, a pod; they wake when you point" },
    { where: "Progress ring", what: "A ring of panels that light as you read" },
    { where: "Footer", what: "The city's edge, with a gardener and a wind turbine" },
  ],
  deep: [
    { where: "Home", what: "A city of domes; each post read grows a coral" },
    { where: "Cards", what: "Shells, an octopus; they wake when you point" },
    { where: "Progress ring", what: "A porthole whose rim shines as you read" },
    { where: "Footer", what: "Seaweed, an octopus and a wreck" },
  ],
  ninja: [
    { where: "Home", what: "A mountain village; each post read lights a lantern" },
    { where: "Cards", what: "A log, a target, a scroll; they move when you point" },
    { where: "Progress ring", what: "One stroke of a brush, as long as you have read" },
    { where: "Footer", what: "Bamboo, stone lanterns and someone asleep on a roof" },
  ],
  slice: [
    { where: "Home", what: "A station by the sea; each post read brings a bird" },
    { where: "Cards", what: "Cats, a bicycle, noodles; they wake when you point" },
    { where: "Progress ring", what: "A station clock whose hand is where you are" },
    { where: "Footer", what: "A shop's wall, sunflowers and a house with its washing" },
  ],
  tiny: [
    { where: "Home", what: "A town in a computer; each post read lights a window" },
    { where: "Cards", what: "A street sweeper, a fan; they wake when you point" },
    { where: "Progress ring", what: "A coil, its copper wound as far as you have read" },
    { where: "Footer", what: "A shop in a chip, a kiosk and towers" },
  ],
  clockwork: [
    { where: "Home", what: "A great clock with the reader’s own time; each post read adds one to the shop" },
    { where: "Cards", what: "A tin mouse, an alarm clock; they wake when you point" },
    { where: "Progress ring", what: "A dial whose hand is where you are" },
    { where: "Footer", what: "A clockmaker’s workshop and the tram to it" },
  ],
  library: [
    { where: "Home", what: "Shelves up to the window; each post read fills one" },
    { where: "Cards", what: "A lamp, a globe, a trolley; they wake when you point" },
    { where: "Progress ring", what: "Books in a circle, a new one with every part" },
    { where: "Footer", what: "The stacks by night and the box for returns" },
  ],
  overgrown: [
    { where: "Home", what: "A robot waters a street gone green; each post read lets something grow" },
    { where: "Cards", what: "A bird on a parking meter, flowers; they wake when you point" },
    { where: "Progress ring", what: "A wreath whose leaves come out as you read" },
    { where: "Footer", what: "What grows between the houses" },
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
