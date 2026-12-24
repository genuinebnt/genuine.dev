# In an article a block wears the theme once, and what stands on blocks keeps apart

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none (narrows ADR 2026-12-24-themes-on-every-framed-block)

## Context
Once every framed block wore the theme, the owner asked for articles that are not cluttered. Two things were too much: a list of cards had snow on each of them, seven in a row on a phone, and figures stood on blocks that follow each other. In a narrow gap a figure also reached a few pixels into the block above, which looks like a mistake.

## Decision
- Of a stack of framed blocks (less than 16 px between them, which is how the cards of one `:::` block follow each other) only the top one is dressed (`onTop` in `blocks.ts`). Every card of a row is. Two blocks an author wrote one after the other are further apart and both are.
- Between two blocks with something standing on them lie at least 900 px, about a screen (`quietOnes`). The blocks between are quiet (`Part.isQuiet`): a festival's edge, or in a world the small thing of a bar.
- On a block nothing stands taller than the gap to the one above (`standingRoom`), and no trifle takes its place. Outside articles the overlap of a third stays.
- The page of a series is read the same way, so it follows the same rules (`READ` in `page.ts`): its title card, the list of its parts, the download, what you will be able to do, and the list of series beside it. Before, every part had an edge of its own and the title card none.
- What a closed fold holds takes no room (`contentsOf`).

## Why
Fewer kinds of blocks dressed would bring back what the owner reported first: some themed, some not. Dressing each `:::` block once keeps that promise and is what snow does on a stack. One case stays bare in the eight worlds built with `worldCostume`, which have nothing that lies along an edge: a card with only a few pixels over it, as under tabs, under the name of a list or under the header on a phone. The small thing of a bar was tried there at half its size and read as a speck of dirt.
