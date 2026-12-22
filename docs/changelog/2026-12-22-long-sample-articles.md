## Long sample articles full of blocks

- Added twelve full-length sample posts, two each on compilers, databases, performance, Rust, networking and security (`backend/src/infra/seed_articles.rs`, bodies in `seed_posts/`), so lists, topics and the reader have long reading to show. They are sample content: hiding the sample removes them.
- The older sample posts were rewritten to full length in the same style, and their bodies moved out of `seed.rs` into `seed_posts/`. A sample post the owner has edited keeps the owner's text.
- Card names, owners and tags are now escaped, so `<T>` shows as text instead of being swallowed.
- Reading time no longer counts the markup of hand-drawn SVG diagrams as words, so a post full of figures is not labelled twice as long as it is (renderer version 22).
