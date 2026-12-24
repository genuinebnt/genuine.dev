# Themes: the list of everything each one has

This page is written by `frontend/lib/festival/themes.test.ts` from the themes themselves; the words above the lists are in
`frontend/lib/festival/themes.intro.md`. Do not edit it by hand: run `npx vitest run lib/festival/themes.test.ts -u` in `frontend/`.

A theme is a festival (`FESTIVALS`) or a world that can stay all year (`WORLDS`), both in `frontend/lib/outfits.ts`. The list of what a
theme has is one type, **`Costume` in `frontend/lib/festival/costume.ts`**. Every field is required, so the site does not build while a
theme misses one. What a theme should not have it leaves out in the same place, with a reason: `leftOut("…")`.

**A new idea for one theme is a new field for all of them.** Add it to `Costume`, let the type checker name every theme that needs it,
and give it a line in `PLACES` (`frontend/components/admin/settings/festivals/does.ts`), where every theme says what it does there.

## Adding a theme

1. Name it in `frontend/lib/outfits.ts`; the type checker then asks for its name, its colour, its icon, its words and its drawings. A
   world is also a `Scenery` in `backend/src/domain/festivals.rs`.
2. Draw it in a folder of its own under `frontend/lib/festival/`. A world is made with `worldOf` and `worldTools`, which ask for each of
   its drawings by name. Its `alive.ts` has what makes it live:
   - `tale`: something in Home's scene that is a little further along every day of a festival, or every week of a world. Every chapter
     has to look different in both looks.
   - `secret`: one small thing that answers a press, and is changed again the next day. It stands where a phone shows it.
   - `lamps`: what comes on one by one at dusk. The sky behind them is `twilight`, with the theme's own air where it needs one.
   - `sign`: the board of its error pages.
   - `icon`: its own sign, for the browser's tab and the settings.
3. Nothing of this may run all the time: the story, the hidden thing, the lamps and the sky are drawn into the layers that stand still.
4. Take its pictures with `node scripts/festival-pictures.mjs <theme>`, and draw the one for shared links with
   `node scripts/share-pictures.mjs <theme>`. Draw that one again after changing Home's scene.
5. Run `npx vitest run lib/festival` (each part really draws, in both looks) and `just check-ui` (every page, on three widths).

## What every theme fills in

- The theme as a whole: `period`, `day`, `avatarMargin`, `scene`, `corner`, `footer`, `air`, `icon`, `sign`, `tale`, `lamps`, `secret`.
- The parts of a page (`parts`): `card`, `tile`, `numeral`, `button`, `bar`, `avatar`, `mark`, `rule`, `ring`, `medal`, `parts`, `heading`, `calendar`, `day`, `tools`, `lost`, `empty`, `shelf`, `search`, `lead`, `key`, `panel`, `welcome`, `thinking`, `timer`, `date`, `strip`.

## Festivals

### Christmas

- **Home:** Snowy village, a window lit for each post read
- **Over the days:** One more ball on the big tree every day, and parcels at the end
- **Hidden on Home:** A snowman somebody has only begun
- **Dawn and dusk:** The windows come on one by one, and the tree last
- **Cards:** Snow that slides off when you point at it, and a parcel, a robin or a lantern on top
- **Progress ring:** A wreath with red berries
- **Articles:** A bookshop in the snow beside the title
- **Progress line:** A sleigh goes along it, past firs and houses, to a small fir
- **Focus timer:** A twig ring that turns into a wreath
- **Search:** A fox asleep on its edge, a snowy field in the cards
- **Series:** A toy railway for a line, and a ribbon with holly at each part read
- **Finished post:** A wreath that gets its berries and a bow
- **Error pages:** A clearing in the snow, and a wooden board under a cap of it
- **Footer:** A log cabin among firs, red caps on the tall days of the timeline
- **Admin:** Snow and firs by the title, a tree on the 25th; nothing moves
- **Assistant:** A small tree whose lights come on while it works

### New Year

