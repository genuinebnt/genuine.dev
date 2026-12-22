//! A hook that keeps payment card numbers out of the model's conversation and the run's log (plan §59 R11).
//!
//! A number counts as a card when its digits pass the Luhn check, its length fits a known issuer and it starts with that
//! issuer's prefix: that is masked. A grouped number (`1234 5678 9012 3456`) that passes Luhn but has no known issuer
//! is only a warning, because it is probably an id; plain digit runs without an issuer are left alone, since a
//! thirteen-digit timestamp passes Luhn one time in ten.

#[cfg(test)]
use agent_core::Role;
use agent_core::{Message, Part, ToolCall};
use serde_json::Value;

use crate::hooks::{Delivery, Hook, Prompt, Reply};

/// What a masked card number is replaced with.
pub const CARD_MASK: &str = "[card]";

const MIN_DIGITS: usize = 13;
const MAX_DIGITS: usize = 19;

/// The scrubber for card numbers. It holds no state: the rule is the number itself.
#[derive(Debug, Default, Clone, Copy)]
pub struct CardScrubber;

/// What looking through some text found.
#[derive(Debug, PartialEq, Eq)]
pub struct Scan {
    /// The text with every card number masked.
    pub masked: String,
    /// Card numbers masked.
    pub cards: usize,
    /// Luhn-valid grouped numbers with no known issuer, left as they are.
    pub maybe: usize,
}

/// Looks through `text` for card numbers.
pub fn scan(text: &str) -> Scan {
    let mut masked = String::with_capacity(text.len());
    let (mut cards, mut maybe) = (0, 0);
    let mut copied_to = 0;
    for run in digit_runs(text) {
        if !luhn_valid(&run.digits) {
            continue;
        }
        if has_issuer(&run.digits) {
            masked.push_str(&text[copied_to..run.start]);
            masked.push_str(CARD_MASK);
            copied_to = run.end;
            cards += 1;
        } else if run.grouped {
            maybe += 1;
        }
    }
    masked.push_str(&text[copied_to..]);
    Scan {
        masked,
        cards,
        maybe,
    }
}

struct Run {
    start: usize,
    end: usize,
    digits: Vec<u8>,
    grouped: bool,
}

/// Runs of 13 to 19 digits that read like one number: unbroken, or in groups the way cards print them. A run is found
/// inside a longer chain of digit groups too, so a date written just before a card does not hide it.
fn digit_runs(text: &str) -> Vec<Run> {
    let bytes = text.as_bytes();
    let mut runs = Vec::new();
    let mut at = 0;
    while at < bytes.len() {
        if !bytes[at].is_ascii_digit() {
            at += 1;
            continue;
        }
        // One chain: digit groups joined by a single space or dash.
        let mut groups: Vec<(usize, usize)> = Vec::new();
        loop {
            let start = at;
            while at < bytes.len() && bytes[at].is_ascii_digit() {
                at += 1;
            }
            groups.push((start, at));
            let joins = at + 1 < bytes.len()
                && matches!(bytes[at], b' ' | b'-')
                && bytes[at + 1].is_ascii_digit();
            if !joins {
                break;
            }
            at += 1;
        }
        runs.extend(card_shaped_windows(text, &groups));
    }
    runs
}

/// The longest windows of consecutive groups that print like a card number, left to right without overlap.
fn card_shaped_windows(text: &str, groups: &[(usize, usize)]) -> Vec<Run> {
    let lengths: Vec<usize> = groups.iter().map(|(start, end)| end - start).collect();
    let mut runs = Vec::new();
    let mut first = 0;
    while first < groups.len() {
        let found = (first + 1..=groups.len()).rev().find(|&last| {
            let window = &lengths[first..last];
            let total: usize = window.iter().sum();
            let printed_like_a_card = window.len() == 1
                || window[..window.len() - 1].iter().all(|&len| len == 4)
                || window == [4, 6, 5];
            (MIN_DIGITS..=MAX_DIGITS).contains(&total) && printed_like_a_card
        });
        let Some(last) = found else {
            first += 1;
            continue;
        };
        let (start, end) = (groups[first].0, groups[last - 1].1);
        let digits = text[start..end]
            .bytes()
            .filter(u8::is_ascii_digit)
            .map(|digit| digit - b'0')
            .collect();
        runs.push(Run {
            start,
            end,
            digits,
            grouped: last - first > 1,
        });
        first = last;
    }
    runs
}

