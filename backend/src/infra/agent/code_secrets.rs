//! Masks what looks like a secret in a snippet before it leaves the server (docs/AGENT-PLAN.md §61 `asm.view`).
//!
//! It is a net with big holes, not a guarantee: it catches the shapes that identify themselves (private key blocks,
//! provider key prefixes, JWTs, card numbers) and quoted values assigned to a name that says what it is (`api_key`,
//! `password`). It cannot know that an ordinary string is a secret, so the tool also tells the owner how many things it masked
//! and that nothing else was checked. Masking changes the source, never the owner's draft.

use agent_runtime::{card_scrub, key_shapes};

const MASK: &str = "[secret]";
/// Names that say a quoted value after them is a credential.
const SECRET_NAMES: [&str; 8] = [
    "secret",
    "token",
    "password",
    "passwd",
    "api_key",
    "apikey",
    "private_key",
    "auth",
];
/// A quoted value shorter than this is a word, not a credential.
const MIN_VALUE_CHARS: usize = 8;

/// The snippet with secrets masked, and how many were.
#[derive(Debug, PartialEq, Eq)]
pub struct Scrubbed {
    pub text: String,
    pub masked: usize,
}

pub fn scrub(code: &str) -> Scrubbed {
    let keys = key_shapes::mask(code, MASK, |token| {
        key_shapes::is_key(token) || is_signed_token(token)
    });
    let cards = card_scrub::scan(&keys.text);
    let mut masked = keys.masked + cards.cards;
    let text = cards
        .masked
        .split_inclusive('\n')
        .map(|line| {
            let (line, count) = mask_assigned_value(line);
            masked += count;
            line
        })
        .collect();
    Scrubbed { text, masked }
}

/// A JWT. Only this tool masks it: everywhere else one is as likely to be the example a post explains.
fn is_signed_token(token: &str) -> bool {
    token.starts_with("eyJ") && token.matches('.').count() == 2 && token.len() >= 30
}

/// `name = "value"` or `name: "value"` (also `"name": "value"` and a typed `name: &str = "value"`) where the name says
/// what the value is: the quoted value is masked.
fn mask_assigned_value(line: &str) -> (String, usize) {
    let lower = line.to_ascii_lowercase();
    for name in SECRET_NAMES {
        let Some(at) = lower.find(name) else { continue };
        let mut after = at + name.len();
        // The rest of a longer name (`api_key_prod`) and the closing quote of a JSON key.
        after += line[after..]
            .find(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))
            .unwrap_or(line.len() - after);
        if line[after..].starts_with(['"', '\'']) {
            after += 1;
        }
        let Some(open) = line[after..].find(['"', '\'']).map(|i| after + i) else {
            continue;
        };
        let between = &line[after..open];
        let Some(separator) = between.rfind(['=', ':']) else {
            continue;
        };
        let typed_or_plain = between
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || " _:=&<>(),".contains(c));
        let only_space_after = between[separator + 1..]
            .chars()
            .all(|c| matches!(c, ' ' | '&' | '(' | '<'));
        if !typed_or_plain || !only_space_after {
            continue;
        }
        let quote = line.as_bytes()[open] as char;
        let Some(len) = line[open + 1..].find(quote) else {
            continue;
        };
        if line[open + 1..open + 1 + len].chars().count() >= MIN_VALUE_CHARS {
            let mut masked = String::with_capacity(line.len());
            masked.push_str(&line[..open + 1]);
            masked.push_str(MASK);
            masked.push_str(&line[open + 1 + len..]);
            return (masked, 1);
        }
    }
    (line.to_owned(), 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn provider_keys_jwts_and_private_key_blocks_are_masked_and_plain_code_is_not() {
        let code = "const AWS: &str = \"AKIAIOSFODNN7EXAMPLE\";\nlet gh = \"ghp_abcdefghijklmnopqrstuvwxyz0123456789\";\n\
                    let jwt = \"eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop\";\n\
                    -----BEGIN RSA PRIVATE KEY-----\nMIIBOgIBAAJBAKj34GkxFhD90vcNLYLInFEX6Ppy1tPf9Cnzj4p4WGeKLs1Pt8Qu\n-----END RSA PRIVATE KEY-----\n\
                    fn add(a: u32, b: u32) -> u32 { a + b }\n";
        let scrubbed = scrub(code);
        assert_eq!(scrubbed.masked, 4);
        for leaked in ["AKIAIOSFODNN7EXAMPLE", "ghp_abcdef", "eyJhbGci", "MIIBOgIB"] {
            assert!(
                !scrubbed.text.contains(leaked),
                "{leaked} leaked: {}",
                scrubbed.text
            );
        }
        assert!(
            scrubbed
                .text
                .contains("fn add(a: u32, b: u32) -> u32 { a + b }")
        );
    }

    #[test]
    fn a_long_quoted_value_after_a_secret_name_is_masked_but_a_short_one_or_another_name_is_not() {
        let scrubbed = scrub(
            "let api_key = \"correct-horse-battery\";\nlet token_kind = \"short\";\nlet label = \"correct-horse-battery\";\n",
        );
        assert_eq!(scrubbed.masked, 1);
        assert!(scrubbed.text.contains("api_key = \"[secret]\""));
        assert!(scrubbed.text.contains("token_kind = \"short\""));
        assert!(scrubbed.text.contains("label = \"correct-horse-battery\""));
    }

    #[test]
    fn json_keys_typed_declarations_and_unrelated_commas_are_told_apart() {
        let json = scrub("{\"password\": \"hunter2hunter2\"}");
        assert_eq!(json.masked, 1);
        let typed = scrub("const SECRET: &str = \"hunter2hunter2\";");
        assert_eq!(typed.masked, 1);
        let unrelated = scrub("let token_count: 3, \"a long label here\";");
        assert_eq!(unrelated.masked, 0);
    }

    #[test]
    fn a_card_number_is_masked_by_the_card_scrubber() {
        let scrubbed = scrub("let card = \"4111 1111 1111 1111\";");
        assert_eq!(scrubbed.masked, 1);
        assert!(scrubbed.text.contains("[card]"));
    }
}