- **Home:** A harbour with fireworks, a lit boat for each post read
- **Over the days:** The new year goes up on the roofs, one figure a day, and is switched on
- **Hidden on Home:** A bottle with a letter in it
- **Dawn and dusk:** The clock lights up first, then the houses, the quay and the boats
- **Cards:** Confetti that jumps when you point at it, and a calendar, a clock or rockets on top
- **Progress ring:** A clock; its marks light up as you read
- **Articles:** New Year’s Eve on the quay beside the title
- **Progress line:** A sparkler burns along it, and fireworks end it
- **Focus timer:** A fuse that burns down to fireworks
- **Search:** Two people on a bench, the harbour in the cards
- **Series:** The minutes to midnight for a line, a rosette at each part read
- **Finished post:** A paper rosette that gets its ribbons
- **Error pages:** The quay on the morning after, and a board with bulbs round it
- **Footer:** Lit houses, a couple on a bench, and the odd rocket
- **Admin:** Rockets and a quay by the title, a hat on the 1st; nothing moves
- **Assistant:** A sparkler that burns while it works

### Winter

- **Home:** A frozen lake with an ice lantern for each post read
- **Over the days:** Somebody builds an igloo, one row of blocks at a time
- **Hidden on Home:** Something small asleep in the snow
- **Dawn and dusk:** The ice lanterns come on one by one across the lake, and the igloo lights up
- **Cards:** Clear ice, and a snowman, a pair of skates or a bird feeder on top
- **Progress ring:** Ice, with ferns of frost
- **Articles:** A fisher and skaters on a frozen lake beside the title
- **Progress line:** A skater, with frost growing behind
- **Focus timer:** The ring freezes, with crystals at the end
- **Search:** A fox by the birches, the frozen lake in the cards
- **Series:** Footprints in the snow, and a crystal at each part read
- **Finished post:** The medal set in ice
- **Error pages:** An ice fisher’s hut with nobody in, and a snowed-in board
- **Footer:** Birches, reeds, a fox and a fishing hut
- **Admin:** Skaters and a hut by the title; nothing moves
- **Assistant:** A snowflake that grows while it works

### Chinese New Year

- **Home:** A dragon over a palace by a lake; a lantern for each post read
- **Over the days:** One more lantern a day between the roofs, until the Lantern Festival
- **Hidden on Home:** Something golden in the lake
- **Dawn and dusk:** The lanterns come on one by one, with the palace, the pagoda and the lotus lights on the water
- **Cards:** Gilt corners and petals, and a lion’s head, a rabbit lantern or dumplings on top
- **Progress ring:** Red lacquer and gilt, with a plum twig
- **Articles:** A dragon dance in front of an old town
- **Progress line:** A small dragon flies along a red cord to a lantern
- **Focus timer:** A red cord that is wound round, with blossom
- **Search:** A dragon over its edge, the old town in the cards
- **Series:** A red cord; a lantern lights at each part read
- **Finished post:** A knot and tassel, and blossom that opens
- **Error pages:** A round garden gate open on the lake, and a notice under a tiled roof
- **Footer:** A plum branch with two lanterns, and tea laid out under a third
- **Admin:** Dinner in a pavilion, firecrackers by the calendar
- **Assistant:** A small lantern that glows while it works

### Valentine’s

- **Home:** Two swans; a water lily opens for each post read
- **Over the days:** The swans have a nest, and then cygnets
- **Hidden on Home:** One bud on the bough that is still closed
- **Dawn and dusk:** The little temple lights up first, then a candle in each open water lily
- **Cards:** Petals, and a rose, two cups or a pair of birds on top; a letter looks out
- **Progress ring:** A wreath of roses
- **Articles:** A flower cart and a letter box beside the title
- **Progress line:** A paper plane flies to a heart
- **Focus timer:** A rose stem grows round and opens its flowers
- **Search:** Birds by the letter box, a garden in the cards
- **Series:** A sewn thread, a wax seal at each part read
- **Finished post:** A rose that opens round the medal
- **Error pages:** A letter that was never delivered, and a sealed envelope that says why
- **Footer:** A hedge in flower with two birds, and a letter box
- **Admin:** A garden by the title, a letter on the 14th; nothing moves
- **Assistant:** A heart sewn stitch by stitch while it works

### Spring

