# Themes: the list of everything each one has

This page is written by `frontend/lib/festival/themes.test.ts` from the themes themselves; the words above the lists are in
`frontend/lib/festival/themes.intro.md`. Do not edit it by hand: run `npx vitest run lib/festival/themes.test.ts -u` in `frontend/`.

A theme is a festival (`FESTIVALS`) or a world that can stay all year (`WORLDS`), both in `frontend/lib/outfits.ts`. The list of what a
theme has is one type, **`Costume` in `frontend/lib/festival/costume.ts`**. Every field is required, so the site does not build while a
theme misses one. What a theme should not have it leaves out in the same place, with a reason: `leftOut("…")`.

**A new idea for one theme is a new field for all of them.** Add it to `Costume`, let the type checker name every theme that needs it,
a place in `PLACES` (`frontend/lib/themeChoices.ts`), which is its switch in the settings, and its words in `DOES`
(`frontend/components/admin/settings/festivals/does.ts`), where every theme says what it does there. The kind of part is matched to its
place in `SWITCH_OF` (`frontend/lib/festival/page.ts`).

**What only one theme can do is an option of its own** in `THEME_OPTIONS` (`frontend/lib/themeOptions.ts`): on or off, or one of a few.
Every theme has some. The settings list them from there, and the drawing asks `ownOf(theme, look)` how they are set.

## Adding a theme

1. Name it in `frontend/lib/outfits.ts`; the type checker then asks for its name, its colour, its icon, its words and its drawings. A
   world is also a `Scenery` in `backend/src/domain/festivals.rs`.
2. Draw it in a folder of its own under `frontend/lib/festival/`. Its Home scene has a dawn and a dusk: the sky is `twilight`, with the
   theme's own air where it needs one, and what gives light is drawn lit or unlit where it stands with `look.isLit(place)`. In the light look lamps burn only at dusk and dawn. A world is made with `worldCostume` and `worldTools`, which ask for each of
   its drawings by name. Its `alive.ts` has what makes it live:
   - `tale`: something in Home's scene that is a little further along every day of a festival, or every week of a world. Every chapter
     has to look different in both looks.
   - `secret`: one small thing that answers a press, and is changed again the next day. It stands where a phone shows it.
   - `sign`: the board of its error pages.
   - `icon`: its own sign, for the browser's tab and the settings.
3. Nothing of this may run all the time: the story, the hidden thing, the lamps and the sky are drawn into the layers that stand still. Beside the Articles title
   it is the other way round: what moves by its nature moves there, slowly, on a phone too.
   **Every page has a moving picture of its own beside its title.** `pages` of the theme (its `pages.ts`) names one for each page with a title,
   and a reader loads only that of the page they are on: each is a module of its own that exports a `MakeOwnPage`. A picture is a `Vista`
   (`vista.ts`): it runs on to the left as far as there is room, what matters is on its last 280 px, the ground is at y 0 and it is 122 high.
   The large card of a series shows only the last 220 of them, and the first 50 of those are thin. A phone and a tablet show the picture as a
   strip over the title, a phone only the lower 96 of it; the stylesheet keeps the room (`--fest-strip`). What moves in it is even after a
   minute (`PICTURE_LOOP`), and most readers see only the first ten seconds, so second 0 shows it at its best.
   **It is simple:** the page is the sky, and before it stand one thing and somebody who is with it, with one small movement and a tiny moment
   every twenty seconds. No words, one warm light, no glow by day, one side quite empty. It says what its page is
   for (an order for Series, a reader for the Wiki, letters for the Glossary), but **an idea stands once in all themes**: where Christmas has
   five windows that light up one after the other, no other theme has five of anything in a row. `small.ts` has what
   all of them need (a blink, a moment, eyes), `paint.ts` brushes, and a theme its ground, its plants and its lamp
   (`christmas/pages/quietSnow.ts`). Only Megacity is full on purpose. **It has a dawn and a dusk** by itself: `ownPage.ts` puts a low sky
   behind it (`lowSun.ts`), and what gives light in it goes by `lamplight`, never by `!light`. A place without a sky says `hasNoSky`. **What
   comes down in a theme comes down in it too**: snow, petals, leaves (`falls` of the theme, `comingDown.ts`). A picture inside a house says
   `nothingFalls: true`, and one with a roof in it gives the path of what stays dry. A world
   made of many places can also have small things for the cards, the header and the margins of each page (`onPage`; Megacity does).
4. Take its pictures with `node scripts/festival-pictures.mjs <theme>`, and draw the one for shared links with
   `node scripts/share-pictures.mjs <theme>`. Draw that one again after changing Home's scene.
5. Look at Home as real readers have it: `node scripts/theme-states.mjs <folder> <theme>` shows it with no, some and very many posts read, at
   noon, dusk, dawn and night, in both looks and on a phone. What grows with every post read has to be a good picture when it is full, and
   nothing new may stand where something will grow. Every change to a theme is looked at this way before it is merged, by somebody who did not
   draw it.
6. Run `npx vitest run lib/festival` (each part really draws, in both looks) and `just check-ui` (every page, on three widths).

## What every theme fills in

- The theme as a whole: `period`, `day`, `avatarMargin`, `scene`, `corner`, `footer`, `air`, `falls`, `icon`, `sign`, `tale`, `secret`.
- The parts of a page (`parts`): `card`, `tile`, `numeral`, `button`, `bar`, `avatar`, `mark`, `rule`, `ring`, `medal`, `parts`, `heading`, `calendar`, `day`, `tools`, `lost`, `empty`, `shelf`, `search`, `lead`, `key`, `panel`, `welcome`, `thinking`, `date`, `strip`, `place`.

## Festivals

### Christmas