fn luhn_valid(digits: &[u8]) -> bool {
    let sum: u32 = digits
        .iter()
        .rev()
        .enumerate()
        .map(|(position, &digit)| {
            let digit = u32::from(digit);
            if position % 2 == 1 {
                let doubled = digit * 2;
                if doubled > 9 { doubled - 9 } else { doubled }
            } else {
                digit
            }
        })
        .sum();
    sum.is_multiple_of(10)
}

/// Whether the length and the leading digits fit a card network (Visa, Mastercard, American Express, Discover, JCB).
fn has_issuer(digits: &[u8]) -> bool {
    let prefix = |count: usize| {
        digits
            .iter()
            .take(count)
            .fold(0_u32, |value, &digit| value * 10 + u32::from(digit))
    };
    let length = digits.len();
    match digits.first() {
        Some(4) => matches!(length, 13 | 16 | 19),
        Some(5) => length == 16 && (51..=55).contains(&prefix(2)),
        Some(2) => length == 16 && (2221..=2720).contains(&prefix(4)),
        Some(3) => {
            (length == 15 && matches!(prefix(2), 34 | 37))
                || (length == 16 && (3528..=3589).contains(&prefix(4)))
        }
        Some(6) => {
            length == 16
                && (prefix(4) == 6011 || prefix(2) == 65 || (644..=649).contains(&prefix(3)))
        }
        _ => false,
    }
}

/// Masks card numbers in every string of a JSON value; `None` when there was nothing to change.
fn masked_value(value: &Value, maybe: &mut usize) -> Option<Value> {
    match value {
        Value::String(text) => {
            let found = scan(text);
            *maybe += found.maybe;
            (found.cards > 0).then_some(Value::String(found.masked))
        }
        Value::Array(items) => {
            let changed: Vec<Option<Value>> =
                items.iter().map(|item| masked_value(item, maybe)).collect();
            changed.iter().any(Option::is_some).then(|| {
                Value::Array(
                    changed
                        .into_iter()
                        .zip(items)
                        .map(|(new, old)| new.unwrap_or_else(|| old.clone()))
                        .collect(),
                )
            })
        }
        Value::Object(map) => {
            let changed: Vec<Option<Value>> =
                map.values().map(|item| masked_value(item, maybe)).collect();
            changed.iter().any(Option::is_some).then(|| {
                Value::Object(
                    map.iter()
                        .zip(changed)
                        .map(|((key, old), new)| (key.clone(), new.unwrap_or_else(|| old.clone())))
                        .collect(),
                )
            })
        }
        _ => None,
    }
}

impl Hook for CardScrubber {
    fn name(&self) -> &str {
        "scrub_cards"
    }

    fn before_model(&self, messages: &[Message]) -> Prompt {
        let mut maybe = 0;
        let mut any = false;
        let rewritten: Vec<Message> = messages
            .iter()
            .map(|message| Message {
                role: message.role,
                parts: message
                    .parts
                    .iter()
                    .map(|part| match part {
                        Part::Text { text, provenance } => {
                            let found = scan(text);
                            any |= found.cards > 0;
                            Part::Text {
                                text: found.masked,
                                provenance: *provenance,
                            }
                        }
                        Part::ToolResult {
                            call,
                            content,
                            is_error,
                            provenance,
                        } => {
                            let new = masked_value(content, &mut maybe);
                            any |= new.is_some();
                            Part::ToolResult {
                                call: call.clone(),
                                content: new.unwrap_or_else(|| content.clone()),
                                is_error: *is_error,
                                provenance: *provenance,
                            }
                        }
                        Part::File { .. } => part.clone(),
                        Part::ToolCall { call } => {
                            let new = masked_value(&call.args, &mut maybe);
                            any |= new.is_some();
                            Part::ToolCall {
                                call: ToolCall {
                                    args: new.unwrap_or_else(|| call.args.clone()),
                                    ..call.clone()
                                },
                            }
                        }
                    })
                    .collect(),
            })
            .collect();
        if any {
            Prompt::Revise(rewritten)
        } else {
            Prompt::Send
        }
    }