- **Home:** A gate in the water; the cherry flowers as you read
- **Over the days:** Two birds nest on the bough: eggs, then chicks, then young birds
- **Hidden on Home:** A lotus that is still closed
- **Dawn and dusk:** The lanterns on the bough come on, and the pagoda lights up floor by floor
- **Cards:** Petals that lift when you point, and tea, a lantern or a paper crane on top
- **Progress ring:** A branch bent round, partly in flower
- **Articles:** A garden with a tea bench beside the title
- **Progress line:** A cherry branch that opens its flowers
- **Focus timer:** A branch that grows round and comes into flower
- **Search:** Tea under a parasol, a brook in the cards
- **Series:** A stream for a line, and a twig in flower at each part read
- **Finished post:** A cherry flower that opens round the medal
- **Error pages:** A boat adrift in the garden, and a votive board in a small red gate
- **Footer:** A long branch in flower, falling petals and a stone lantern
- **Admin:** The garden by the title; nothing moves
- **Assistant:** A cherry flower that opens petal by petal while it works

### Easter

- **Home:** A rabbit and candy canes; eggs are painted as you read
- **Over the days:** One plain egg in the grass, and a chick that comes out of it
- **Hidden on Home:** A carrot waiting for somebody
- **Dawn and dusk:** The windmill lights up, and fireflies take over from the butterflies
- **Cards:** Grass with a basket, a lamb or a bird box in it; a chick looks over the edge
- **Progress ring:** A nest with eggs
- **Articles:** An egg hunt beside the title
- **Progress line:** An egg that is painted as it rolls
- **Focus timer:** Grass and flowers grow round it, with eggs hidden in them
- **Search:** A rabbit by a full basket, a meadow in the cards
- **Series:** A stalk, with a painted egg at each part read
- **Finished post:** A nest that gets its eggs
- **Error pages:** A rabbit’s burrow, and a painted egg on a post
- **Footer:** A meadow, with the rabbit at the end
- **Admin:** The hunt by the title, a basket on the Sunday; nothing moves
- **Assistant:** An egg that is painted while it works

### Night sky

- **Home:** The Milky Way; a star shines for each post read
- **Over the days:** The one at the telescope gets company: a tent, a friend, tea
- **Hidden on Home:** One star that waits for a wish
- **Dawn and dusk:** The dome lights up first, then its windows and the tent
- **Cards:** Stars that join up when you point, and a telescope, a fox or a tent on top
- **Progress ring:** An orbit with planets
- **Articles:** A stargazers’ camp beside the title
- **Progress line:** A figure of stars, joined one by one
- **Focus timer:** The moon goes through its phases
- **Search:** An observatory, a ridge under the stars in the cards
- **Series:** A figure of stars, one out for each part read
- **Finished post:** A bright star whose rays come out
- **Error pages:** A camp off the edge of the chart, and a star chart on a stand
- **Footer:** A stargazer by a tent; the timeline is a figure of stars
- **Admin:** The camp by the title; nothing moves
- **Assistant:** Two moons that go round while it works

### Autumn

- **Home:** A stone bridge; the maples turn red as you read
- **Over the days:** A heap of leaves that grows, until a hedgehog sleeps in it
- **Hidden on Home:** One acorn on the bank
- **Dawn and dusk:** The two lamps on the bridge come on, and the stream turns pink
- **Cards:** Leaves a gust takes when you point, and a squirrel, boots or a mug on top
- **Progress ring:** A wreath of leaves
- **Articles:** An orchard at harvest beside the title
- **Progress line:** A maple leaf that turns from green to red
- **Focus timer:** A wreath that turns from green to red
- **Search:** A squirrel on a wall, the orchard in the cards
- **Series:** A fence for a line, and a red leaf at each part read
- **Finished post:** A fan of leaves that opens round the medal
- **Error pages:** A path that parts in the orchard, and a slice of a trunk for a board
- **Footer:** Maples over heaps of leaves, a hedgehog and a crate of apples
- **Admin:** The orchard by the title; nothing moves
- **Assistant:** Leaves that whirl round while it works

### Halloween

