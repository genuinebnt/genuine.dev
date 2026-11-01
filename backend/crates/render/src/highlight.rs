//! Syntax highlighting for fenced code: one string of classed spans per source line.
//!
//! With the `highlight` feature (the API's build), syntect tokenizes with `bat`'s grammars;
//! without it (the editor's WASM build) lines are only escaped. The editor highlights code
//! itself, with lowlight, which is about 20 times faster than syntect compiled to WASM
//! (`frontend/bench/editorCodec.mjs`), and leaving syntect out of the module saves the
//! roughly 1 MB its grammars take.

#[cfg(feature = "highlight")]
pub(crate) use syntect_highlighter::Highlighter;

#[cfg(not(feature = "highlight"))]
pub(crate) use plain::Highlighter;

#[cfg(feature = "highlight")]
mod syntect_highlighter {
    use syntect::html::{ClassStyle, line_tokens_to_classed_spans};
    use syntect::parsing::{ParseState, ScopeStack, SyntaxSet};
    use syntect::util::LinesWithEndings;

    pub(crate) struct Highlighter {
        syntax_set: SyntaxSet,
    }

    impl Highlighter {
        pub(crate) fn new() -> Self {
            Self {
                // Syntect's own bundled defaults are missing common languages (notably
                // PowerShell, Dockerfile) — an unrecognised fence language silently
                // falls back to unhighlighted plain text, which reads as broken next
                // to every other highlighted block on the same page. `two-face`
                // bundles `bat`'s much larger, actively-maintained syntax collection
                // as a drop-in extra `SyntaxSet` — real grammars, not a hand-rolled
                // one, and it re-exports the same syntect version this crate uses.
                syntax_set: two_face::syntax::extra_newlines(),
            }
        }

        /// Highlight `code` as `language` (a fence token), one string of classed spans per
        /// line. Each line's HTML is well-formed on its own, so lines can be wrapped however
        /// the page needs.
        pub(crate) fn lines(&self, code: &str, language: &str) -> Vec<String> {
            let syntax = self
                .syntax_set
                .find_syntax_by_token(language)
                .unwrap_or_else(|| self.syntax_set.find_syntax_plain_text());
            let mut parse_state = ParseState::new(syntax);
            let mut scope_stack = ScopeStack::new();
            // `line_tokens_to_classed_spans` is designed for one continuous HTML string across
            // all lines — a scope spanning several source lines (e.g. a `{ }` block) opens a
            // `<span>` on one line's output and only closes it on a later line's. Each line here
            // must be independently well-formed, so we track the exact opening-tag text still
            // open at each line boundary (carry_open) and replay it: reopen at the start of the
            // next line, close out at the end of this one.
            let mut carry_open: Vec<String> = Vec::new();
            let mut lines = Vec::new();
            for raw_line in LinesWithEndings::from(code) {
                let mut line_html: String = carry_open.concat();
                let ops = parse_state
                    .parse_line(raw_line, &self.syntax_set)
                    .unwrap_or_default();
                let (classed, _depth) = line_tokens_to_classed_spans(
                    raw_line,
                    &ops,
                    ClassStyle::Spaced,
                    &mut scope_stack,
                )
                .unwrap_or_default();
                if classed.trim().is_empty() && carry_open.is_empty() {
                    line_html.push_str("<span>&nbsp;</span>");
                } else {
                    // `carry_open` mirrors exactly what's open at any scanning point: every `<span
                    // class="...">` pushes, every `</span>` pops. Scanning for these substrings is
                    // reliable because syntect HTML-escapes real `<`/`>` in the source, so a
                    // literal `<span`/`</span>` in the string can only be a tag it emitted.
                    let mut rest = classed.as_str();
                    while let Some(next) = find_next_span_tag(rest) {
                        match next {
                            SpanTag::Open(tag, after) => {
                                carry_open.push(tag.to_owned());
                                rest = after;
                            }
                            SpanTag::Close(after) => {
                                carry_open.pop();
                                rest = after;
                            }
                        }
                    }
                    line_html.push_str(&classed.replace(['\n', '\r'], ""));
                    line_html.push_str(&"</span>".repeat(carry_open.len()));
                }
                lines.push(line_html);
            }
            lines
        }
    }

    /// One `<span class="...">` or `</span>` tag found while scanning a classed-spans string,
    /// used to track scope nesting across the artificial per-line boundaries `render_code_block`
    /// wraps around syntect's naturally-continuous output. See its call site for why.
    enum SpanTag<'a> {
        Open(&'a str, &'a str),
        Close(&'a str),
    }

    /// Finds the next `<span class="...">` or `</span>` in `s`, returning the matched tag (for
    /// `Open`, the exact tag text to replay verbatim) and the remaining unscanned string. `None`
    /// once no more tags are found. Safe to scan for these substrings literally: syntect
    /// HTML-escapes real `<`/`>` characters from the source, so any literal `<span`/`</span>` in
    /// the string can only be a tag it emitted, never source text.
    fn find_next_span_tag(s: &str) -> Option<SpanTag<'_>> {
        let open_pos = s.find("<span");
        let close_pos = s.find("</span>");
        match (open_pos, close_pos) {
            (Some(o), Some(c)) if o < c => find_open_tag_at(s, o),
            (Some(_), Some(c)) => Some(SpanTag::Close(&s[c + "</span>".len()..])),
            (Some(o), None) => find_open_tag_at(s, o),
            (None, Some(c)) => Some(SpanTag::Close(&s[c + "</span>".len()..])),
            (None, None) => None,
        }
    }

    fn find_open_tag_at(s: &str, start: usize) -> Option<SpanTag<'_>> {
        let end = s[start..].find('>')? + start + 1;
        Some(SpanTag::Open(&s[start..end], &s[end..]))
    }
}

#[cfg(not(feature = "highlight"))]
mod plain {
    use crate::html::escape_html;

    pub(crate) struct Highlighter;

    impl Highlighter {
        pub(crate) fn new() -> Self {
            Self
        }

        /// Each line escaped; an empty line still gets a box, as highlighted ones do.
        pub(crate) fn lines(&self, code: &str, _language: &str) -> Vec<String> {
            code.split('\n')
                .map(|line| {
                    let line = line.trim_end_matches('\r');
                    if line.trim().is_empty() {
                        "<span>&nbsp;</span>".to_owned()
                    } else {
                        escape_html(line)
                    }
                })
                .collect()
        }
    }
}