    fn after_model(&self, text: &str) -> Reply {
        let found = scan(text);
        if found.cards > 0 {
            Reply::Revise(found.masked)
        } else {
            Reply::Accept
        }
    }

    fn after_tool(&self, _call: &ToolCall, result: &Value) -> Delivery {
        let mut maybe = 0;
        match masked_value(result, &mut maybe) {
            Some(revised) => Delivery::Revise(revised),
            None if maybe > 0 => Delivery::Warn(format!(
                "{maybe} number(s) in the result look like a card number but no known issuer fits"
            )),
            None => Delivery::Deliver,
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    const VISA: &str = "4111111111111111";

    #[test]
    fn a_visa_test_number_is_masked_whether_unbroken_or_grouped() {
        assert_eq!(scan(&format!("pay {VISA} now")).masked, "pay [card] now");
        assert_eq!(scan("pay 4111 1111 1111 1111.").masked, "pay [card].");
        assert_eq!(scan("pay 4111-1111-1111-1111").cards, 1);
    }

    #[test]
    fn american_express_prints_in_four_six_five() {
        assert_eq!(scan("card 3782 822463 10005 ok").masked, "card [card] ok");
    }

    #[test]
    fn a_long_number_that_fails_luhn_is_left_alone() {
        let found = scan("order 4111111111111112");
        assert_eq!(found.cards, 0);
        assert_eq!(found.masked, "order 4111111111111112");
    }

    #[test]
    fn a_thirteen_digit_timestamp_is_never_a_card_even_when_it_passes_luhn() {
        // 1000000000009 passes Luhn and has thirteen digits, but no issuer starts with 1.
        assert!(luhn_valid(&[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9]));
        let found = scan("at 1000000000009");
        assert_eq!((found.cards, found.maybe), (0, 0));
    }

    #[test]
    fn a_grouped_luhn_number_with_no_issuer_is_only_a_maybe() {
        let found = scan("ref 1000 0000 0000 0008 end");
        assert_eq!((found.cards, found.maybe), (0, 1));
        assert_eq!(found.masked, "ref 1000 0000 0000 0008 end");
    }

    #[test]
    fn digits_split_into_odd_groups_do_not_join_into_a_card() {
        assert_eq!(scan("2026 12 21 4111111111111111 x").cards, 1);
        assert_eq!(scan("4111 111 1111 111111").cards, 0);
        assert_eq!(
            scan("on 2026-12-21 4111 1111 1111 1111").masked,
            "on 2026-12-21 [card]"
        );
    }

    #[test]
    fn a_result_with_a_card_deep_inside_is_revised_and_a_clean_one_is_delivered() {
        let hook = CardScrubber;
        let call = ToolCall {
            id: agent_core::CallId::new("c1").expect("id"),
            tool: agent_core::ToolName::new("read_note").expect("name"),
            args: json!({}),
        };
        let dirty = json!({"notes": [{"body": format!("my card {VISA}")}], "n": 4});
        assert_eq!(
            hook.after_tool(&call, &dirty),
            Delivery::Revise(json!({"notes": [{"body": "my card [card]"}], "n": 4}))
        );
        assert_eq!(
            hook.after_tool(&call, &json!({"body": "nothing here"})),
            Delivery::Deliver
        );
        assert!(matches!(
            hook.after_tool(&call, &json!({"ref": "1000 0000 0000 0008"})),
            Delivery::Warn(_)
        ));
    }

    #[test]
    fn a_card_the_owner_types_is_masked_before_the_provider_sees_the_conversation() {
        let hook = CardScrubber;
        let messages = vec![Message::text(Role::User, format!("charge {VISA}"))];
        let Prompt::Revise(revised) = hook.before_model(&messages) else {
            panic!("the card should have been masked");
        };
        assert_eq!(revised, vec![Message::text(Role::User, "charge [card]")]);
    }
}
