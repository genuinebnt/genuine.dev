//! One grammar for a directive's argument line.
//!
//! Every directive used to split its own arguments: `splitn(3, '"')`, `rsplit_once(' ')`,
//! `nth(3)`. Each invented slightly different rules, none reported a malformed argument,
//! and several were quietly wrong — `rsplit_once` made `:::uses-section #f0703c Security
//! and bug bounty` a section titled "bounty".
//!
//! The grammar is: a whitespace-separated sequence of **words** and **quoted strings**.
//! A quoted string may contain spaces. That covers every directive we ship:
//!
//! ```text
//! :::callout info "Heads up"          → word("info"), quoted("Heads up")
//! :::card blue "Gateway" "Owns auth"  → word, quoted, quoted
//! :::accordion 1 "Phase" "subtitle"   → word("1"), quoted, quoted
//! :::uses-section #f0703c Languages   → word("#f0703c"), word("Languages")
//! ```

use crate::app::ports::Diagnostic;

/// One argument: a bare word, or a `"quoted string"` that may contain spaces.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Arg {
    pub value: String,
    pub quoted: bool,
}

/// The parsed argument line of a directive.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Args {
    args: Vec<Arg>,
}

impl Args {
    /// Parse an argument line. An unterminated quote is reported and its remainder is
    /// taken as the final argument, so the block still renders.
    pub fn parse(input: &str, line: usize, diagnostics: &mut Vec<Diagnostic>) -> Self {
        let mut args = Vec::new();
        let mut chars = input.char_indices().peekable();

        while let Some(&(_, ch)) = chars.peek() {
            if ch.is_whitespace() {
                chars.next();
                continue;
            }

            if ch == '"' {
                chars.next();
                let mut value = String::new();
                let mut terminated = false;
                for (_, c) in chars.by_ref() {
                    if c == '"' {
                        terminated = true;
                        break;
                    }
                    value.push(c);
                }
                if !terminated {
                    diagnostics.push(Diagnostic {
                        line,
                        message: format!(
                            "unterminated quote in `{}` — add a closing `\"`",
                            input.trim()
                        ),
                    });
                }
                args.push(Arg {
                    value,
                    quoted: true,
                });
                continue;
            }

            let mut value = String::new();
            while let Some(&(_, c)) = chars.peek() {
                if c.is_whitespace() {
                    break;
                }
                value.push(c);
                chars.next();
            }
            // A quote can only open an argument. Inside a word it is a missing space
            // (`info"Heads up"`), which would otherwise split the title into garbage words.
            if value.contains('"') {
                diagnostics.push(Diagnostic {
                    line,
                    message: format!(
                        "quote inside `{value}` — put a space before the opening `\"`"
                    ),
                });
            }
            args.push(Arg {
                value,
                quoted: false,
            });
        }

        Self { args }
    }

    pub fn is_empty(&self) -> bool {
        self.args.is_empty()
    }

    pub fn len(&self) -> usize {
        self.args.len()
    }

    /// The nth argument's text, whether it was quoted or bare.
    pub fn get(&self, index: usize) -> Option<&str> {
        self.args.get(index).map(|a| a.value.as_str())
    }

    /// The nth argument, or `""`.
    pub fn text(&self, index: usize) -> &str {
        self.get(index).unwrap_or_default()
    }

    /// The nth argument only if it was bare (a colour, a variant keyword, a number).
    pub fn word(&self, index: usize) -> Option<&str> {
        self.args
            .get(index)
            .filter(|a| !a.quoted)
            .map(|a| a.value.as_str())
    }

    /// The nth argument only if it was quoted (a title).
    pub fn quoted(&self, index: usize) -> Option<&str> {
        self.args
            .get(index)
            .filter(|a| a.quoted)
            .map(|a| a.value.as_str())
    }