- **Home:** A great moon and bats, a pumpkin for each post read
- **Over the days:** One more small ghost on the washing line every evening; on the 31st they wake up
- **Hidden on Home:** Something on the cottage’s roof that watches
- **Dawn and dusk:** The big pumpkin, the cottage and the small pumpkins light up one by one
- **Cards:** Webs, leaves, and a pumpkin, candles or a hat on top; point at the hat
- **Progress ring:** The moon, which fills as you read
- **Articles:** A pumpkin patch with an owl beside the title
- **Progress line:** A bat over a vine of small pumpkins
- **Focus timer:** A spider spins a web round it
- **Search:** An owl on the fence, the patch in the cards
- **Series:** Iron railings for a line, and a candle lit at each part read
- **Finished post:** The moon behind the medal, with bats
- **Error pages:** A house with nobody home, and a crooked old board
- **Footer:** Pumpkins, an owl on a fence and a spider on a thread
- **Admin:** The patch by the title, a pumpkin on the 31st; nothing moves
- **Assistant:** Bats that circle while it works

## Worlds

### Fantasy quest

- **Home:** A map; each post read inks in one more place
- **Over the days:** Off the coast an island is put on the map, a bit more every week
- **Hidden on Home:** A cross where nobody has dug yet
- **Dawn and dusk:** The towns, the camp and the castle on the map light up
- **Cards:** Signposts, a chest, books; a trail when you point
- **Progress ring:** A brass compass
- **Articles:** Two travellers at rest beside the title, a castle far behind them
- **Progress line:** Somebody with a pack walks along it, and the country is drawn behind them
- **Focus timer:** Once round the country on foot
- **Search:** A camp on its edge, a stretch of the road in the cards
- **Series:** The trail for a line, walked as far as you have read
- **Finished post:** A seal of red wax on two ribbons
- **Error pages:** A signpost that names every way but yours, and a page of the map on a post
- **Footer:** A camp in the hills below a castle
- **Admin:** A scholar’s tower by the Library, a signpost by the Calendar; nothing moves
- **Assistant:** An open book whose pages turn while it works

### Space opera

- **Home:** A cockpit; each series read is a planet reached
- **Over the days:** Beyond the window a station is built, one part a week
- **Hidden on Home:** Something planted in a ration tin
- **Dawn and dusk:** The sun sinks behind the planet and the instruments come on
- **Cards:** A shuttle, a rover; they wake when you point
- **Progress ring:** A docking ring; its lamps light as you read
- **Articles:** A small base on a quiet moon beside the title
- **Progress line:** A ship flies along it, and stars come out behind it
- **Focus timer:** Once round, past every world
- **Search:** The base on its edge, the moon’s ground in the cards
- **Series:** A course for a line, flown as far as you have read
- **Finished post:** A crew’s patch, sewn round the medal
- **Error pages:** A moon with nobody on it, and a beacon that says what is wrong
- **Footer:** An outpost under a planet with rings
- **Admin:** A shuttle by the Library, a dish by the Calendar; nothing moves
- **Assistant:** Two small worlds that go round while it works

### Retro arcade

- **Home:** A game level; each post read is a gem for the fox
- **Over the days:** On an island in the air a house is put together, block by block
- **Hidden on Home:** A block that cannot be seen
- **Dawn and dusk:** A sun made of cells sets in the valley and the houses light up
- **Cards:** Grass, gems and a snail; they hop when you point
- **Progress ring:** Pixel blocks that fill as you read
- **Articles:** The same level further along, beside the title
- **Progress line:** The fox runs along it; there is grass where it has been and gems where it has not
- **Focus timer:** A ring of blocks that fill up
- **Search:** The fox on its edge, a run of ground in the cards
- **Series:** A ladder, with a gem to fetch at every part
- **Finished post:** A crown of gold blocks, and the gems that come with it
- **Error pages:** A piece of ground somebody forgot to build, and a block with a sign on it
- **Footer:** The end of the level, with the fox at the flag
- **Admin:** Boxes of finds by the Library, a step for each day by the Calendar; nothing moves
- **Assistant:** The fox runs while it works

### Neon city

- **Home:** A city in the rain; each post read lights a sign
- **Over the days:** Behind the rail a tower goes up, one floor a week
- **Hidden on Home:** A robot cat that has run down
- **Dawn and dusk:** The signs come on one by one and the wet street shines
- **Cards:** A food stall, a drone; they wake when you point
- **Progress ring:** A neon tube, lit as far as you have read
- **Articles:** A tea house between tall houses beside the title
- **Progress line:** A train goes along it, and the city stands up behind it
- **Focus timer:** A tube that fills with light
- **Search:** A stop of the line on its edge, a wet street in the cards
- **Series:** A trace on a board; current runs as far as you have read
- **Finished post:** Two tubes round the medal that light up one after the other
- **Error pages:** A stop where the last train has gone, and a sign that flickers no more
- **Footer:** Roofs with small signs, and a noodle stall
- **Admin:** The archive by the Library, a bar by the Calendar; nothing moves
- **Assistant:** Two tubes of light that chase each other while it works