- **Home:** Snowy village, a window lit for each post read
- **Over the days:** One more ball on the big tree every day, and parcels at the end
- **Hidden on Home:** A snowman somebody has only begun
- **Dawn and dusk:** The windows come on one by one, and the tree last. On other pages the sky and the lamps change too
- **Cards and buttons:** Snow that slides off when you point at it, and a parcel, a robin or a lantern on top
- **Blocks in articles:** Snow on code, charts and callouts, with a lantern, a small fir or a nutcracker
- **Calmer:** Series list: only the first part. Articles: some blocks. Off: all
- **Progress ring:** A wreath with red berries
- **Articles:** A bookshop in the snow beside the title
- **Other pages:** Each a small picture that moves, in falling snow: a house with five windows, an Advent wreath, an owl on three books, a string of lights, a puppy in a parcel, a wooden pyramid, a gingerbread house, a snow globe, gingerbread letters, a fire with a free place, a small fir, a letter box with a robin, a stable
- **Progress line:** A sleigh goes along it, past firs and houses, to a small fir
- **Search:** A fox asleep on its edge, a snowy field in the cards
- **Section lines:** A toy railway that runs beside their names
- **Line beside a series:** A garland of fir or a red ribbon, with holly at each part read
- **Finished post:** A wreath that gets its berries and a bow
- **Error pages:** A clearing in the snow, and a wooden board under a cap of it
- **Footer:** A log cabin among firs, red caps on the tall days of the timeline
- **In the margins:** Snow comes down
- **Logo and tab:** A red cap on your picture and on the logo, which is red, green and gold; a glass ball on the tab
- **Menu colours:** Articles in berry red, Series in fir green, Wiki in gold, Explore in night blue
- **Admin:** Snow and firs by the title, a tree on the 25th; nothing moves
- **Assistant:** A small tree whose lights come on while it works
- **Its own options:** Between sections (**Toy railway**, Fir garland); Beside a series (**Fir garland**, Red ribbon); Santa (Never, **Evenings**, All day); Coloured lights (off); Snowfall (Light, **Normal**, Heavy).

### New Year

- **Home:** A harbour with fireworks, a lit boat for each post read
- **Over the days:** The new year goes up on a hotel’s roof, one figure a day, and gets its colours when it begins
- **Hidden on Home:** A bottle with a letter in it
- **Dawn and dusk:** The clock lights up first, then the houses, the quay and the boats. On other pages the sky and the lamps change too
- **Cards and buttons:** Confetti that jumps when you point at it, and a calendar, a clock or rockets on top
- **Blocks in articles:** Confetti and streamers, with a party hat, sparklers or a cooler on top
- **Progress ring:** A clock; its marks light up as you read
- **Articles:** New Year’s Eve on the quay beside the title
- **Other pages:** Each a small picture that moves, in a little confetti: five rockets in bottles, a long sparkler, a calendar with one day left, a paper chain, a hedgehog under a hat, four balloons, one balloon, a fortune cookie, letters of foil, warm punch, a clock with fresh paint, a gull with the post, a harbour light
- **Progress line:** A sparkler burns along it, and fireworks end it
- **Search:** Two people on a bench; in the cards the harbour, an accordion player and a gull in a paper hat
- **Section lines:** The minutes to midnight, up to a clock
- **Line beside a series:** A paper ribbon, with a rosette at each part read
- **Finished post:** A paper rosette that gets its ribbons
- **Error pages:** The quay on the morning after, and a board with bulbs round it
- **Footer:** Lit houses, a telescope with a child at it, and the odd rocket
- **In the margins:** Confetti comes down
- **Logo and tab:** A party hat on your picture, fireworks on the tab and on the logo, which is blue, gold and rose
- **Menu colours:** Articles in midnight blue, Series in gold, Wiki in rose, Explore in teal
- **Admin:** Rockets and a quay by the title, a hat on the 1st; nothing moves
- **Assistant:** A sparkler that burns while it works
- **Its own options:** Between sections (**Minutes to midnight**, Paper flags); Harbour clock (**Five to midnight**, The real time); Fireworks (Few, **Normal**, Many).

### Winter

- **Home:** A frozen lake; posts read light a way onto the ice, then the rink
- **Over the days:** Somebody builds an igloo, one row of blocks at a time
- **Hidden on Home:** Something small asleep in the snow
- **Dawn and dusk:** The ice lanterns come on one by one along the way, and the igloo lights up. On other pages the sky and the lamps change too
- **Cards and buttons:** Clear ice, and a snowman, a pair of skates or a bird feeder on top
- **Blocks in articles:** Ice along the top, with a lantern, a hare or a sledge on it
- **Calmer:** Series list: only the first part. Articles: some blocks. Off: all
- **Progress ring:** Ice, with ferns of frost
- **Articles:** A fisher and skaters on a frozen lake beside the title
- **Other pages:** Each a small picture that moves, in falling snow: ducklings on the ice, a snowball taller than an otter, a moose with books in its antlers, a spider in a frosty web, an ermine in three holes, a bird house with four doors, a blue tit at its lunch, one snowflake, a wolf pup and the moon, monkeys in a hot spring, a scarf that never ends, a husky with a sledge, a bear asleep in its den
- **Progress line:** A skater, with frost growing behind
- **Search:** A fox by the birches, the frozen lake in the cards
- **Section lines:** Footprints of whoever went through the snow
- **Line beside a series:** Frost, with a crystal at each part read
- **Finished post:** The medal set in ice
- **Error pages:** An ice fisher’s hut with nobody in, and a snowed-in board
- **Footer:** Birches, reeds, a fox and a fishing hut
- **In the margins:** A few large flakes come down
- **Logo and tab:** Earmuffs on your picture, a snowflake on the tab and on the logo, which is ice blue, sea blue and lilac
- **Menu colours:** Articles in ice blue, Series in sea blue, Wiki in lilac, Explore in fir green
- **Admin:** Skaters and a hut by the title; nothing moves
- **Assistant:** A snowflake that grows while it works
- **Its own options:** Between sections (**Footprints**, Frost); Cards (**Clear ice**, Frost in a corner); Northern lights (on); Snowfall (Light, **Normal**, Heavy).

### Chinese New Year

- **Home:** A dragon over a palace by a lake; a lantern for each post read
- **Over the days:** One more lantern a day between the roofs, until the Lantern Festival
- **Hidden on Home:** Something golden in the lake
- **Dawn and dusk:** The lanterns come on one by one, with the palace, the pagoda and the lotus lights on the water. On other pages the sky and the lamps change too
- **Cards and buttons:** Gilt corners and petals, and a lion’s head, a rabbit lantern or dumplings on top
- **Blocks in articles:** Gilt corners and petals, with a drum, red envelopes or a lion’s head
- **Progress ring:** Red lacquer and gilt, with a plum twig
- **Articles:** A dragon dance in front of an old town
- **Other pages:** Each a small picture that moves, with a quiet place behind it and plum petals in the air: firecrackers and a child behind its mother’s coat, dumplings and a crooked one, the goat, the monkey and the rooster on a raft, a bowl that gets fuller and fuller, the lion dance, a box of sweets without the good ones, the fish that is not eaten up, a shadow theatre, a cat and the wet ink, an envelope that goes to and fro, a couplet a little higher on the left, the train home, the shoes at the door
- **Progress line:** A small dragon flies along a red cord to a lantern
- **Search:** A dragon over its edge, the old town in the cards
- **Section lines:** A red cord with knots
- **Line beside a series:** A red cord; a lantern lights at each part read
- **Finished post:** A knot and tassel, and blossom that opens
- **Error pages:** A round garden gate open on the lake, and a notice under a tiled roof
- **Footer:** A plum branch with two lanterns, and tea laid out under a third
- **In the margins:** Plum petals come down
- **Logo and tab:** A mandarin on your picture, a lantern on the tab and on the logo, which is red, gold and jade
- **Menu colours:** Articles in lantern red, Series in gold, Wiki in jade, Explore in plum
- **Admin:** Dinner in a pavilion, firecrackers by the calendar
- **Assistant:** A small lantern that glows while it works
- **Its own options:** Animal of the year (on); Dragon (on); Plum petals (Few, **Normal**, Many).

