## Site health finds an old crate version named in a sentence

- Site health and the "outdated version" insight read a post's sentences too ("tokio 1.38", "`time` 0.3", "axum version 0.7"), not only the manifests it shows. A post could say "we use axum 0.6" for years with nothing pointing at it.
- Only crates that a post's manifest uses are looked for, since many crates are named like ordinary words. "Since tokio 1.20" and "tokio 1.30 or newer" are left alone: they stay true.
- The insight's prepared question asks the assistant for the fixes as changes to accept, so one press ends in cards. They are not written before the press, because every finding would then cost money, the ones nobody opens too.
