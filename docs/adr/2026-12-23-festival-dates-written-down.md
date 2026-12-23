# Festivals that go by the moon have their dates written down

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-festival-dates-that-move)

## Context
Chinese New Year, Holi and Onam each follow a calendar of their own. Easter's Sunday comes out of the year's number alone. These do not: Chinese New Year needs the minute of the new moon in Beijing, Holi the full moon at sunset in India, and Onam the star the moon stands in at sunrise in Kerala while the sun is in Leo. The browser has a Chinese calendar, but it is a day out in 2027 and in 2030, and it has none for the other two.

## Decision
- `MOVING` in `lib/festivals.ts` has the day of each one for 2027 to 2036, with how many days before and after belong to it: New Year's Eve to the Lantern Festival, the bonfire evening and the day of colours, Atham to Thiruvonam.
- The settings keep only the owner's corrections, by year (`days`). A year without one takes the table's day, so a fix to the table reaches everyone who did not correct it.
- Past the last year of the table a festival has no dates and does not show. Settings says so.
- `spansIn` stays the one place that knows how a festival gets its days. A costume's own `day` is for festivals with the same date every year; the ones here get their days from the settings (`daysOf`), so the calendar marks a corrected day too.

## Where the days came from
- Chinese New Year: published tables, the same as our own new moon calculation for all ten years.
- Holi (the day of colours) and Onam (Thiruvonam): [Prokerala's lists](https://www.prokerala.com/when-is/onam.html) to 2033, the same as our own calculation of the full moon at sunset in Delhi and of Shravana at sunrise in Kochi, except Onam 2031, where the star is not there at any sunrise and the list decides. 2034 to 2036 are our calculation alone.
- Holi 2027 is disputed: the full moon begins minutes before sunset on 21 March, so calendars say 22 or 23 March. The table has the 22nd. Atham can fall a day before or after the nine days we count back from Thiruvonam.

To add years, take them from two published calendars that agree, and note the close cases here.

## Why
Computing them would put an ephemeris in every page for ten numbers, and would still be wrong in the close cases, which people settle by their own almanac. An owner who follows another one can set the day.
