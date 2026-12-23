## Grammar checks that understand `:::` blocks
- The checker no longer marks correct technical writing: units, names, terms, word forms and both English spellings are known, and
  rules that misfire on such text are left out. The 42 sample posts went from about 1,030 issues, blocks not read, to 34 with them read.
- Sentences inside `:::` blocks (cards, tabs, timelines, tables, titles, captions) are checked as sentences; their settings, code
  and data are not. Mistakes are underlined on the drawn block, and "Change to" rewrites the block's source.
- Formulas in running text count as one noun, for grammar and for the style rules.
- ADR 2026-12-22-grammar-reads-blocks.
