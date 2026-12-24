//! An answer that says a change was made when no tool was called to make one. A small model does this now and then after it
//! has read up on a block: it writes "I have turned the section into steps" and stops, and the owner looks for a change that
//! is not there. The words are read here; the run then asks the model once more (`agent_core::Pattern::UnmadeChange`).

use agent_core::{EffectClass, Message, Part, Registry, Role, ToolName};

/// What only a tool can have done. Words such as "drafted" and "created" are left out: a list of titles in the answer itself
/// is drafted too.
const DONE_BY_A_TOOL: &[&str] = &[
    "added",
    "applied",
    "changed",
    "converted",
    "deleted",
    "inserted",
    "moved",
    "placed",
    "removed",
    "renamed",
    "replaced",
    "saved",
    "scheduled",
    "turned",
    "updated",
];
/// Words that may stand between "I have" and what was done.
const BETWEEN: &[&str] = &["now", "also", "just", "successfully"];
/// After these the sentence says that nothing was done.
const NOTHING: &[&str] = &["no", "nothing", "none"];

/// Whether `text` says, in the first person, that something was changed.
fn says_it_changed_something(text: &str) -> bool {
    let words: Vec<String> = text
        .to_lowercase()
        .replace('’', "'")
        .split(|c: char| !(c.is_alphanumeric() || c == '\''))
        .filter(|word| !word.is_empty())
        .map(str::to_owned)
        .collect();
    (0..words.len()).any(|at| {
        let after = match (words[at].as_str(), words.get(at + 1).map(String::as_str)) {
            ("i've", _) => at + 1,
            ("i", Some("have")) => at + 2,
            _ => return false,
        };
        let mut said = words
            .iter()
            .skip(after)
            .map(String::as_str)
            .skip_while(|word| BETWEEN.contains(word));
        let (done, what) = (said.next(), said.next());
        match done {
            // "I have proposed changing the section", but not "I have proposed three titles".
            Some("proposed") => what.is_some_and(|word| word.ends_with("ing")),
            Some(done) => {
                DONE_BY_A_TOOL.contains(&done) && !what.is_some_and(|word| NOTHING.contains(&word))
            }
            None => false,
        }
    })
}

/// Whether `text`, about to end the run, says a change was made that no tool of this turn was asked for. `messages` are the
/// run's so far.
pub(crate) fn unmade_change(text: &str, messages: &[Message], registry: &Registry) -> bool {
    let changes_things = |tool: &ToolName| {
        registry
            .get(tool)
            .is_some_and(|tool| tool.effect != EffectClass::Read)
    };
    let this_turn = messages
        .iter()
        .rposition(|message| message.role == Role::User)
        .map_or(messages, |asked| &messages[asked..]);
    let was_asked_for = this_turn
        .iter()
        .flat_map(|message| &message.parts)
        .any(|part| matches!(part, Part::ToolCall { call } if changes_things(&call.tool)));
    !was_asked_for && says_it_changed_something(text)
}

#[cfg(test)]
mod tests {
    use super::says_it_changed_something;

    #[test]
    fn a_change_said_to_be_made_is_told_from_an_answer_that_makes_none() {
        for claim in [
            "I have proposed changing the last section into a `:::steps` block.",
            "Done. I've now added the diagram under the heading.",
            "I’ve replaced the paragraph.",
        ] {
            assert!(says_it_changed_something(claim), "{claim}");
        }
        for answer in [
            "I have proposed three titles below.",
            "I have changed nothing, because the drawing already makes the point.",
            "I have not added it.",
            "The section was updated in May.",
            "I have offered three covers. Pick one from the card.",
        ] {
            assert!(!says_it_changed_something(answer), "{answer}");
        }
    }
}