### Valentine’s

- **Home:** Two swans; a water lily opens for each post read
- **Over the days:** The swans have a nest, and then cygnets
- **Hidden on Home:** One bud on the bough that is still closed
- **Dawn and dusk:** The little temple lights up first, then a candle in each open water lily. On other pages the sky and the lamps change too
- **Cards and buttons:** Petals, and a rose, two cups or a pair of birds on top; a letter looks out
- **Blocks in articles:** Rose petals, with a box of chocolates, two birds or a jar of hearts
- **Progress ring:** A wreath of roses
- **Articles:** A flower cart and a letter box beside the title
- **Other pages:** Each a small picture that moves, with a quiet place behind it and petals in the air: the same roses twice at the bus stop, a penguin with the finest pebble, old letters, a bridge full of locks, a card from nobody knows whom, a dachshund that buys the last rose, one umbrella for two, otters paw in paw, a woodpecker with a heart in the moss, a paper heart with too much glue, three pictures of the same two, tulips at the door, a tired dance
- **Progress line:** A paper plane flies to a heart
- **Search:** Birds by the letter box, a garden in the cards
- **Section lines:** A sewn thread
- **Line beside a series:** A sewn thread, a wax seal at each part read
- **Finished post:** A rose that opens round the medal
- **Error pages:** A letter that was never delivered, and a sealed envelope that says why
- **Footer:** A hedge in flower with two birds, and a letter box
- **In the margins:** Rose petals come down
- **Logo and tab:** Lace round your picture, a letter on the tab and on the logo, which is red, rose and violet
- **Menu colours:** Articles in red, Series in rose, Wiki in violet, Explore in rose gold
- **Admin:** A garden by the title, a letter on the 14th; nothing moves
- **Assistant:** A heart sewn stitch by stitch while it works
- **Its own options:** Letter on the cards (on); Swans (on); Rose petals (Few, **Normal**, Many).

### Spring

- **Home:** A gate in the water; the cherry flowers as you read
- **Over the days:** Two birds nest on the bough: eggs, then chicks, then young birds
- **Hidden on Home:** A lotus that is still closed
- **Dawn and dusk:** The lanterns on the bough come on, and the pagoda lights up floor by floor. On other pages the sky and the lamps change too
- **Cards and buttons:** Petals that lift when you point, and tea, a lantern or a paper crane on top
- **Blocks in articles:** Petals, with a bonsai, a paper crane or a teapot
- **Progress ring:** A branch bent round, partly in flower
- **Articles:** A garden with a tea bench beside the title
- **Other pages:** Each a small picture that moves, with a quiet place behind it and cherry petals in the air: three paper carp in the wind, a seedling with its shell for a hat, seeds and the small print, a bee with full trousers, four beaks in a watering can, the first ice cream, a petal in the tea, one breath and a dandelion, wet paint, a pot over the hedge, a house with all its windows open, a blue cloth kept for ten, somebody asleep under the petals
- **Progress line:** A cherry branch that opens its flowers
- **Search:** Tea under a parasol, a brook in the cards
- **Section lines:** A stream with a paper boat
- **Line beside a series:** A twig that flowers at each part read
- **Finished post:** A cherry flower that opens round the medal
- **Error pages:** A boat adrift in the garden, and a votive board in a small red gate
- **Footer:** A long branch in flower, falling petals and a stone lantern
- **In the margins:** Cherry petals come down
- **Logo and tab:** A flower on your picture, and another on the tab and on the logo, which is pink, leaf green and lilac
- **Menu colours:** Articles in blossom pink, Series in leaf green, Wiki in lilac, Explore in sky blue
- **Admin:** The garden by the title; nothing moves
- **Assistant:** A cherry flower that opens petal by petal while it works
- **Its own options:** Between sections (**Stream**, Blossom branch); Lanterns on the bough (on); Cherry petals (Few, **Normal**, Many).

### Easter

- **Home:** A rabbit and candy canes; eggs are painted as you read
- **Over the days:** One plain egg in the grass, and a chick that comes out of it
- **Hidden on Home:** A carrot waiting for somebody
- **Dawn and dusk:** The windmill lights up, and fireflies take over from the butterflies. On other pages the sky and the lamps change too
- **Cards and buttons:** Grass with a basket, a lamb or a bird box in it; a chick looks over the edge
- **Blocks in articles:** Grass along the corner, with a bird house, a chick or a watering can
- **Progress ring:** A nest with eggs
- **Articles:** An egg hunt beside the title
- **Other pages:** Each a small picture that moves, with a quiet place behind it: a woolly hat that walks, an egg that is painted and so is the painter, a lamb cake that lost its head, two eggs knocked together, an egg on a hat, a basket and a nose, a chocolate rabbit without its ears, a chick with a shell for a hat, an egg with three signs, half a bun each, a fountain with a crown of eggs, the bells on their way home, a light carried home
- **Progress line:** An egg that is painted as it rolls
- **Search:** A rabbit by a full basket, a meadow in the cards
- **Section lines:** A strip of grass with eggs in it
- **Line beside a series:** A stalk, with a painted egg at each part read
- **Finished post:** A nest that gets its eggs
- **Error pages:** A rabbit’s burrow, and a painted egg on a post
- **Footer:** A meadow, with the rabbit at the end
- **In the margins:** Butterflies by day, fireflies by night
- **Logo and tab:** Rabbit ears on your picture, an egg on the tab and on the logo, which is sky blue, yolk and pink
- **Menu colours:** Articles in sky blue, Series in yolk yellow, Wiki in pink, Explore in grass green
- **Admin:** The hunt by the title, a basket on the Sunday; nothing moves
- **Assistant:** An egg that is painted while it works
- **Its own options:** Candy canes (on); Rabbit ears (on); Eggs (**Pastel**, Bright, Gold).

