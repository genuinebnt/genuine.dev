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
    use syntect::easy::ScopeRegionIterator;
    use syntect::parsing::{ParseState, Scope, ScopeStack, SyntaxSet};
    use syntect::util::LinesWithEndings;

    use crate::html::escape_html;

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

        /// Highlight `code` as `language` (a fence token), one string of token spans per
        /// line. Spans are flat (`<span class="k-kw">`), never nested, so each line's HTML is
        /// well-formed on its own and lines can be wrapped however the page needs.
        pub(crate) fn lines(&self, code: &str, language: &str) -> Vec<String> {
            let syntax = self
                .syntax_set
                .find_syntax_by_token(language)
                .unwrap_or_else(|| self.syntax_set.find_syntax_plain_text());
            let mut parse_state = ParseState::new(syntax);
            let mut scope_stack = ScopeStack::new();
            let mut lines = Vec::new();
            for raw_line in LinesWithEndings::from(code) {
                let ops = parse_state
                    .parse_line(raw_line, &self.syntax_set)
                    .unwrap_or_default();
                let mut tokens: Vec<(Option<&'static str>, String)> = Vec::new();
                for (text, op) in ScopeRegionIterator::new(&ops, raw_line) {
                    // A scope stack that cannot apply an op only loses colour for the rest
                    // of the line; the text itself is still emitted.
                    let _ = scope_stack.apply(op);
                    let text = text.trim_end_matches(['\n', '\r']);
                    if text.is_empty() {
                        continue;
                    }
                    let class = token_class(scope_stack.as_slice(), text);
                    match tokens.last_mut() {
                        // A string's quotes and body are separate scopes but one token to the eye.
                        Some((last, merged)) if *last == class => merged.push_str(text),
                        _ => tokens.push((class, text.to_owned())),
                    }
                }
                let line_html: String = tokens
                    .iter()
                    .map(|(class, text)| match class {
                        Some(class) => {
                            format!(r#"<span class="{class}">{}</span>"#, escape_html(text))
                        }
                        None => escape_html(text),
                    })
                    .collect();
                lines.push(if line_html.trim().is_empty() {
                    "<span>&nbsp;</span>".to_owned()
                } else {
                    line_html
                });
            }
            lines
        }
    }

    /// The kit's token class for the innermost scope that has one (`k-kw`, `k-ty`, `k-fn`,
    /// `k-str`, `k-num`, `k-mac`, `k-lt`, `k-com`); `None` leaves the text in the code colour.
    fn token_class(stack: &[Scope], text: &str) -> Option<&'static str> {
        stack.iter().rev().find_map(|scope| {
            let scope = scope.build_string();
            // Rust's grammar scopes `let` and `usize` alike as `storage.type.rust`, so the
            // scope alone cannot tell a keyword from a type; the primitive's name can.
            if is_bare_storage_type(&scope) && PRIMITIVE_TYPES.contains(&text) {
                return Some("k-ty");
            }
            class_for_scope(&scope)
        })
    }

    /// Built-in type names the grammars scope as plain storage, indistinguishable from keywords.
    const PRIMITIVE_TYPES: [&str; 17] = [
        "i8", "i16", "i32", "i64", "i128", "isize", "u8", "u16", "u32", "u64", "u128", "usize",
        "f32", "f64", "bool", "char", "str",
    ];

    /// `storage.type.<language>` with no further qualifier (`storage.type.function.rust` is `fn`).
    fn is_bare_storage_type(scope: &str) -> bool {
        scope.starts_with("storage.type.") && scope.matches('.').count() == 2
    }

    fn class_for_scope(scope: &str) -> Option<&'static str> {
        let starts = |prefix: &str| scope.starts_with(prefix);
        // Order matters: the narrow prefixes (macros, numbers) must win over their parents.
        if starts("comment") {
            Some("k-com")
        } else if starts("string") {
            Some("k-str")
        } else if starts("constant.numeric") {
            Some("k-num")
        } else if starts("constant.language") || starts("constant.character") {
            Some("k-lt")
        } else if starts("entity.name.function.macro")
            || starts("support.macro")
            || starts("meta.annotation")
            || starts("variable.annotation")
            || starts("entity.other.attribute-name")
        {
            Some("k-mac")
        } else if starts("entity.name.function")
            || starts("support.function")
            || starts("variable.function")
        {
            Some("k-fn")
        } else if starts("storage.type.numeric")
            || starts("storage.type.primitive")
            || starts("entity.name.type")
            || starts("entity.name.class")
            || starts("entity.name.struct")
            || starts("entity.name.enum")
            || starts("entity.name.trait")
            || starts("entity.other.inherited-class")
            || starts("support.type")
            || starts("support.class")
        {
            Some("k-ty")
        } else if starts("keyword.operator") {
            None
        } else if starts("keyword") || starts("storage") {
            Some("k-kw")
        } else {
            None
        }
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
