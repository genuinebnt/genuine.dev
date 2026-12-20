/**
 * The refresh boards' tiles and where the app draws them. Each lane adds a spec in the same change that builds the tile.
 *
 * {
 *   id: "M278",                       the plan item in the tile's tag on the board (`M278 · one proposal card`)
 *   name: "Proposal card",
 *   board: "Refresh28-Agentic-cards", the board file in docs/redesign, without `.dc.html`
 *   boardRoot: ".mx10-pc",            the part of the tile to compare (omit for the whole stage)
 *   board_setup: async (page, root) => {},   optional: put the board's tile in a state (hover, open) first
 *   viewport: { width: 390, height: 844 },   the width the tile shows (390 phone, 1440 desktop, 1512 or 820 where the board says)
 *   app: {
 *     route: "/admin",                the page that holds it (or `url` for a full address)
 *     auth: true,                     sign in first (PARITY_PASSPHRASE)
 *     setup: async (page) => {},      optional: seed or open the state the tile draws
 *     root: "[data-tile=proposal]",   the element to compare; give the component a stable data attribute
 *   },
 *   text: "exact",                    "exact" (copy must match) or "ignore" (data-driven tiles: items are paired by kind)
 *   tolerancePx: 1.5,                 slack on positions and sizes
 *   maxPixelRatio: 0.01,              share of pixels allowed to differ
 *   ignoreStyle: [],                  computed properties to leave out, with a reason in a comment
 * }
 */
export const TILES = [];