### Night sky

- **Home:** The Milky Way; a star shines for each post read
- **Over the days:** The one at the telescope gets company: a tent, a friend, tea
- **Hidden on Home:** One star that waits for a wish
- **Dawn and dusk:** The dome lights up first, then its windows and the tent. On other pages the sky and the lamps change too
- **Cards and buttons:** Stars that join up when you point, and a telescope, a fox or a tent on top
- **Blocks in articles:** A little grass, with a tent, a campfire or a star chart
- **Progress ring:** An orbit with planets
- **Articles:** A stargazers’ camp beside the title
- **Other pages:** Each a small picture that moves, with a quiet place behind it: a falling star for every finger and every toe, a village that goes to bed, somebody who turns round with the star chart, a dog made of stars, a telescope with its cap on, stars over the bed, the moon between two fingers, a star that only one of two saw, seven stars and a soup ladle, a firefly and a lamp, the moon of tonight, the moon that two waited for, a sheep that is a cloud
- **Progress line:** A figure of stars, joined one by one
- **Search:** An observatory, a ridge under the stars in the cards
- **Section lines:** The phases of the moon
- **Line beside a series:** A figure of stars, one out for each part read
- **Finished post:** A bright star whose rays come out
- **Error pages:** A camp off the edge of the chart, and a star chart on a stand
- **Footer:** A stargazer by a tent; the timeline is a figure of stars
- **In the margins:** A few stars twinkle at night
- **Logo and tab:** A ring round your picture, a moon on the tab and on the logo, which is midnight blue, gold and violet
- **Menu colours:** Articles in midnight blue, Series in moon gold, Wiki in violet, Explore in northern light green
- **Admin:** The camp by the title; nothing moves
- **Assistant:** Two moons that go round while it works
- **Its own options:** Shooting stars (Never, **Now and then**, Often); Constellations (on); People at the telescope (on).

### Autumn

- **Home:** A stone bridge; the maples turn red as you read
- **Over the days:** A heap of leaves that grows, until a hedgehog sleeps in it
- **Hidden on Home:** One acorn on the bank
- **Dawn and dusk:** The two lamps on the bridge come on, and the stream turns pink. On other pages the sky and the lamps change too
- **Cards and buttons:** Leaves a gust takes when you point, and a squirrel, boots or a mug on top
- **Blocks in articles:** Leaves, with boots, a lantern or a hedgehog
- **Progress ring:** A wreath of leaves
- **Articles:** An orchard at harvest beside the title
- **Other pages:** Each a small picture that moves, with a quiet place behind it and leaves in the air: summer in four jars, a horse made of chestnuts, a mushroom that is on both pages, a kite in a tree, a jump into the leaves, a hat on the weathercock, a boot that stays in the mud, a stag in the mist, leaves pressed flat, chestnuts that are too hot, one more leaf, the second sock, a cat on the radiator
- **Progress line:** A maple leaf that turns from green to red
- **Search:** A squirrel on a wall, the orchard in the cards
- **Section lines:** An orchard fence
- **Line beside a series:** A twig, with a red leaf at each part read
- **Finished post:** A fan of leaves that opens round the medal
- **Error pages:** A path that parts in the orchard, and a slice of a trunk for a board
- **Footer:** Maples over heaps of leaves, a hedgehog and a crate of apples
- **In the margins:** Maple leaves come down
- **Logo and tab:** Leaves behind your picture, one on the tab and on the logo, which is orange, gold and dark red
- **Menu colours:** Articles in burnt orange, Series in gold, Wiki in dark red, Explore in moss
- **Admin:** The orchard by the title; nothing moves
- **Assistant:** Leaves that whirl round while it works
- **Its own options:** Between sections (**Fence**, Twig with leaves); Gust of wind (on); Falling leaves (Few, **Normal**, Many).

### Halloween

- **Home:** A great moon and bats, a pumpkin for each post read
- **Over the days:** One more small ghost on the washing line every evening; on the 31st they wake up
- **Hidden on Home:** Something on the cottage’s roof that watches
- **Dawn and dusk:** The big pumpkin, the cottage and the small pumpkins light up one by one. On other pages the sky and the lamps change too
- **Cards and buttons:** Webs, leaves, and a pumpkin, candles or a hat on top; point at the hat
- **Blocks in articles:** Webs and leaves, with a hat, a cauldron or bottles of potion
- **Progress ring:** The moon, which fills as you read
- **Articles:** A pumpkin patch with an owl beside the title
- **Other pages:** Each a small picture that moves, with a quiet place behind it and leaves in the air: a row of sweets and one hand too many, a mummy and an empty roll, a frog in the cookery book, a skeleton one arm short, two in one coat, a bat in the shop window, a dog as a bee, an arm in a pumpkin, a small ghost on the stairs, trick or treat, a house that makes a face, a dragon that cannot wait, a pumpkin with a smile
- **Progress line:** A bat over a vine of small pumpkins
- **Search:** An owl on the fence, the patch in the cards
- **Section lines:** Iron railings
- **Line beside a series:** A candle lit at each part read
- **Finished post:** The moon behind the medal, with bats
- **Error pages:** A house with nobody home, and a crooked old board
- **Footer:** Pumpkins, an owl on a fence and a spider on a thread
- **In the margins:** A few dead leaves come down
- **Logo and tab:** Bat’s wings on your picture, a pumpkin on the tab and on the logo, which is orange, purple and moss
- **Menu colours:** Articles in pumpkin orange, Series in purple, Wiki in moss, Explore in blood red
- **Admin:** The patch by the title, a pumpkin on the 31st; nothing moves
- **Assistant:** Bats that circle while it works
- **Its own options:** Between sections (**Iron railings**, Pumpkin vine); Spider webs (on); Bats (None, **Some**, Many); Pumpkin faces (**Friendly**, Scary).

## Worlds

### Fantasy quest

