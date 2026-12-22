## The grid lint rule judges only columns
- A bare `fr` row in a `grid-template` shorthand no longer fails `npm run lint`; only columns can push content out of a card.
- Admin pages with a side column (newsletter and other settings, Images, Tools) stack again on phones and narrow windows; their breakpoint held a bare Sass variable and never matched.
- `npm run lint` now fails a bare Sass variable in an `@container` query.
