## The check for menus left behind by a scroll has a case for one that gets shorter
- A menu above its button that got shorter as the room above went once failed `layout:hidden`, by where the button happened to stand. The rule was fixed with the footer's drawing; the checks' own test now holds this case beside the one that changes sides.
