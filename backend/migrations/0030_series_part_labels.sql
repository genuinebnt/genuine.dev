-- A part's short label in its series (the Home board's series card caption:
-- "queue → reclaim → ordering"). Optional: a part without one is shown by its
-- number. It describes the part's place in the series, so it lives beside
-- `series_part` and goes with it when the post leaves the series.
alter table documents
    add column series_label text,
    add constraint documents_series_label_placed
        check (series_label is null or (series_id is not null and length(trim(series_label)) > 0));

-- One-time backfill for a database seeded before part labels and code glyphs
-- (`metadata.glyph`, the line of code a post's cover shows) existed. A fresh
-- database gets both from the seed itself. Done here rather than on every start
-- so a label or glyph the owner later clears stays cleared. Only empty values are
-- filled: anything already set is the owner's.
update documents d
set series_label = v.label
from (values
    ('writing-a-lock-free-queue-from-scratch', 'queue'),
    ('reclaiming-memory-hazard-pointers-vs-epochs', 'reclaim'),
    ('memory-ordering-in-practice', 'ordering'),
    ('crafting-a-parser-lexer', 'lexer'),
    ('crafting-a-parser-recursive-descent', 'descent'),
    ('crafting-a-parser-ast', 'AST'),
    ('crafting-a-parser-pratt', 'Pratt'),
    ('crafting-a-parser-error-recovery', 'recovery'),
    ('crafting-a-parser-ambiguity', 'ambiguity'),
    ('crafting-a-parser-resilient-incremental', 'incremental'),
    ('crafting-a-parser-testing-fuzzing', 'fuzzing'),
    ('lru-cache-arena-not-rc-refcell', 'LRU')
) as v(slug, label)
where d.slug = v.slug and d.series_id is not null and d.series_label is null;

update documents d
set metadata = d.metadata || jsonb_build_object('glyph', v.glyph)
from (values
    ('writing-a-lock-free-queue-from-scratch', E'compare_exchange(head, A → B)\nABA: tag += 1'),
    ('reclaiming-memory-hazard-pointers-vs-epochs', E'hp[0] = node\nepoch 7 → 8'),
    ('ssrf-to-internal-dashboards', E'GET 169.254.169.254\n→ 200 metadata'),
    ('what-skip-locked-actually-does', E'SELECT … FOR UPDATE\nSKIP LOCKED\nLIMIT 1'),
    ('consistent-hashing-virtual-nodes', E'hash(k) mod 2³²\n→ next vnode'),
    ('reading-postgres-explain-analyze', E'Seq Scan  0.41 ms\nshared hit=12'),
    ('idor-via-predictable-ids', E'GET /orders/1041\n→ 200 (not yours)'),
    ('tokio-cooperative-scheduling', E'budget: 128\npoll → Pending\nyield_now()'),
    ('raft-leader-election-walkthrough', E'term 7\nvotes 3 / 5\nleader ✓'),
    ('rust-pin-and-self-referential-structs', E'Pin<&mut Self>\n!Unpin'),
    ('bpf-kprobes-for-latency-tracing', E'kprobe:tcp_sendmsg\n@ns = hist()'),
    ('swim-gossip-membership-basics', E'ping → ack\nsuspect(n3)'),
    ('logic-bugs-in-checkout-flows', E'qty = -1\ntotal = −$49.00'),
    ('memory-ordering-in-practice', E'Ordering::Acquire\nRelease ⇄ Acquire'),
    ('postgres-connection-pooling-pitfalls', E'max_connections 100\npool 10 × 12'),
    ('crafting-a-parser-lexer', E'Token::Ident("x")\nspan 4..5'),
    ('crafting-a-parser-recursive-descent', E'expr → term (+ term)*'),
    ('crafting-a-parser-ast', E'Expr::Binary {\n  op, lhs, rhs }'),
    ('crafting-a-parser-pratt', E'bp(+) = 1\nbp(*) = 2'),
    ('crafting-a-parser-error-recovery', E'error[E0001]\nsync at \';\''),
    ('crafting-a-parser-ambiguity', E'T * x;\ntype or multiply?'),
    ('crafting-a-parser-resilient-incremental', E'reparse 3..9\nreuse 41 nodes'),
    ('crafting-a-parser-testing-fuzzing', E'cargo fuzz run parse\nsnapshot ✓'),
    ('real-terminal-output-not-paraphrased', E'error[E0502]\nborrow later used'),
    ('lru-cache-arena-not-rc-refcell', E'Vec<Node> arena\nprev: usize')
) as v(slug, glyph)
where d.slug = v.slug and d.kind = 'post' and not d.metadata ? 'glyph';