- **Home:** A map; each post read inks in one more place
- **Over the days:** Off the coast an island is put on the map, a bit more every week
- **Hidden on Home:** A cross where nobody has dug yet
- **Dawn and dusk:** The towns, the camp and the castle on the map light up. On other pages the sky and the lamps change too
- **Cards and buttons:** Signposts, a chest, books; a trail when you point
- **Blocks in articles:** A signpost, a chest or a pile of books
- **Progress ring:** A brass compass
- **Articles:** Two travellers at rest beside the title, a castle far behind them
- **Other pages:** Each a small picture that moves, with a quiet place behind it: a boating lake in a footprint, a cow on the beanstalk, a goat that eats the map, a knot of three necks, a rod that wants bread, a horse beside a hobby horse, a unicorn with an apple, a dragon and its candle, a wizard and a hen, an ogre with a tiny guest, two frogs, post by catapult, armour that stands guard alone
- **Progress line:** Somebody with a pack walks along it, and the country is drawn behind them
- **Search:** A camp on its edge, a stretch of the road in the cards
- **Section lines:** A stretch of the trail, past a tree and a hill, to its cross
- **Line beside a series:** The trail, walked as far as you have read
- **Finished post:** A seal of red wax on two ribbons
- **Error pages:** A signpost that names every way but yours, and a page of the map on a post
- **Footer:** A camp in the hills below a castle
- **In the margins:** Seeds by day, fireflies by night
- **Logo and tab:** A traveller’s hat on your picture, a shield on the tab and on the logo, which is blue, gold and forest green
- **Menu colours:** Articles in shield blue, Series in gold, Wiki in forest green, Explore in dragon red
- **Admin:** A scholar’s tower by the Library, a signpost by the Calendar; nothing moves
- **Assistant:** An open book whose pages turn while it works
- **Its own options:** Sea serpent (on); Trail on the cards (on); Compass rays (on).

### Space opera

- **Home:** A cockpit; each series read is a planet reached
- **Over the days:** Beyond the window a station is built, one part a week
- **Hidden on Home:** Something planted in a ration tin
- **Dawn and dusk:** The sun sinks behind the planet and the instruments come on. On other pages the sky and the lamps change too
- **Cards and buttons:** A shuttle, a rover; they wake when you point
- **Blocks in articles:** A shuttle, a rover or a small dome
- **Progress ring:** A docking ring; its lamps light as you read
- **Articles:** A small base on a quiet moon beside the title; its rover is out
- **Other pages:** Each a small picture that moves, with a quiet place behind it: the last suitcase on the belt, a plait that stands up, a broken-down rocket, everything on a string, where all the lost socks are, washing with eight legs, a cat that looks for down, a hamster that turns the station, a house drawn round the home planet, two who both turn round, a finger in the leak, a small moon that follows, arms that float up in sleep
- **Progress line:** A ship flies along it, and stars come out behind it
- **Search:** The base on its edge, the moon’s ground in the cards
- **Section lines:** A course, flown behind the ship and dashed ahead of it
- **Line beside a series:** A course, flown as far as you have read
- **Finished post:** A crew’s patch, sewn round the medal
- **Error pages:** A moon with nobody on it, and a beacon that says what is wrong
- **Footer:** An outpost under a planet with rings
- **In the margins:** Specks that hang there and hardly move
- **Logo and tab:** A helmet round your picture, a planet on the tab and on the logo, which is violet, gold and red
- **Menu colours:** Articles in violet, Series in gold, Wiki in red, Explore in ice blue
- **Admin:** A shuttle by the Library, a dish by the Calendar; nothing moves
- **Assistant:** Two small worlds that go round while it works
- **Its own options:** Passing ships (on); Instruments (**Amber**, Green, Blue); Stars (Few, **Normal**, Many).

### Retro arcade

- **Home:** A game level; each post read is a gem for the fox
- **Over the days:** On an island in the air a house is put together, block by block
- **Hidden on Home:** A block that cannot be seen
- **Dawn and dusk:** A sun made of cells sets in the valley and the houses light up. On other pages the sky and the lamps change too
- **Cards and buttons:** Grass, gems and a snail; they hop when you point
- **Blocks in articles:** A strip of grass with a snail, a bush and gems
- **Progress ring:** Pixel blocks that fill as you read
- **Articles:** The same level further along, beside the title
- **Other pages:** Each a small picture in cells that moves, with a quiet place behind it: three lives on a bench, lunch at the last cell of the loading bar, a tortoise that thinks, somebody who must stay on the switch, who carries the cloud, whom you will be, a boss on his break, dust blown out of a cartridge, a hare paused in the air with a carrot, a first place that is hers, the old elephant and the new one, a pit that is better taken tomorrow, a guard and his worn path
- **Progress line:** The fox runs along it; there is grass where it has been and gems where it has not
- **Search:** The fox on its edge, a run of ground in the cards
- **Section lines:** A run of ground, with gems over it and a flag at its end
- **Line beside a series:** A ladder, with a gem to fetch at every part
- **Finished post:** A crown of gold blocks, and the gems that come with it
- **Error pages:** A piece of ground somebody forgot to build, and a block with a sign on it
- **Footer:** The end of the level, with the fox at the flag
- **In the margins:** Now and then the glint of a gem
- **Logo and tab:** Fox ears on your picture, a gem on the tab and on the logo, which is mint, red and violet
- **Menu colours:** Articles in gem green, Series in red, Wiki in violet, Explore in coin yellow
- **Admin:** Boxes of finds by the Library, a step for each day by the Calendar; nothing moves
- **Assistant:** The fox runs while it works
- **Its own options:** Fox (**Orange**, Arctic white, Midnight blue); Score (on); Clouds (on).

### Neon city

- **Home:** A city in the rain; each post read lights a sign
- **Over the days:** Behind the rail a tower goes up, one floor a week
- **Hidden on Home:** A robot cat that has run down
- **Dawn and dusk:** The signs come on one by one and the wet street shines. On other pages the sky and the lamps change too
- **Cards and buttons:** A food stall, a drone; they wake when you point
- **Blocks in articles:** A lit tube along the top, with a food stall, a drone or a vending machine
- **Progress ring:** A neon tube, lit as far as you have read
- **Articles:** A tea house between tall houses beside the title
- **Other pages:** Each a small picture that moves, with the city behind it: a night surgery for broken lamps, a cook that doubles its noodles, a kiosk that knows the way, a kettle and a dark city, finders with a sausage, three taxis, a house one backs out of, a cat and a lady of light, a head on one side, a door that likes pigeons, a new arm, a carrier that shakes itself, an owl at the laundrette
- **Progress line:** A train goes along it, and the city stands up behind it
- **Search:** A stop of the line on its edge, a wet street in the cards
- **Section lines:** A trace on a board that meets a chip
- **Line beside a series:** A trace on a board; current runs as far as you have read
- **Finished post:** Two tubes round the medal that light up one after the other
- **Error pages:** A stop where the last train has gone, and a sign that flickers no more
- **Footer:** Roofs with small signs, and a noodle stall
- **In the margins:** A little rain at night, lit dust by day
- **Logo and tab:** Headphones on your picture, towers on the tab and on the logo, which is pink, cyan and violet
- **Menu colours:** Articles in pink, Series in cyan, Wiki in violet, Explore in acid green
- **Admin:** The archive by the Library, a bar by the Calendar; nothing moves
- **Assistant:** Two tubes of light that chase each other while it works
- **Its own options:** Rain (Dry, **Drizzle**, Heavy); Hologram (**Long fish**, Curled eel, Nothing); Signs (**Pink and blue**, Amber, Green).

