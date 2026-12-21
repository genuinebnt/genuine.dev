## Reference lookups report failure with a named error, not `()`
- The registry HTTP client, the lookup tools and the reference search now return `SourceUnavailable` instead of `Err(())`, which the newer Rust toolchain's `result_unit_err` lint rejects; callers lose their `map_err` wrappers.