### Sky city

- **Home:** Towers in the clouds; each post read adds a floor
- **Over the days:** A small island grows from a rock with one sapling to somebody’s home
- **Hidden on Home:** A kite left on a cloud
- **Dawn and dusk:** The sun sinks into the clouds and the towers light up floor by floor
- **Cards:** A robot gardener, a pod; they wake when you point
- **Progress ring:** A ring of panels that light as you read
- **Articles:** A quay with gardens beside the title
- **Progress line:** A pod flies along it, and gardens grow behind it
- **Focus timer:** A garden that grows all the way round
- **Search:** A gardener on its edge, a stretch of the quay in the cards
- **Series:** A vine, with a flower at each part read
- **Finished post:** Two boughs that grow round the medal and meet
- **Error pages:** The end of a quay over open cloud, and a board a drone holds up
- **Footer:** The city’s edge, with a gardener and a wind turbine
- **Admin:** A store of seeds by the Library, a balloon by the Calendar; nothing moves
- **Assistant:** A small taxi that goes round while it works

### Underwater city

- **Home:** A city of domes; each post read grows a coral
- **Over the days:** Round the great dome a reef grows, one coral a week
- **Hidden on Home:** A shell that is shut tight
- **Dawn and dusk:** The light from above turns gold and the domes light up from inside
- **Cards:** Shells, an octopus; they wake when you point
- **Progress ring:** A porthole whose rim shines as you read
- **Articles:** The town’s port, with a diver, beside the title
- **Progress line:** A fish swims along it to a clam that opens over its pearl
- **Focus timer:** A string of pearls that light up one by one
- **Search:** An octopus on its edge, the sea bed in the cards
- **Series:** A diver’s line; a float lights up at each part read
- **Finished post:** A reef that grows round the medal
- **Error pages:** The open sea bed, and a board from a wreck between two floats
- **Footer:** Seaweed, an octopus and a wreck
- **Admin:** Shells by the Library, jellyfish by the Calendar; nothing moves
- **Assistant:** A fish that swims round while it works

### Ninja village

- **Home:** A mountain village; each post read lights a lantern
- **Over the days:** A lantern a week along the steps, and nobody has seen who hangs them
- **Hidden on Home:** A rice ball that has been put out
- **Dawn and dusk:** The lanterns on the steps and the paper windows come on
- **Cards:** A log, a target, a scroll; they move when you point
- **Progress ring:** One stroke of a brush, as long as you have read
- **Articles:** A yard under an old pine beside the title, and somebody very quiet in it
- **Progress line:** Somebody runs along it, and at the end there is only a log
- **Focus timer:** A fuse that burns down
- **Search:** Eyes between the leaves, the mountains in the cards
- **Series:** A stem of bamboo, with a lantern lit at each part read
- **Finished post:** One stroke of the brush round the medal, and a seal
- **Error pages:** Tracks that end at a log, and a scroll in a bamboo frame
- **Footer:** Bamboo, stone lanterns and someone asleep on a roof
- **Admin:** A keeper of scrolls by the Library, practice by the Calendar; nothing moves
- **Assistant:** A throwing star that circles while it works

### Slice of life

- **Home:** A station by the sea; each post read brings a bird
- **Over the days:** Along the railway sunflowers come up over the weeks
- **Hidden on Home:** A box by the wall with a note on it
- **Dawn and dusk:** The station, the crossing and the shops light up
- **Cards:** Cats, a bicycle, noodles; they wake when you point
- **Progress ring:** A station clock whose hand is where you are
- **Articles:** The last bus stop and the house behind it, beside the title
- **Progress line:** A small train goes along it
- **Focus timer:** A ring of melon that is eaten as the time goes
- **Search:** A cat on its edge, the street in the cards
- **Series:** The line’s map: the stations behind you, and the train on its way
- **Finished post:** A teacher’s red flower round the medal
- **Error pages:** The platform where the rails stop, and a road crew’s board
- **Footer:** A shop’s wall, sunflowers and a house with its washing
- **Admin:** The cool side of the street by the Library, a crossing by the Calendar; nothing moves
- **Assistant:** A fan that turns while it works

