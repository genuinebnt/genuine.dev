//! An answer that says a change was made when no tool made one. A small model does this now and then after it has read up on a
//! block, or after its change was refused: it writes "I have turned the section into steps" and stops, and the owner looks for a
//! change that is not there. Or it gives the source of the block it was asked to put into a draft here in the chat. It also ends
//! a longer piece of work with a list of what it did that holds more than it did. The words are read here; the run then asks the
//! model once more (`agent_core::Pattern::UnmadeChange`).

use agent_core::{CallId, EffectClass, Message, Part, Registry, Role, ToolName};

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

/// How many lines of a list in `text` each say that something was put in: "2. **Query**: Added the exact query".
fn listed_as_put_in(text: &str) -> usize {
    text.lines().filter(|line| line_says_put_in(line)).count()
}

/// What adds one thing with one call. A list of what was changed or moved may well tell of one call in several lines.
const PUT_IN: &[&str] = &["added", "inserted", "placed"];

fn line_says_put_in(line: &str) -> bool {
    let line = line.trim_start();
    let unnumbered = line.trim_start_matches(|c: char| c.is_ascii_digit());
    let item = if unnumbered.len() < line.len() {
        unnumbered.strip_prefix(['.', ')'])
    } else {
        line.strip_prefix(['-', '*', '+', '•'])
    };
    let Some(item) = item.and_then(|item| item.strip_prefix(' ')) else {
        return false;
    };
    // The deed may come after the thing's name: "**Query**: Added …".
    let named = item.split_once(':').map(|(_, said)| said);
    [Some(item), named].into_iter().flatten().any(|said| {
        said.to_lowercase()
            .split(|c: char| !c.is_alphanumeric())
            .filter(|word| !word.is_empty())
            .find(|word| !matches!(*word, "i" | "have" | "ve") && !BETWEEN.contains(word))
            .is_some_and(|word| PUT_IN.contains(&word))
    })
}

/// Whether `text` gives the source of one of the site's own blocks (`:::name`) in a code fence. One outside a fence is part of the
/// answer itself: the chat draws it.
fn gives_the_source_of_a_block(text: &str) -> bool {
    let mut in_fence = false;
    text.lines().map(str::trim_start).any(|line| {
        if line.starts_with("```") {
            in_fence = !in_fence;
        }
        in_fence
            && line
                .strip_prefix(":::")
                .is_some_and(|name| name.starts_with(|c: char| c.is_ascii_lowercase()))
    })
}

/// Whether `text`, about to end the run, says a change was made that no tool of this turn made, or gives in the chat the source
/// of a block for the document this turn has read. `messages` are the run's so far. A list of things put in may not be longer than
/// the changes that went through: one the owner refused was not made.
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
    let parts = || this_turn.iter().flat_map(|message| &message.parts);
    let asked_for: Vec<&CallId> = parts()
        .filter_map(|part| match part {
            Part::ToolCall { call } if changes_things(&call.tool) => Some(&call.id),
            _ => None,
        })
        .collect();
    let made = parts()
        .filter(|part| {
            matches!(part, Part::ToolResult { call, is_error: false, .. } if asked_for.contains(&call))
        })
        .count();
    if made == 0 {
        let read_a_document = parts().any(|part| {
            matches!(part, Part::ToolCall { call } if call.tool.as_str().starts_with("docs."))
        });
        return says_it_changed_something(text)
            || read_a_document && gives_the_source_of_a_block(text);
    }
    listed_as_put_in(text) > made
}

#[cfg(test)]
mod tests {
    use super::{gives_the_source_of_a_block, listed_as_put_in, says_it_changed_something};

    #[test]
    fn the_source_of_a_block_is_told_from_a_block_that_is_part_of_the_answer() {
        assert!(gives_the_source_of_a_block(
            "Use this:\n\n```\n:::codebase \"A heap\"\n:::\n```"
        ));
        assert!(!gives_the_source_of_a_block(
            "The `:::codebase` block fits here.\n\n```rust\nfn main() {}\n```\n\n:::callout warn \"Not run\"\nRun it.\n:::"
        ));
    }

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

    #[test]
    fn a_list_counts_the_lines_that_each_say_something_was_put_in() {
        let answer = "I have enriched the draft:\n\n1. **Architecture**: Added a `:::flow` after the opening.\n\
            2. **SQL Query Code Block**: Added the exact query.\n- I've inserted a chart.\n\
            - The chart shows what was added in May.\n- Not added: the timeline.\nAdded nothing else.";

        assert_eq!(listed_as_put_in(answer), 3);
    }
}