    /// Everything from `index` on, joined with spaces — for trailing free text like
    /// `:::uses-section #f0703c Security and bug bounty`.
    pub fn rest(&self, index: usize) -> String {
        self.args
            .iter()
            .skip(index)
            .map(|a| a.value.as_str())
            .collect::<Vec<_>>()
            .join(" ")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(input: &str) -> (Args, Vec<Diagnostic>) {
        let mut diagnostics = Vec::new();
        let args = Args::parse(input, 1, &mut diagnostics);
        (args, diagnostics)
    }

    #[test]
    fn splits_bare_words() {
        let (args, diagnostics) = parse("info  warn   danger");
        assert!(diagnostics.is_empty());
        assert_eq!(args.len(), 3);
        assert_eq!(args.word(0), Some("info"));
        assert_eq!(args.word(2), Some("danger"));
    }

    #[test]
    fn a_quoted_string_keeps_its_spaces() {
        let (args, _) = parse(r#"info "Heads up, listen""#);
        assert_eq!(args.word(0), Some("info"));
        assert_eq!(args.quoted(1), Some("Heads up, listen"));
        // A quoted title is not a word, and a bare word is not a quoted title.
        assert_eq!(args.quoted(0), None);
        assert_eq!(args.word(1), None);
    }

    #[test]
    fn rest_keeps_trailing_free_text_together() {
        // `rsplit_once(' ')` used to make this a section titled "bounty".
        let (args, _) = parse("#f0703c Security and bug bounty");
        assert_eq!(args.word(0), Some("#f0703c"));
        assert_eq!(args.rest(1), "Security and bug bounty");
    }

    #[test]
    fn reports_an_unterminated_quote_but_still_yields_the_text() {
        let (args, diagnostics) = parse(r#"blue "Gateway"#);
        assert_eq!(diagnostics.len(), 1);
        assert!(diagnostics[0].message.contains("unterminated quote"));
        assert_eq!(args.quoted(1), Some("Gateway"), "renders anyway");
    }

    #[test]
    fn handles_several_quoted_arguments() {
        let (args, _) = parse(r#"1 "Phase one" "the subtitle""#);
        assert_eq!(args.word(0), Some("1"));
        assert_eq!(args.quoted(1), Some("Phase one"));
        assert_eq!(args.quoted(2), Some("the subtitle"));
    }

    #[test]
    fn an_empty_argument_line_yields_nothing() {
        let (args, diagnostics) = parse("   ");
        assert!(args.is_empty());
        assert!(diagnostics.is_empty());
        assert_eq!(args.text(0), "");
    }

    #[test]
    fn an_empty_quoted_string_is_still_a_quoted_argument() {
        let (args, _) = parse(r#""""#);
        assert_eq!(args.quoted(0), Some(""));
    }
}

/// The argument grammar round-trips any mix of words and quoted strings.
#[cfg(test)]
mod properties {
    use super::*;
    use proptest::prelude::*;

    #[derive(Debug, Clone)]
    enum Token {
        Word(String),
        Quoted(String),
    }

    fn token() -> impl Strategy<Value = Token> {
        prop_oneof![
            "[a-z0-9#.-]{1,10}".prop_map(Token::Word),
            "[a-zA-Z0-9 ,.]{0,16}".prop_map(Token::Quoted),
        ]
    }

    proptest! {
        #[test]
        fn rendered_tokens_parse_back_to_the_same_values(tokens in prop::collection::vec(token(), 0..8)) {
            let line = tokens
                .iter()
                .map(|t| match t {
                    Token::Word(word) => word.clone(),
                    Token::Quoted(text) => format!("\"{text}\""),
                })
                .collect::<Vec<_>>()
                .join(" ");
            let mut diagnostics = Vec::new();
            let args = Args::parse(&line, 1, &mut diagnostics);

            prop_assert!(diagnostics.is_empty(), "{diagnostics:?}");
            prop_assert_eq!(args.len(), tokens.len());
            for (index, token) in tokens.iter().enumerate() {
                match token {
                    Token::Word(word) => prop_assert_eq!(args.word(index), Some(word.as_str())),
                    Token::Quoted(text) => prop_assert_eq!(args.quoted(index), Some(text.as_str())),
                }
            }
        }

        /// A line with an odd number of quotes is always malformed, wherever the stray
        /// quote sits, and is always reported.
        #[test]
        fn an_odd_number_of_quotes_is_always_reported(line in "[a-z \"]{0,24}") {
            prop_assume!(line.matches('"').count() % 2 == 1);
            let mut diagnostics = Vec::new();
            Args::parse(&line, 1, &mut diagnostics);
            prop_assert!(!diagnostics.is_empty(), "no diagnostic for {line:?}");
        }
    }
}