### Tiny world

- **Home:** A town in a computer; each post read lights a window
- **Over the days:** On an empty lot chips are stacked to a tower, one a week
- **Hidden on Home:** A small light on the board that has gone out
- **Dawn and dusk:** Low sun falls in through the vents and the windows in the chips come on
- **Cards:** A street sweeper, a fan; they wake when you point
- **Progress ring:** A coil, its copper wound as far as you have read
- **Articles:** The town further along the board, beside the title
- **Progress line:** The track is laid as you read
- **Focus timer:** A ring of golden contacts, dull once their minute is over
- **Search:** A chip on its edge, the board in the cards
- **Series:** One joint for each part, soldered once it is read
- **Finished post:** Legs all round the medal, and the note from the test bench
- **Error pages:** A place for a part that was never fitted, and a chip stood on its edge
- **Footer:** A shop in a chip, a kiosk and towers
- **Admin:** The house of memory by the Library, the town clock by the Calendar; nothing moves
- **Assistant:** A chip whose legs light up while it works

### Clockwork city

- **Home:** A great clock with the reader’s own time; each post read adds one to the shop
- **Over the days:** Behind the viaduct a bell tower goes up inside its scaffold
- **Hidden on Home:** A tin bird that has run down
- **Dawn and dusk:** The street lamps come on and the great dial slowly brightens
- **Cards:** A tin mouse, an alarm clock; they wake when you point
- **Progress ring:** A dial whose hand is where you are
- **Articles:** The town beside the title
- **Progress line:** A rack is laid as you read, and the tram comes with it
- **Focus timer:** A great wheel that turns away one tooth a minute
- **Search:** A tin mouse on its edge, the town in the cards
- **Series:** A brass bridge, with a ruby set for each part read
- **Finished post:** A ring of marks and a crown: the movement passes
- **Error pages:** The hour that does not exist, and an enamel plate on an iron post
- **Footer:** A clockmaker’s workshop and the tram to it
- **Admin:** Drawers of parts by the Library, a wheel of days by the Calendar; nothing moves
- **Assistant:** A wheel let go one tooth at a time while it works

### Endless library

- **Home:** Shelves up to the window; each post read fills one
- **Over the days:** The books people bring back pile up on the bridge
- **Hidden on Home:** The book somebody was reading, left on the rail
- **Dawn and dusk:** Low sun falls through the great window and the lamps come on along the shelves
- **Cards:** A lamp, a globe, a trolley; they wake when you point
- **Progress ring:** Books in a circle, a new one with every part
- **Articles:** The floor of the great hall beside the title
- **Progress line:** What has been read is put on the shelf
- **Focus timer:** The rail the ladders run on, and a ladder that goes round it
- **Search:** A lamp on its edge, the stacks in the cards
- **Series:** A ladder, with a label filled in for each part read
- **Finished post:** A stamp with two ribbons and a slip
- **Error pages:** The shelf something is missing from, and a notice on a brass stand
- **Footer:** The stacks by night and the box for returns
- **Admin:** A printing press by the Library, the stamping desk by the Calendar; nothing moves
- **Assistant:** An open book whose page turns while it works

### Overgrown city

- **Home:** A robot waters a street gone green; each post read lets something grow
- **Over the days:** A tree grows out through the roof of an old car
- **Hidden on Home:** Something that has come up in a crack in the street
- **Dawn and dusk:** The greenhouse, the robot and a few empty houses light up
- **Cards:** A bird on a parking meter, flowers; they wake when you point
- **Progress ring:** A wreath whose leaves come out as you read
- **Articles:** Meadows and a broken motorway bridge beside the title
- **Progress line:** What you have read is green, and the robot goes home at the end of it
- **Focus timer:** A sunflower that loses its petals one by one
- **Search:** The robot on its edge, the green city in the cards
- **Series:** One stem that has grown as far as you have read, in flower at each part
- **Finished post:** Two twigs that grow round the medal and flower
- **Error pages:** Where the road stops, and a road sign that plants have started on
- **Footer:** What grows between the houses
- **Admin:** An old tree over the books by the Library, a week of seedlings by the Calendar; nothing moves
- **Assistant:** A flower whose leaves come out one by one while it works

