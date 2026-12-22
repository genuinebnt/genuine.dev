//! A hook that keeps keys the host does not know about out of the conversation and the log (docs/AGENT-PLAN.md §24). The
//! [`Scrubber`](crate::hooks::Scrubber) masks the secrets this host holds; this masks what is a key by its looks alone, in
//! a note, an attached file, a page or the owner's own message: provider and cloud keys with their fixed prefixes, and
//! private key blocks.
//!
//! It masks only shapes that nothing else has, because these conversations are about technical writing. A key that says
//! `EXAMPLE`, as AWS's documented ones do, is left alone, and so is a JWT, which technical writing is likely to explain.

use agent_core::{Message, ToolCall};
use serde_json::Value;

use crate::hooks::{Delivery, Gate, Hook, Prompt, Reply};
use crate::masked;

/// What a key is replaced with. Unlike a word the text might use, so a call that would write it back can be told.
pub const KEY_MASK: &str = "[key hidden]";

/// Text with the keys in it replaced, and how many were.
#[derive(Debug, PartialEq, Eq)]
pub struct Masked {
    /// The text.
    pub text: String,
    /// Keys replaced.
    pub masked: usize,
}

/// Replaces with `mask` every private key block in `text` and every word of it that `is_secret` says is one.
pub fn mask(text: &str, mask: &str, is_secret: impl Fn(&str) -> bool) -> Masked {
    let (text, blocks) = without_private_keys(text, mask);
    let mut out = String::with_capacity(text.len());
    let mut masked = blocks;
    let mut rest = text.as_str();
    while !rest.is_empty() {
        let end = rest.find(|c| !in_word(c)).unwrap_or(rest.len());
        let (word, after) = rest.split_at(end);
        if is_secret(word) {
            out.push_str(mask);
            masked += 1;
        } else {
            out.push_str(word);
        }
        let gap = after.find(in_word).unwrap_or(after.len());
        out.push_str(&after[..gap]);
        rest = &after[gap..];
    }
    Masked { text: out, masked }
}

fn in_word(c: char) -> bool {
    c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.')
}

/// Whether `word` is a key by its prefix and length: AWS, GitHub, OpenAI and Anthropic, Slack, Google.
pub fn is_key(word: &str) -> bool {
    let long = |at: usize| word.len() >= at;
    let body = |from: usize| {
        word.get(from..).is_some_and(|rest| {
            rest.chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-'))
        })
    };
    (word.starts_with("AKIA") || word.starts_with("ASIA"))
        && word.len() == 20
        && word
            .chars()
            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit())
        || ["ghp_", "gho_", "ghs_", "ghu_"]
            .iter()
            .any(|prefix| word.starts_with(prefix) && long(30) && body(4))
        || word.starts_with("github_pat_") && long(40) && body(11)
        || word.starts_with("sk-")
            && long(23)
            && body(3)
            && word.contains(|c: char| c.is_ascii_digit())
        || word.starts_with("xox")
            && long(20)
            && word.as_bytes().get(3).is_some_and(|b| b"abprs".contains(b))
        || word.starts_with("AIza") && word.len() == 39 && body(4)
}

/// Each `-----BEGIN … PRIVATE KEY-----` block replaced, up to its END line. One that never ends stops at the first line
/// that is not key material, so a key cut off halfway does not take the rest of the text with it.
fn without_private_keys(text: &str, mask: &str) -> (String, usize) {
    const END: &str = "-----END ";
    let mut out = String::with_capacity(text.len());
    let mut count = 0;
    let mut inside = false;
    for line in text.split_inclusive('\n') {
        let mut line = line;
        if !inside {
            let Some(start) = private_key_header(line) else {
                out.push_str(line);
                continue;
            };
            out.push_str(&line[..start]);
            out.push_str(mask);
            count += 1;
            inside = true;
            line = &line[start..];
        } else if !line.contains(END) && !is_key_material(line) {
            out.push('\n');
            out.push_str(line);
            inside = false;
            continue;
        }
        if let Some(end) = line.find(END) {
            let after = &line[end + END.len()..];
            out.push_str(after.find("-----").map_or("", |close| &after[close + 5..]));
            inside = false;
        }
    }
    (out, count)
}

fn private_key_header(line: &str) -> Option<usize> {
    let start = line.find("-----BEGIN ")?;
    line[start..].contains("PRIVATE KEY-----").then_some(start)
}

fn is_key_material(line: &str) -> bool {
    let line = line.trim();
    // `Proc-Type: 4,ENCRYPTED` and `DEK-Info: …` head an old encrypted key.
    line.starts_with("Proc-Type:")
        || line.starts_with("DEK-Info:")
        || line
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '/' | '='))
}

/// The hook. It holds no state: the rule is the shape itself.
#[derive(Debug, Default, Clone, Copy)]
pub struct KeyShapes;

