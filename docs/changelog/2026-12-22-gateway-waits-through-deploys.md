## Visitors wait through a deploy instead of seeing errors
- The gateway holds requests for up to 30 s while the blog's containers restart: every deploy stops the old ones before starting the new ones, which answered 502 for a few seconds.