## Left out, and why

- `lamps`: Each is lit where it is drawn: they are on trees, on wires and in moving windows. (Christmas, Slice of life)
- `corner`: Only what grows in from the edge of a page or spins a web there has a place over the headline. (New Year, Winter, Chinese New Year, Valentine’s, Spring, Easter, Night sky, Autumn, Fantasy quest, Space opera, Retro arcade, Neon city, Sky city, Underwater city, Ninja village, Slice of life, Tiny world, Clockwork city, Endless library, Overgrown city)
- `lamps`: Each is lit where it is drawn: the clock, the quay, the string of bulbs, and boats that come and go. (New Year)
- `numeral`: A number has to stay easy to read, and only snow is thin enough to lie on one. (New Year, Winter, Chinese New Year, Valentine’s, Spring, Easter, Night sky, Autumn, Halloween, Fantasy quest, Space opera, Retro arcade, Neon city, Sky city, Underwater city, Ninja village, Slice of life, Tiny world, Clockwork city, Endless library, Overgrown city)
- `day`: A season is not about one day. (Winter, Spring, Autumn)
- `lamps`: Each is lit where it is drawn: the ice lanterns stand on the lake, and the igloo waits for someone to live in it. (Winter)
- `date`: A season is not about one day. (Winter, Spring, Autumn)
- `lamps`: Each is lit where it is drawn: they hang on swaying cords, float on the water and shine through paper windows. (Chinese New Year)
- `lamps`: Each is lit where it is drawn: the temple stands across the lake, and the candles sit in flowers that open one by one. (Valentine’s)
- `lamps`: Each is lit where it is drawn: the lanterns sway on the bough, and the pagoda stands behind the blossom. (Spring)
- `lamps`: Each is lit where it is drawn: the mill has the only windows, and the other lights are fireflies. (Easter)
- `day`: Meteors come on several nights of the year, and the calendar has no one day for them. (Night sky)
- `lamps`: Each is lit where it is drawn: in the slit of the dome, in two windows and inside the tent. (Night sky)
- `date`: Meteors come on several nights of the year, and the calendar has no one day for them. (Night sky)
- `lamps`: Each is lit where it is drawn: the bridge has only two, partly behind the trees. (Autumn)
- `lamps`: Each is lit where it is drawn: they are inside carved pumpkins and behind the cottage’s glass. (Halloween)
- `day`: A world lasts all year and has no day of its own. (Fantasy quest, Space opera, Retro arcade, Neon city, Sky city, Underwater city, Ninja village, Slice of life, Tiny world, Clockwork city, Endless library, Overgrown city)
- `lamps`: The windows and the fires belong to the stops on the map, and only those the reader has reached are lit. (Fantasy quest)
- `date`: A world lasts all year and has no day of its own. (Fantasy quest, Space opera, Retro arcade, Neon city, Sky city, Underwater city, Ninja village, Slice of life, Tiny world, Clockwork city, Endless library, Overgrown city)
- `lamps`: There is no evening in space, only a change of watch: the instruments on the desk and the station's windows are lit where they are drawn. (Space opera)
- `lamps`: A soft glow has no place among whole cells: the house's windows, the sun and the fireflies are drawn in cells. (Retro arcade)
- `lamps`: Each is lit where it is drawn: the signs in their own colours, and the windows, which the wet street has to give back. (Neon city)
- `lamps`: Every tower, garden and tram lights its own rooms where they are drawn, floor by floor. (Sky city)
- `lamps`: The windows, the domes, the coral and the jellyfish each begin to shine where they are drawn. (Underwater city)
- `lamps`: The lanterns on the way up, on the steps and behind the paper walls are lit where they hang, one after the other. (Ninja village)
- `lamps`: The LED street lamps, the bus stop and the windows of the chips light up where they are drawn, each at its own moment. (Tiny world)
- `lamps`: The lamplighter starts with the lamp on the terrace; windows, tram and the great dial are lit where they are drawn. (Clockwork city)
- `lamps`: The lamps on the bridge, under the galleries and on the reading tables are lit where they stand and hang, one by one. (Endless library)
- `lamps`: The greenhouse, the robot, the car and the few windows with a lamp in them light up where they are drawn. (Overgrown city)
