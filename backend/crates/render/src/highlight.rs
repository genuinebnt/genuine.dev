//! Syntax highlighting for fenced code: one string of classed spans per source line.
//!
//! With the `highlight` feature (the API's build), syntect tokenizes with `bat`'s grammars;
//! without it (the editor's WASM build) lines are only escaped. The editor highlights code
//! itself, with lowlight, which is about 20 times faster than syntect compiled to WASM
//! (`frontend/bench/editorCodec.mjs`), and leaving syntect out of the module saves the
//! roughly 1 MB its grammars take.

#[cfg(feature = "highlight")]
pub(crate) use coloured::each_line;

#[cfg(not(feature = "highlight"))]
pub(crate) use plain::each_line;

/// What an empty line holds, so that it is as tall as the others.
const EMPTY_LINE: &str = "<span>&nbsp;</span>";

#[cfg(feature = "highlight")]
mod coloured {
    use std::sync::LazyLock;

    use syntect::easy::ScopeRegionIterator;
    use syntect::parsing::{ParseState, Scope, ScopeStack, SyntaxSet};
    use syntect::util::LinesWithEndings;

    use super::EMPTY_LINE;
    use crate::escape::push_escaped;
    use crate::kept::Kept;
    use crate::names::QuickMap;

    /// `bat`'s grammars, from `two-face`: syntect's own set lacks common languages (PowerShell, Dockerfile), and a fence in one
    /// it lacks would silently stay without colour. Unpacked when the first code is coloured, once for the whole process: it takes
    /// longer than drawing most posts.
    static GRAMMARS: LazyLock<SyntaxSet> = LazyLock::new(two_face::syntax::extra_newlines);

    /// Hands over the HTML of each line of `code`, highlighted as `language` (a fence token), in turn. Spans are flat
    /// (`<span class="k-kw">`), never nested, so each line's HTML is well-formed on its own and lines can be wrapped however the
    /// page needs.
    pub(crate) fn each_line(code: &str, language: &str, line: impl FnMut(&str)) {
        if code.is_empty() {
            return;
        }
        static KEPT: Kept<String> = Kept::new();
        let html = KEPT.of(format!("{language}\n{code}"), |_| {
            let html = highlighted(code, language);
            let bytes = html.len();
            (html, bytes)
        });
        html.split('\n').for_each(line);
    }

    /// The HTML of the lines of `code`, one line each.
    fn highlighted(code: &str, language: &str) -> String {
        let grammars = &*GRAMMARS;
        let syntax = grammars
            .find_syntax_by_token(language)
            .unwrap_or_else(|| grammars.find_syntax_plain_text());
        let mut parse_state = ParseState::new(syntax);
        let mut scope_stack = ScopeStack::new();
        let mut colours = Colours::default();
        let mut html = String::with_capacity(code.len() * 3);
        for (index, raw_line) in LinesWithEndings::from(code).enumerate() {
            let ops = parse_state
                .parse_line(raw_line, grammars)
                .unwrap_or_default();
            if index > 0 {
                html.push('\n');
            }
            let start = html.len();
            let mut open: Option<&'static str> = None;
            for (text, op) in ScopeRegionIterator::new(&ops, raw_line) {
                // A scope stack that cannot apply an op only loses colour for the rest
                // of the line; the text itself is still emitted.
                let _ = scope_stack.apply(op);
                let text = text.trim_end_matches(['\n', '\r']);
                if text.is_empty() {
                    continue;
                }
                let class = colours.of(scope_stack.as_slice(), text);
                // A string's quotes and body are separate scopes but one token to the eye.
                if class != open {
                    if open.is_some() {
                        html.push_str("</span>");
                    }
                    if let Some(class) = class {
                        html.push_str(r#"<span class=""#);
                        html.push_str(class);
                        html.push_str(r#"">"#);
                    }
                    open = class;
                }
                push_escaped(&mut html, text);
            }
            if open.is_some() {
                html.push_str("</span>");
            }
            if html[start..].trim().is_empty() {
                html.truncate(start);
                html.push_str(EMPTY_LINE);
            }
        }
        html
    }

    /// What a scope says about the text in it.
    #[derive(Clone, Copy)]
    struct Colour {
        class: Option<&'static str>,
        is_bare_storage_type: bool,
    }

    /// The colours of the scopes met so far. A scope is two numbers; its name, which decides its colour, has to be put together
    /// from a table behind a lock, and a piece of code has thousands of tokens in a few dozen scopes.
    #[derive(Default)]
    struct Colours(QuickMap<Scope, Colour>);

    impl Colours {
        /// The kit's token class for the innermost scope that has one (`k-kw`, `k-ty`, `k-fn`,
        /// `k-str`, `k-num`, `k-mac`, `k-lt`, `k-com`); `None` leaves the text in the code colour.
        fn of(&mut self, stack: &[Scope], text: &str) -> Option<&'static str> {
            stack.iter().rev().find_map(|&scope| {
                let colour = self.0.entry(scope).or_insert_with(|| {
                    let name = scope.build_string();
                    Colour {
                        class: class_for_scope(&name),
                        is_bare_storage_type: is_bare_storage_type(&name),
                    }
                });
                // Rust's grammar scopes `let` and `usize` alike as `storage.type.rust`, so the
                // scope alone cannot tell a keyword from a type; the primitive's name can.
                if colour.is_bare_storage_type && PRIMITIVE_TYPES.contains(&text) {
                    return Some("k-ty");
                }
                colour.class
            })
        }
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
    use super::EMPTY_LINE;
    use crate::escape::escape_html;

    /// Each line escaped; an empty line still gets a box, as highlighted ones do.
    pub(crate) fn each_line(code: &str, _language: &str, mut line: impl FnMut(&str)) {
        for text in code.split('\n') {
            let text = text.trim_end_matches('\r');
            if text.trim().is_empty() {
                line(EMPTY_LINE);
            } else {
                line(&escape_html(text));
            }
        }
    }
}
