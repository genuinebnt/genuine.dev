## Small things all round the site in every festival
- New Year, Winter, Valentine's, Easter, spring, autumn, Halloween and the night sky now have seven small things each that take turns on the cards (`keepsakes.ts` in each festival's folder), as Christmas and the all-year worlds do. Among them: a calendar that turns to the 1st, a snowman, a rose in a glass, a lamb, a stone lantern, a squirrel, a hat with somebody under it, a telescope. Each does something small when its card is pointed at, and stands still in the admin.
- Every other tile and button, and two bars of three, have a trifle: a paper hat, a pine cone, a letter, an egg, a fallen flower, acorns, a small pumpkin, a star.
- The footers got one more thing each: a couple on a bench, a fishing hut, a letter box, a stone lantern, a crate of apples, an owl on a fence, a tent.
- A card that gets a notice over it after the page has come in finds its place again. Before, a thing on it could cover the notice's button.
- On a phone a card ends right above the footer, so what stands there is lower (`Footer.isLow`). Winter's birches, autumn's trees and spring's branches reached over the squares of the year.
- Placing them is shared (`lib/festival/standing.ts`), so a festival only says what it has. Decision: ADR 2026-12-24-festival-small-things.
