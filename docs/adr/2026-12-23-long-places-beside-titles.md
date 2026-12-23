# The all-year worlds are long places, and they are in the admin too

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: the line "Scenery stays on the public pages" of ADR 2026-12-23-all-year-scenery

## Context
On a wide screen the scenes beside "All articles" and the Library's title kept to the last 540 px of their row, with several hundred empty px before them. The owner asked for longer ones ("I think cities can be longer. Retro too right?", "Maybe all?"), but also that distances are true ("it doesn't make sense in space opera for satellite rocket astronaut to be so close"), that nothing reaches the number boxes at the right, and named New Year and Night sky as the standard. On the same day: "Admin pages are missing lot of theming stuff that's in reader pages".

## Decision
- A scene of a world is a **place** (`Place` in `lib/festival/worldTools.ts`): what `stands` in the last 460 px, what is `farther` along it, and what `moves`. It is measured from its right end, which stays 12 px short of what is there, and grows to the left only, up to 1120 px, as `room.free` allows. Something farther is drawn once there is room for all of it.
- When a place is long, the world draws its whole land in one piece (`onward`): one range of hills, one street, one sea bed, never a short piece repeated.
- Things stand as far apart as they would there, and what is far is small. They stand close only for a reason, such as a camp or a market street. The cities and Retro arcade have things to see along the way; in the others the land runs on and the main things keep together.
- A person is the measure of what is beside them: a drinks machine is a little taller, a house has a door they fit through.
- On a phone the corner over the first card has a small place of its own (`few`), drawn at full size, instead of the wide one made smaller.
- The worlds are on the admin's pages under the same rules as the festivals (ADR 2026-12-23-festival-whole-admin), each with a place of its own beside the Library's titles and the calendar's. Only the assistant's thinking sign moves there.

## Why
Stretching the short scene put the same hill or tree at even distances, which reads as a border and not as a place. Filling the row with more things made it crowded. Keeping the worlds off the admin was meant to leave a place to work alone, but the owner is there most of the day and wants to see them; what keeps it calm is that nothing stands on a control, in a table or on the text being written.