### Sky city

- **Home:** Towers in the clouds; each post read adds a floor
- **Over the days:** A small island grows from a rock with one sapling to somebody’s home
- **Hidden on Home:** A kite left on a cloud
- **Dawn and dusk:** The sun sinks into the clouds and the towers light up floor by floor. On other pages the sky and the lamps change too
- **Cards and buttons:** A robot gardener, a pod; they wake when you point
- **Blocks in articles:** A landing pad with a balloon, a pod or a wind turbine
- **Progress ring:** A ring of panels that light as you read
- **Articles:** A quay with gardens beside the title
- **Other pages:** Each a small picture that moves, high up among the clouds: pelicans that queue again and again, pigs that fly, a cloud that changes while it is painted, a cake on the line, rain for one, a floor for every weather, a cloud that is milked, softly past the tower, a head in the clouds, cherries in passing, a hair cut for a cloud, a goose cleared to land, a stork's nest on the wind wheel
- **Progress line:** A pod flies along it, and gardens grow behind it
- **Search:** A gardener on its edge, a stretch of the quay in the cards
- **Section lines:** A rail, with its train at a stop
- **Line beside a series:** A vine, with a flower at each part read
- **Finished post:** Two boughs that grow round the medal and meet
- **Error pages:** The end of a quay over open cloud, and a board a drone holds up
- **Footer:** The city’s edge, with a gardener and a wind turbine
- **In the margins:** Seeds on their way to another roof
- **Logo and tab:** A ring of light on your picture, a tower in a cloud on the tab and on the logo, which is blue, orange and green
- **Menu colours:** Articles in blue, Series in sunset orange, Wiki in green, Explore in dawn pink
- **Admin:** A store of seeds by the Library, a balloon by the Calendar; nothing moves
- **Assistant:** A small taxi that goes round while it works
- **Its own options:** Air traffic (on); Wind turbines (on); Clouds (Few, **Normal**, Many).

### Underwater city

- **Home:** A city of domes; each post read grows a coral
- **Over the days:** Round the great dome a reef grows, one coral a week
- **Hidden on Home:** A shell that is shut tight
- **Dawn and dusk:** The light from above turns gold and the domes light up from inside. On other pages the sky and the lamps change too
- **Cards and buttons:** Shells, an octopus; they wake when you point
- **Blocks in articles:** A submarine, a hermit crab or a diver, among coral
- **Progress ring:** A porthole whose rim shines as you read
- **Articles:** The town’s port, with a diver, beside the title; a submarine sails over it
- **Other pages:** Each a small picture that moves, deep down in the sea: hermit crabs that all move up one shell, a room blown like a bubble, a school of fish at a window, three fish in a ring, a plug better not pulled, the joiners of the reef, a pufferfish stuck in its door, a seahorse and its children, ink for a letter, a hand and a flipper on the glass, a shark at the dentist, lobsters looking up, a whale asleep standing
- **Progress line:** A fish swims along it to a clam that opens over its pearl
- **Search:** An octopus on its edge, the sea bed in the cards
- **Section lines:** The sand, and the way a hermit crab came along it
- **Line beside a series:** A diver’s line; a float lights up at each part read
- **Finished post:** A reef that grows round the medal
- **Error pages:** The open sea bed, and a board from a wreck between two floats
- **Footer:** Seaweed, an octopus and a wreck
- **In the margins:** Bubbles go up
- **Logo and tab:** A diver’s helmet round your picture, a fish on the tab and on the logo, which is sea green, coral and violet
- **Menu colours:** Articles in sea green, Series in coral, Wiki in violet, Explore in sand
- **Admin:** Shells by the Library, jellyfish by the Calendar; nothing moves
- **Assistant:** A fish that swims round while it works
- **Its own options:** Shoal of fish (on); Light from above (on); Bubbles (Few, **Normal**, Many).

### Ninja village

- **Home:** A mountain village; each post read lights a lantern
- **Over the days:** A lantern a week along the steps, and nobody has seen who hangs them
- **Hidden on Home:** A rice ball that has been put out
- **Dawn and dusk:** The lanterns on the steps and the paper windows come on. On other pages the sky and the lamps change too
- **Cards and buttons:** A log, a target, a scroll; they move when you point
- **Blocks in articles:** Grass, with somebody in it who should not be seen, a target or a badger
- **Progress ring:** One stroke of a brush, as long as you have read
- **Articles:** A yard under an old pine beside the title, and somebody so quiet that they leave the ground
- **Other pages:** Each a small picture that moves, somewhere in the village: a floor that sings when somebody creeps over it, a jump over a plant that grows every day, the scroll on how to come back, somebody too lazy to get up, a bamboo that is too thin, a wall that turns behind the guard’s back, the safest place in the garden, a frog with its hand on the breathing reed, silence at supper, two over the same wall, a hole in his shape, a cat that knows the way, soup that is ready
- **Progress line:** Somebody runs along it, and at the end there is only a log
- **Search:** Eyes between the leaves, the mountains in the cards
- **Section lines:** A brook, and the stones across it
- **Line beside a series:** A stem of bamboo, with a lantern lit at each part read
- **Finished post:** One stroke of the brush round the medal, and a seal
- **Error pages:** Tracks that end at a log, and a scroll in a bamboo frame
- **Footer:** Bamboo, stone lanterns and someone asleep on a roof
- **In the margins:** Leaves of bamboo come down
- **Logo and tab:** A hood on your picture, a throwing star on the tab and on the logo, which is indigo, red and moss
- **Menu colours:** Articles in indigo, Series in red, Wiki in moss, Explore in lantern gold
- **Admin:** A keeper of scrolls by the Library, practice by the Calendar; nothing moves
- **Assistant:** A throwing star that circles while it works
- **Its own options:** Runner on the roofs (on); Mist (Clear, **Normal**, Thick); Eyes in the leaves (on).

### Slice of life

