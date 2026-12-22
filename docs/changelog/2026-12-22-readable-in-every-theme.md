## Words can be read in every theme, and the small blocks of an article keep their distance

- **Every theme family's text colours reach 4.5 to 1.** Nord, Gruvbox, Rosé Pine, Catppuccin, One and Marginal use hues picked for a page, so quiet words, callout titles, terminal output and accordion subtitles stood at 2.2 to 3.4. The stylesheet moves such a hue in lightness, only as far as it has to, for the page, its panels and a tint of up to 13% (`readable` and `quiet` in `_tokens.scss`). genuine and genuine-light are unchanged. The red of errors is set per family with it. Link underlines reach 3 to 1 in light themes.
- **A table says that it goes on.** On a phone an arrow stands in the table's head while there is more to the right, also when the edge falls between two columns and no word is cut.
- Table heads keep the case they were written in: `xmin` is a name, not `XMIN`.
- "Now reading" draws its share as a bar and shows backticks and links as such; a tab panel is named by its label's words, not its markdown (`RENDERER_VERSION` 26, stored posts are rendered again on start).
- Labels over a heading, accordions, task lists, the "now" blocks and "Keep reading" have their distances back. Task lists use the site's own box. The smallest words are 11px on a phone (`--fs-min`).
- The picture viewer zooms around the two fingers, and turning the phone keeps the zoom. The graph returns to where it was when its sheet closes, and lifting one of three fingers no longer makes it jump. Both use `lib/graphCamera.ts`.
- Search heads say "Posts · 5 of 10" and open that tab.
- "Keep reading" leaves out the parts of the series the post belongs to, which the series card under it already lists.
- "← Previous" on the newest post stands left.
- `npm run parity:legacy` no longer takes a Sass function (`color.to-gamut(...)`) for a class nothing renders.
