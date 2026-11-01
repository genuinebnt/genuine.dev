# Wikilinks, the graph, and Discover

Three features that share one substrate: what links to what. See ADR-032 and
ADR-033 in [ARCHITECTURE.md](ARCHITECTURE.md) for the decisions; this is the
usage guide.

## Writing a `[[wikilink]]`

```markdown
See [[ownership-borrowing-and-lifetimes]] for the full argument.
See [[ownership-borrowing-and-lifetimes|how borrowing works]] for a nicer label.
```

The target is a **slug**, and it can be any kind — post, project, page, or wiki
chapter. The renderer resolves it to the right URL (`/writing/…`, `/projects/…`,
`/wiki/<book>/…`) so you never write the path yourself; if a chapter moves to a
different book, its links keep working on the next save.

**Linking to a page you haven't written is fine and expected.** It renders as a
muted, non-clickable stub with a dotted underline, and the editor shows a
diagnostic saying the target doesn't exist yet. When you later create that
slug, the pages linking to it are re-rendered automatically and the stubs
become live links.

Two things `[[…]]` does *not* do:

- Inside a code span or a fenced block it stays literal, so you can write about
  the syntax. This is comrak's own parser rule, not a special case here.
- Inside a `:::hero` title it still means "paint this run in the accent colour"
  — that directive claimed the brackets first, and directives are preprocessed
  before the wikilink parser ever runs.

Every document page shows a **Linked from** section listing the published pages
that link to it.

## `/graph`

The published corpus as a force-directed map. Nodes are pages, sized by how
many connections they have; colour is the page's topic.

Four kinds of edge, strongest claim winning when a pair qualifies for more
than one:

| Edge | Means | Drawn as |
|---|---|---|
| `link` | Someone wrote `[[this]]` | Solid, accent-coloured |
| `wiki` | Chapter to its parent chapter | Solid |
| `series` | Adjacent parts of one series | Solid |
| `tag` | **Two or more** tags in common | Dashed |

Tag edges need two shared tags on purpose: one shared tag is near-universal in
a focused blog, and joining on it draws a complete subgraph that hides the
structure the graph exists to show. A series is chained part-to-part rather
than fully connected, because a six-part series is a chain, not a cluster.

Drag a node to move it, click one to focus its neighbourhood, `/` to filter,
and click any legend entry to hide that topic or edge kind. The simulation
**cools to a stop** — it isn't running in the background once the layout
settles.

## `/discover`

Pages about the same thing, in different words. Pick any page in the left rail;
the middle column ranks its nearest neighbours in embedding space.

The right-hand panel reports what the search actually measured on that request:

- **ef_search** — the candidate-list size, which is the speed/recall dial.
- **Two timings** — the indexed query, and the same query re-run with index
  scans disabled so Postgres has to touch every row.
- **recall@k** — how much of the exhaustive answer the indexed one returned.
  Anything it missed is named.
- **The distance distribution**, so a top result can be read against the corpus
  rather than taken on faith.

That second query is the point. An approximate index trades recall for speed,
and reporting only the speed reports half a trade-off — so the exact answer is
computed alongside it, every time, and the two are shown together.

**If no embedding provider is configured**, Discover falls back to tag overlap
and the panel says so. Set one up under `/admin/settings/ai`, then run a
reindex to backfill vectors for existing content.
