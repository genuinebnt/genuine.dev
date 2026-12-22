//! The `interview` pack (docs/AGENT-PLAN.md §68.1 N1): the skill `interview` and `interview.write_section`, the one way a
//! chat interview's draft is written. The tool reads the owner's own messages of the conversation from the database, so
//! the model cannot vouch for a source that was never said, and keeps only what traces to them
//! ([`crate::domain::start_post::assemble_section`], the same rule the Start a post panel uses).

use std::sync::Arc;

use agent_core::{
    EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::threads;
use crate::domain::start_post::{self, DraftBlock, SourceFact};

pub const WRITE_SECTION: &str = "interview.write_section";

/// The skill's name, which the chat's interview mode loads for every turn.
pub const SKILL: &str = "interview";

const MAX_TITLE_CHARS: usize = 80;
const MAX_BLOCKS: usize = 40;
/// How much of one answer the note repeats to the model; the tool always reads the whole of it.
const NOTE_ANSWER_CHARS: usize = 1_000;
const TIMEOUT_MS: u32 = 10_000;
const OUTPUT_CAP_BYTES: u32 = 16 * 1024;

/// The number an answer is cited by: the first message of the conversation is `a1`.
fn answer_id(at: usize) -> String {
    format!("a{}", at + 1)
}

/// What the model is told on every turn of an interview: the skill, and the owner's answers so far as numbered quotes, so
/// they stay word for word however long the conversation grows.
pub fn mode_note(skill: &str, answers: &[String]) -> String {
    let mut note = format!(
        "The owner is in Interview mode: follow this skill. You cannot change anything in this mode. A section exists only as \
         what `interview.write_section` returns: call it every time you show one, also to write one again. An earlier reply \
         that shows a section is its result, not a way to make one.\n\n{skill}\n\n\
         The owner's messages in this conversation so far, as quotes. Cite them by number:\n"
    );
    for (at, answer) in answers.iter().enumerate() {
        let shown: String = answer.chars().take(NOTE_ANSWER_CHARS).collect();
        let cut = if shown.len() < answer.len() {
            " …"
        } else {
            ""
        };
        note.push_str(&format!("[{}] \"{shown}{cut}\"\n", answer_id(at)));
    }
    note
}

#[derive(Deserialize)]
struct SectionArgs {
    title: String,
    blocks: Vec<DraftBlock>,
}

/// The section `args` asks for, written only from `answers`.
fn write(args: Value, answers: &[String]) -> Result<Value, ToolError> {
    let args: SectionArgs =
        serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
    let title = args.title.trim();
    if title.is_empty() || title.chars().count() > MAX_TITLE_CHARS {
        return Err(invalid(format!(
            "a section needs a title of at most {MAX_TITLE_CHARS} characters"
        )));
    }
    if args.blocks.is_empty() || args.blocks.len() > MAX_BLOCKS {
        return Err(invalid(format!("give between 1 and {MAX_BLOCKS} blocks")));
    }
    let said: Vec<&str> = answers.iter().map(String::as_str).collect();
    if let Some(figure) = start_post::unsupported_literals(title, &said).first() {
        return Err(invalid(format!(
            "the title says {figure}, which the owner never said"
        )));
    }
    let ids: Vec<String> = (0..answers.len()).map(answer_id).collect();
    let facts: Vec<SourceFact> = ids
        .iter()
        .zip(&said)
        .map(|(id, quote)| SourceFact {
            id,
            quote,
            file: None,
        })
        .collect();
    let section = start_post::assemble_section(title, args.blocks, &facts);
    Ok(json!({
        "markdown": section.markdown,
        "sources": section.sources,
        "held_back": section.refused,
        "note": "Show the markdown exactly as it is, in a ```markdown block, with no answer numbers or edits of your own. Then say what was held back, and why, so the owner can answer it.",
    }))
}

fn invalid(message: impl Into<String>) -> ToolError {
    ToolError {
        class: ToolErrorClass::InvalidInput,
        message: message.into(),
    }
}

fn failed(error: impl std::fmt::Display) -> ToolError {
    ToolError {
        class: ToolErrorClass::Failed,
        message: error.to_string(),
    }
}

struct WriteSection {
    descriptor: ToolDescriptor,
    pool: PgPool,
}

impl Tool for WriteSection {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let thread = threads::thread_of(&self.pool, context.run.0)
                .await
                .map_err(failed)?
                .ok_or_else(|| invalid("a section is written only inside a conversation"))?;
            let answers = threads::said(&self.pool, thread).await.map_err(failed)?;
            Ok(ToolOutput::content(write(args, &answers)?))
        })
    }
}

/// The pack's tools, ready to register at tier T0.
pub fn tools(pool: &PgPool) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(WriteSection {
        descriptor: ToolDescriptor {
            name: ToolName::new(WRITE_SECTION)?,
            description: "Writes one section of a post from an interview. Every sentence names the numbers of the owner's \
                          messages it comes from (a1 is the first of this conversation). A sentence with no such source, or \
                          with a number, command or name its sources do not have, is held back and left as a `TODO: you` \
                          line. Returns the section's markdown; it writes nothing to any document."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "title": { "type": "string", "description": "The section's heading." },
                    "blocks": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "sentence": { "type": "string", "description": "One sentence, in the owner's words where you can. No answer numbers in the text; they go in `sources`." },
                                "sources": { "type": "array", "items": { "type": "string" }, "description": "The answers it comes from, such as a2." },
                                "code": { "type": "string", "description": "An answer to show as a code block; its text is copied for you." },
                                "todo": { "type": "string", "description": "What the owner still has to say here." }
                            }
                        }
                    }
                },
                "required": ["title", "blocks"]
            }),
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        },
        pool: pool.clone(),
    })])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said() -> Vec<String> {
        vec![
            "Interview me about the leak.".to_owned(),
            "One thread was parked in a syscall holding an old epoch.".to_owned(),
        ]
    }

    #[test]
    fn a_section_keeps_only_what_the_owner_said_and_leaves_the_rest_as_todo() {
        let out = write(
            json!({"title": "Cause", "blocks": [
                {"sentence": "One thread was parked in a syscall.", "sources": ["a2"]},
                {"sentence": "The service ran out of memory at 3am.", "sources": ["a2"]},
                {"sentence": "Nobody noticed for a week.", "sources": ["a7"]}
            ]}),
            &said(),
        )
        .expect("a section");
        let markdown = out["markdown"].as_str().expect("markdown");
        assert!(markdown.contains("One thread was parked in a syscall."));
        assert!(!markdown.contains("3am") && !markdown.contains("a week"));
        assert_eq!(out["held_back"].as_array().map(Vec::len), Some(2));
        assert_eq!(markdown.matches("TODO: you").count(), 2);
    }

    #[test]
    fn a_title_with_a_figure_nobody_said_is_refused() {
        let refused = write(
            json!({"title": "The 40% drop", "blocks": [{"todo": "x"}]}),
            &said(),
        )
        .expect_err("refused");
        assert!(refused.message.contains("40%"), "{}", refused.message);
    }

    #[test]
    fn the_note_numbers_the_answers_as_the_tool_reads_them() {
        let note = mode_note("skill text", &said());
        assert!(note.contains("[a2] \"One thread was parked"), "{note}");
        assert!(note.contains("skill text"));
    }
}
