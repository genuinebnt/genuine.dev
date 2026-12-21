use serde_json::Value;

use crate::finding::Fact;

/// Whether `text` is safe to show beside `facts`: every number in it, and every “quoted name”, is one the facts
/// contain. A model's wording that fails this is replaced by the detector's fixed sentence.
pub fn verify(text: &str, facts: &[Fact]) -> bool {
    let mut known_numbers = Vec::new();
    let mut known_strings = Vec::new();
    for fact in facts {
        collect(&fact.value, &mut known_numbers, &mut known_strings);
        numbers_in(&fact.name, &mut known_numbers);
    }
    let mut used = Vec::new();
    numbers_in(text, &mut used);
    if used.iter().any(|number| !known_numbers.contains(number)) {
        return false;
    }
    quoted(text)
        .iter()
        .all(|name| known_strings.iter().any(|known| known == name))
}

fn collect(value: &Value, numbers: &mut Vec<String>, strings: &mut Vec<String>) {
    match value {
        Value::Number(number) => numbers.push(normal(&number.to_string())),
        Value::String(text) => {
            numbers_in(text, numbers);
            strings.push(text.clone());
        }
        Value::Array(items) => items
            .iter()
            .for_each(|item| collect(item, numbers, strings)),
        _ => {}
    }
}

/// Digit runs, with thousands commas and decimal points kept together ("1,820", "3.10").
fn numbers_in(text: &str, out: &mut Vec<String>) {
    let mut current = String::new();
    let chars: Vec<char> = text.chars().collect();
    for (index, ch) in chars.iter().enumerate() {
        let joins = (*ch == ',' || *ch == '.')
            && !current.is_empty()
            && chars.get(index + 1).is_some_and(char::is_ascii_digit);
        if ch.is_ascii_digit() || joins {
            current.push(*ch);
        } else if !current.is_empty() {
            out.push(normal(&std::mem::take(&mut current)));
        }
    }
    if !current.is_empty() {
        out.push(normal(&current));
    }
}

/// "1,820" and "1820" are the same number.
fn normal(number: &str) -> String {
    number.replace(',', "")
}

fn quoted(text: &str) -> Vec<String> {
    let mut names = Vec::new();
    let mut rest = text;
    while let Some(start) = rest.find('“') {
        let after = &rest[start + '“'.len_utf8()..];
        let Some(end) = after.find('”') else { break };
        names.push(after[..end].to_owned());
        rest = &after[end + '”'.len_utf8()..];
    }
    names
}

#[cfg(test)]
mod tests {
    use super::*;

    fn facts() -> Vec<Fact> {
        vec![
            Fact::new("days since update", 41, "now() - updated_at"),
            Fact::new("words", 1820, "body"),
            Fact::new("title", "Raft leader election", "documents.title"),
        ]
    }

    #[test]
    fn accepts_wording_made_only_of_the_facts() {
        assert!(verify(
            "“Raft leader election” has sat 41 days, 1,820 words in.",
            &facts()
        ));
    }

    #[test]
    fn refuses_a_number_the_facts_do_not_contain() {
        assert!(!verify("“Raft leader election” has sat 42 days.", &facts()));
    }

    #[test]
    fn refuses_a_post_the_facts_do_not_name() {
        assert!(!verify("“Gossip protocols” has sat 41 days.", &facts()));
    }

    #[test]
    fn reads_a_decimal_as_one_number() {
        let facts = vec![Fact::new("spent", 3.1, "ai_calls")];
        assert!(verify("$3.1 so far", &facts));
        assert!(!verify("$3.2 so far", &facts));
    }
}