- **Home:** A station by the sea; each post read brings a bird
- **Over the days:** Along the railway sunflowers come up over the weeks
- **Hidden on Home:** A box by the wall with a note on it
- **Dawn and dusk:** The station, the crossing and the shops light up. On other pages the sky and the lamps change too
- **Cards and buttons:** Cats, a bicycle, noodles; they wake when you point
- **Blocks in articles:** Instant noodles, a vending machine or a bicycle, among daisies
- **Progress ring:** A station clock whose hand is where you are
- **Articles:** The last bus stop and the house behind it, beside the title; somebody cycles home
- **Other pages:** Each a small picture that moves, from one long summer: exercises to the radio, a goldfish that is not caught, the way on a rubbed-out map, a game with string, the cats’ meeting, tongues in four colours, a bird on a turning melon, a voice in the fan, beware of the dog, a bow to the telephone, a tooth thrown on the roof, birds that run from the wave, three bottles of milk
- **Progress line:** A small train goes along it
- **Search:** A cat on its edge, the street in the cards
- **Section lines:** The railway along the coast, with a small train
- **Line beside a series:** The line’s map, with the stations behind you
- **Finished post:** A teacher’s red flower round the medal
- **Error pages:** The platform where the rails stop, and a road crew’s board
- **Footer:** A shop’s wall, sunflowers and a house with its washing
- **In the margins:** Seeds by day, fireflies by night
- **Logo and tab:** A cat on your picture, the sun on the tab and on the logo, which is orange, blue and green
- **Menu colours:** Articles in orange, Series in sea blue, Wiki in palm green, Explore in pink
- **Admin:** The cool side of the street by the Library, a crossing by the Calendar; nothing moves
- **Assistant:** A fan that turns while it works
- **Its own options:** Passing train (on); Cat (on); Summer cloud (on).

### Tiny world

- **Home:** A town in a computer; each post read lights a window
- **Over the days:** On an empty lot chips are stacked to a tower, one a week
- **Hidden on Home:** A small light on the board that has gone out
- **Dawn and dusk:** Low sun falls in through the vents and the windows in the chips come on. On other pages the sky and the lamps change too
- **Cards and buttons:** A street sweeper, a fan; they wake when you point
- **Blocks in articles:** A clock, a lit shop or somebody sweeping, no bigger than a thumb
- **Progress ring:** A coil, its copper wound as far as you have read
- **Articles:** The town further along the board, beside the title
- **Other pages:** Each a small picture that moves, inside the computer: four bits that count, a crumb for everybody, the manual from below, a walk along the hair, coffee on a screw, the museum of what fell in, a dust bunny on a lead, hair on end, the first bug, three with one pencil and a dot too few, a gust, ants at the crossing, a cat and a cup
- **Progress line:** The track is laid as you read
- **Search:** A chip on its edge, the board in the cards
- **Section lines:** The ribbon cable out of town, with the bus on it
- **Line beside a series:** One joint for each part, soldered once it is read
- **Finished post:** Legs all round the medal, and the note from the test bench
- **Error pages:** A place for a part that was never fitted, and a chip stood on its edge
- **Footer:** A shop in a chip, a kiosk and towers
- **In the margins:** Dust, which is as large as a hat here
- **Logo and tab:** Legs on your picture, a computer chip on the tab and on the logo, which is circuit green, copper and blue
- **Menu colours:** Articles in circuit green, Series in copper, Wiki in blue, Explore in warning red
- **Admin:** The house of memory by the Library, the town clock by the Calendar; nothing moves
- **Assistant:** A chip whose legs light up while it works
- **Its own options:** Board (**Green**, Blue, Black); Traffic (on); Fans (on).

### Clockwork city

- **Home:** A great clock with the reader’s own time; each post read adds one to the shop
- **Over the days:** Behind the viaduct a bell tower goes up inside its scaffold
- **Hidden on Home:** A tin bird that has run down
- **Dawn and dusk:** The street lamps come on and the great dial slowly brightens. On other pages the sky and the lamps change too
- **Cards and buttons:** A tin mouse, an alarm clock; they wake when you point
- **Blocks in articles:** A metronome, a wind-up mouse or a glass clock
- **Progress ring:** A dial whose hand is where you are
- **Articles:** The town beside the title
- **Other pages:** Each a small picture that moves, with the reader’s own time wherever there is a clock: the figures of the tower and one that is late, a dog with eight legs, five watches that agree, one pedal for everything, something that ticks in the rhinoceros, tea that is taken away too soon, five more minutes, one drop of oil, time that flies, each the other’s key, one wheel left over, a sparrow on the hand, an egg by the great clock
- **Progress line:** A rack is laid as you read, and the tram comes with it
- **Search:** A tin mouse on its edge, the town in the cards
- **Section lines:** One long hand of blue steel, lying down
- **Line beside a series:** A brass bridge, with a ruby set for each part read
- **Finished post:** A ring of marks and a crown: the movement passes
- **Error pages:** The hour that does not exist, and an enamel plate on an iron post
- **Footer:** A clockmaker’s workshop and the tram to it
- **In the margins:** Seeds of dandelion clocks
- **Logo and tab:** A watch case round your picture, a wheel on the tab and on the logo, which is brass, blue and rust
- **Menu colours:** Articles in brass, Series in blue, Wiki in rust, Explore in old copper green
- **Admin:** Drawers of parts by the Library, a wheel of days by the Calendar; nothing moves
- **Assistant:** A wheel let go one tooth at a time while it works
- **Its own options:** Great clock (**The reader’s time**, Ten past ten); Tram (on); Smoke (on).

### Endless library

- **Home:** Shelves up to the window; each post read fills one
- **Over the days:** The books people bring back pile up on the bridge
- **Hidden on Home:** The book somebody was reading, left on the rail
- **Dawn and dusk:** Low sun falls through the great window and the lamps come on along the shelves. On other pages the sky and the lamps change too
- **Cards and buttons:** A lamp, a globe, a trolley; they wake when you point
- **Blocks in articles:** A card catalogue, a book trolley or a globe
- **Progress ring:** Books in a circle, a new one with every part
- **Articles:** The great hall beside the title, and a trolley of books going back to their shelves
- **Other pages:** The hall with galleries, the reading room and the cellar, a page turned over on foot, a page of letters that comes down all at once, a book in bed with a cough, and the last lamp of the evening.
- **Progress line:** What has been read is put on the shelf
- **Search:** A lamp on its edge, the stacks in the cards
- **Section lines:** A shelf with a few books on it
- **Line beside a series:** A ladder, with a label filled in for each part read
- **Finished post:** A stamp with two ribbons and a slip
- **Error pages:** The shelf something is missing from, and a notice on a brass stand
- **Footer:** The stacks by night and the box for returns
- **In the margins:** Dust, and now and then a card out of a book
- **Logo and tab:** A sleeper over a book on your picture, books on the tab and on the logo, which is wine, teal and amber
- **Menu colours:** Articles in wine red, Series in teal, Wiki in amber, Explore in ink blue
- **Admin:** A printing press by the Library, the stamping desk by the Calendar; nothing moves
- **Assistant:** An open book whose page turns while it works
- **Its own options:** People (on); Lamps (**Warm**, Green glass); Ladders (on).

