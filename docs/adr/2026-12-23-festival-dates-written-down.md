# A festival that goes by the moon has its dates written down

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-festival-dates-that-move)

## Context
Easter's Sunday comes out of the year's number alone. Chinese New Year does not: it needs the minute of the new moon in Beijing. The browser has a Chinese calendar, but it is a day out in 2027 and in 2030.

## Decision
- `MOVING` in `lib/festivals.ts` has its day for 2027 to 2036, with how many days before and after belong to it: New Year's Eve to the Lantern Festival. Another festival that goes by the moon gets a row there.
- The settings keep only the owner's corrections, by year (`days`). A year without one takes the table's day, so a fix to the table reaches everyone who did not correct it.
- Past the last year of the table the festival has no dates and does not show. Settings says so.
- `spansIn` stays the one place that knows how a festival gets its days. A costume's own `day` is for festivals with the same date every year; one that moves gets its days from the settings (`daysOf`), so the calendar marks a corrected day too.

## Where the days came from
- Chinese New Year: published tables, the same as our own new moon calculation for all ten years.

To add years, take them from two published calendars that agree, and note the close cases here.

## Why
Computing them would put an ephemeris in every page for ten numbers, and would still be wrong in the close cases, which people settle by their own almanac. An owner who follows another one can set the day.
