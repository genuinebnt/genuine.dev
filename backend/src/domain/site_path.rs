//! Whether an address someone else sent is a page of this site.

/// True for a plain path here (`/writing/queues`). `//host` and `/\host` begin with a slash but take a browser to
/// another site, so an address a stranger sent must pass this before anything links or redirects to it.
pub fn is_site_path(raw: &str) -> bool {
    raw.starts_with('/')
        && !raw.starts_with("//")
        && !raw
            .chars()
            .any(|c| c == '\\' || c.is_control() || c.is_whitespace())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_path_that_stays_here_passes() {
        assert!(is_site_path("/"));
        assert!(is_site_path("/writing/queues#comments"));
        for elsewhere in [
            "https://evil.example/",
            "//evil.example",
            "/\\evil.example",
            "/\t/evil.example",
            "/a b",
            "/a\nSet-Cookie: x",
            "writing",
            "",
        ] {
            assert!(!is_site_path(elsewhere), "{elsewhere:?}");
        }
    }
}