### Overgrown city

- **Home:** A robot waters a street gone green; each post read lets something grow
- **Over the days:** A tree grows out through the roof of an old car
- **Hidden on Home:** Something that has come up in a crack in the street
- **Dawn and dusk:** The greenhouse, the robot and a few empty houses light up. On other pages the sky and the lamps change too
- **Cards and buttons:** A bird on a parking meter, flowers; they wake when you point
- **Blocks in articles:** A hydrant, a letter box or an old screen, taken over by grass
- **Progress ring:** A wreath whose leaves come out as you read
- **Articles:** Meadows and a broken motorway bridge beside the title
- **Other pages:** Everything people left is good for something else: a race of three tortoises, a sunflower in the photo booth, geese at the departures board, nuts from the machine, a supermarket that grows its own, bushes that wait at the red light, a zebra on its crossing, a vine on the escalator, a bus with fur, and the robot
- **Progress line:** What you have read is green, and the robot goes home at the end of it
- **Search:** The robot on its edge, the green city in the cards
- **Section lines:** An old road, broken by what came up through it
- **Line beside a series:** One stem, in flower at each part read
- **Finished post:** Two twigs that grow round the medal and flower
- **Error pages:** Where the road stops, and a road sign that plants have started on
- **Footer:** What grows between the houses
- **In the margins:** Seeds and petals on the wind
- **Logo and tab:** A straw hat on your picture, a seedling on the tab and on the logo, which is leaf green, brick and slate blue
- **Menu colours:** Articles in leaf green, Series in brick, Wiki in slate blue, Explore in sunflower
- **Admin:** An old tree over the books by the Library, a week of seedlings by the Calendar; nothing moves
- **Assistant:** A flower whose leaves come out one by one while it works
- **Its own options:** Robot (on); Animals (on); Flowers (Few, **Normal**, Many).

### Megacity

- **Home:** Streets to the horizon and a cat of light as high as forty floors; each post read lights more homes
- **Over the days:** Somebody builds a rocket on the roof, a piece a week, until it flies
- **Hidden on Home:** A dark window with a cursor blinking in it
- **Dawn and dusk:** The towers light up floor by floor, then the streets between them. On other pages the sky and the lamps change too
- **Cards and buttons:** Every page has its own: a cat on the cooling fans, a rocket, lanterns, a netrunner, a hen, a frog; they wake when you point
- **Blocks in articles:** A pipe round the corner of code and callouts, with something that belongs to the page on top
- **Progress ring:** The ring of a space station; its windows light up as you read
- **Articles:** A court with hundreds of homes and no floor in sight, with bridges and a lift, beside the title
- **Other pages:** Each a district: space port, a town in a ring in orbit, old market, cyberspace, harbour, towns, a town under glass, metro, sign yard, painted wall, building site, post, power station
- **Progress line:** The city grows behind a train as you read, up to the lift to orbit
- **Search:** A netrunner at work on its edge, whom you send to find it; the city in the cards
- **Section lines:** The city’s high line, with a train on it, a part of a rocket, a boat under glass or a courier, by the page
- **Line beside a series:** The lift to orbit, with a stop at each part; the cabin waits at the next one
- **Finished post:** A space station closes round the medal, and two ships come in
- **Error pages:** The desert outside, the city small on the horizon, and a warning board by the road
- **Footer:** Towers at one end, the desert and its lift to orbit at the other
- **In the margins:** Another thing on every page: flying cars, socks off a line, lanterns, paper boats, balloons
- **Logo and tab:** Headphones with cat ears on your picture, a tower and a cat on the tab and on the logo, which is yellow, red and cyan
- **Menu colours:** Articles in yellow, Series in red, Wiki in cyan, Explore in violet
- **Admin:** The vault by the Library, a station in orbit by the Calendar; nothing moves
- **Assistant:** The city on one side and cyberspace on the other; two lights go round the star while it works
- **Its own options:** Giant cat (on); Flying cars (Few, **Normal**, Many).

## Left out, and why

- `corner`: Only what grows in from the edge of a page or spins a web there has a place over the headline. (New Year, Winter, Chinese New Year, Valentine’s, Spring, Easter, Night sky, Autumn, Fantasy quest, Space opera, Retro arcade, Neon city, Sky city, Underwater city, Ninja village, Slice of life, Tiny world, Clockwork city, Endless library, Overgrown city, Megacity)
- `numeral`: A number has to stay easy to read, and only snow is thin enough to lie on one. (New Year, Winter, Chinese New Year, Valentine’s, Spring, Easter, Night sky, Autumn, Halloween, Fantasy quest, Space opera, Retro arcade, Neon city, Sky city, Underwater city, Ninja village, Slice of life, Tiny world, Clockwork city, Endless library, Overgrown city, Megacity)
- `day`: A season is not about one day. (Winter, Spring, Autumn)
- `date`: A season is not about one day. (Winter, Spring, Autumn)
- `falls`: Nothing comes down in all of its places. Where something does, it belongs to that one picture. (Easter, Night sky, Fantasy quest, Space opera, Retro arcade, Neon city, Sky city, Underwater city, Ninja village, Slice of life, Tiny world, Clockwork city, Endless library, Overgrown city, Megacity)
- `day`: Meteors come on several nights of the year, and the calendar has no one day for them. (Night sky)
- `date`: Meteors come on several nights of the year, and the calendar has no one day for them. (Night sky)
- `day`: A world lasts all year and has no day of its own. (Fantasy quest, Space opera, Retro arcade, Neon city, Sky city, Underwater city, Ninja village, Slice of life, Tiny world, Clockwork city, Endless library, Overgrown city, Megacity)
- `date`: A world lasts all year and has no day of its own. (Fantasy quest, Space opera, Retro arcade, Neon city, Sky city, Underwater city, Ninja village, Slice of life, Tiny world, Clockwork city, Endless library, Overgrown city, Megacity)