fn hidden(text: &str) -> Option<String> {
    let found = mask(text, KEY_MASK, |word| {
        is_key(word) && !word.contains("EXAMPLE")
    });
    (found.masked > 0).then_some(found.text)
}

fn holds_the_mask(value: &Value) -> bool {
    match value {
        Value::String(text) => text.contains(KEY_MASK),
        Value::Array(items) => items.iter().any(holds_the_mask),
        Value::Object(fields) => fields.values().any(holds_the_mask),
        Value::Null | Value::Bool(_) | Value::Number(_) => false,
    }
}

impl Hook for KeyShapes {
    fn name(&self) -> &str {
        "scrub_keys"
    }

    fn before_model(&self, messages: &[Message]) -> Prompt {
        masked::messages(messages, &mut hidden).map_or(Prompt::Send, Prompt::Revise)
    }

    fn after_model(&self, text: &str) -> Reply {
        hidden(text).map_or(Reply::Accept, Reply::Revise)
    }

    /// The model only ever saw the stand-in, so a call holding it would write the stand-in over the owner's text.
    fn before_tool(&self, call: &ToolCall) -> Gate {
        if holds_the_mask(&call.args) {
            Gate::Block(format!(
                "`{KEY_MASK}` stands for a key that was hidden from you; leave that passage as it is"
            ))
        } else {
            Gate::Allow
        }
    }

    fn after_tool(&self, _call: &ToolCall, result: &Value) -> Delivery {
        masked::value(result, &mut hidden).map_or(Delivery::Deliver, Delivery::Revise)
    }
}

#[cfg(test)]
mod tests {
    use agent_core::{CallId, Role, ToolName};
    use serde_json::json;

    use super::*;

    /// One of each format, put together here so no key-shaped text sits in the source.
    fn keys() -> Vec<String> {
        let letters = "abcdefghijklmnopqrstuvwxyz0123456789";
        vec![
            format!("{}{}", "AKIA", "ABCDEFGHIJKLMNO1"),
            format!("{}{letters}", "ghp_"),
            format!("{}{letters}_{letters}", "github_pat_"),
            format!("{}{letters}", "sk-ant-api03-"),
            format!("{}{letters}", "sk-proj-"),
            format!("{}-123456789012-{letters}", "xoxb"),
            format!("{}{}", "AIza", &letters[..35]),
            format!(
                "-----BEGIN {0}-----\nMIIBOgIBAAJBAKj34\n-----END {0}-----",
                "PRIVATE KEY"
            ),
        ]
    }

    fn call(args: Value) -> ToolCall {
        ToolCall {
            id: CallId::new("c1").expect("id"),
            tool: ToolName::new("docs.replace_text").expect("tool"),
            args,
        }
    }

    #[test]
    fn every_known_format_is_hidden_wherever_it_sits_and_the_words_around_it_stay() {
        for key in keys() {
            let text = format!("before {key}, after");
            let shown = "before [key hidden], after";
            assert_eq!(hidden(&text).as_deref(), Some(shown), "{text}");
            assert_eq!(
                KeyShapes.after_tool(&call(json!({})), &json!({"rows": [{"body": text}]})),
                Delivery::Revise(json!({"rows": [{"body": shown}]}))
            );
            assert_eq!(
                KeyShapes.before_model(&[Message::text(Role::User, text)]),
                Prompt::Revise(vec![Message::text(Role::User, shown)])
            );
        }
    }

    #[test]
    fn a_documented_example_a_jwt_and_words_that_start_alike_are_left_alone() {
        // Put together here, so a scan of the source does not take the example for a real token.
        let jwt = [
            "eyJhbGciOiJIUzI1NiJ9",
            "eyJzdWIiOiIxMjMifQ",
            "abcdefghijklmnop",
        ]
        .join(".");
        for text in [
            "AKIAIOSFODNN7EXAMPLE is the key in the AWS docs",
            jwt.as_str(),
            "class=\"sk-loading-spinner-container-large\"",
            "the header is -----BEGIN CERTIFICATE-----",
        ] {
            assert_eq!(hidden(text), None, "{text}");
        }
    }

    #[test]
    fn a_private_key_that_is_cut_off_takes_no_more_of_the_text_than_the_key() {
        let post = format!(
            "Look:\n-----BEGIN RSA {}-----\nMIIBOgIB\nThat was the key.\n",
            "PRIVATE KEY"
        );
        assert_eq!(
            hidden(&post).as_deref(),
            Some("Look:\n[key hidden]\nThat was the key.\n")
        );
    }

    #[test]
    fn a_call_that_would_write_the_stand_in_over_the_owners_text_is_blocked() {
        let writes = call(json!({"edits": [{"new": format!("key = {KEY_MASK}")}]}));
        assert!(
            matches!(KeyShapes.before_tool(&writes), Gate::Block(why) if why.contains("leave that passage"))
        );
        assert_eq!(
            KeyShapes.before_tool(&call(json!({"new": "x"}))),
            Gate::Allow
        );
    }
}
