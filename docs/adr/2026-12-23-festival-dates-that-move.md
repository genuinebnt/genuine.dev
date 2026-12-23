# Easter and the night sky find their own dates

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-festival-drawings)

## Context
Seven of the nine festivals have the same two dates every year, so their season is a first and a last day the owner can change. Easter Sunday falls on a different day each year, and the night sky belongs to the nights of a meteor shower, of which there are several. Two fixed days would be wrong for both, and the owner would have to correct them every year.

## Decision
- Easter's season keeps how much of it shows, `weekend` (Good Friday to Easter Monday) or `week` (from Palm Sunday). Its Sunday is computed (`easterSunday` in `lib/festivals.ts`, the Gregorian computus).
- The night sky's season keeps which showers it comes out for. Each shower has the two nights it is at its best, in `SHOWERS`.
- Days are whole numbers since 1970, and every question about dates goes through one function that lists a festival's stretches of days (`spansIn`). What shows on a day, the year ahead and "in 12 days" all read those stretches, so none of them knows which kind of festival it is looking at.
- Settings saved before this have no entry for the new festivals; those fields take their defaults when read. No migration.

## Why
The owner sets this once. A table of Easter dates would run out, and a free list of dates for the night sky would ask the owner to look up what the site can know. The peaks shift by a day at most from year to year, which two nights cover.
