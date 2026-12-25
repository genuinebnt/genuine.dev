//! Asking a model until its answer can be used.

use std::future::Future;

use crate::app::ports::{AiMessage, Role};

/// The answers asked for before the last one is taken as it is, or given up on.
pub const TRIES: usize = 3;
/// Room for the longest thing one answer writes: a long section with a hand-drawn figure in it, or three layouts of one.
pub const ANSWER_TOKENS: u32 = 8_192;

/// An answer that cannot be used as it stands.
#[derive(Debug, PartialEq, Eq)]
pub struct Refused<T> {
    /// What is wrong with it, in words the model can act on and the owner can read.
    pub why: String,
    /// What the caller makes do with when no better answer comes.
    pub otherwise: Option<T>,
}

impl<T> Refused<T> {
    /// Refused with nothing in it worth keeping.
    pub fn whole(why: impl Into<String>) -> Self {
        Self {
            why: why.into(),
            otherwise: None,
        }
    }
}

/// How a question opens: what the model is told of the work, and what is wanted.
pub fn asked(system: String, user: String) -> Vec<AiMessage> {
    vec![
        AiMessage {
            role: Role::System,
            content: system,
        },
        AiMessage {
            role: Role::User,
            content: user,
        },
    ]
}

/// Asks, judges, and asks again with what was wrong and `again`, which says what to answer this time, up to [`TRIES`] times. The
/// inner error is why the last answer was refused, when it held nothing to make do with; the outer one is the asking itself going
/// wrong, and ends it.
pub async fn rounds<T, E, Answer>(
    mut messages: Vec<AiMessage>,
    again: &str,
    mut ask: impl FnMut(Vec<AiMessage>) -> Answer,
    mut judge: impl FnMut(&str) -> Result<T, Refused<T>>,
) -> Result<Result<T, String>, E>
where
    Answer: Future<Output = Result<String, E>>,
{
    let mut tries = 0;
    loop {
        tries += 1;
        let answer = ask(messages.clone()).await?;
        let refused = match judge(&answer) {
            Ok(good) => return Ok(Ok(good)),
            Err(refused) => refused,
        };
        if tries == TRIES {
            return Ok(refused.otherwise.ok_or(refused.why));
        }
        messages.push(AiMessage {
            role: Role::Assistant,
            content: answer,
        });
        messages.push(AiMessage {
            role: Role::User,
            content: format!("That answer cannot be used:\n{}\n\n{again}", refused.why),
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A model that gives `answers` in turn, and what it was sent each time.
    async fn asked_of(
        answers: &[&str],
        judge: impl FnMut(&str) -> Result<String, Refused<String>>,
    ) -> (Result<String, String>, Vec<Vec<AiMessage>>) {
        let mut seen = Vec::new();
        let mut answers = answers.iter();
        let ask = |messages| {
            seen.push(messages);
            let answer = (*answers.next().expect("one more answer")).to_owned();
            async move { Ok::<_, ()>(answer) }
        };
        let end = rounds(asked("rules".into(), "write".into()), "Again.", ask, judge)
            .await
            .expect("the asking works");
        (end, seen)
    }

    fn only_good(answer: &str) -> Result<String, Refused<String>> {
        match answer {
            "good" => Ok(answer.to_owned()),
            _ => Err(Refused::whole(format!("“{answer}” is not good"))),
        }
    }

    #[tokio::test]
    async fn a_refused_answer_is_asked_for_again_with_the_reason_after_it() {
        let (end, seen) = asked_of(&["bad", "good"], only_good).await;

        assert_eq!(end.as_deref(), Ok("good"));
        let words: Vec<&str> = seen[1].iter().map(|m| m.content.as_str()).collect();
        assert_eq!(
            words,
            [
                "rules",
                "write",
                "bad",
                "That answer cannot be used:\n“bad” is not good\n\nAgain."
            ]
        );
        assert_eq!(seen[1][2].role, Role::Assistant);
    }

    #[tokio::test]
    async fn after_the_last_try_what_can_be_kept_is_kept_and_otherwise_the_reason_is_told() {
        let (end, seen) = asked_of(&["a", "b", "c"], only_good).await;
        assert_eq!(end, Err("“c” is not good".to_owned()));
        assert_eq!(seen.len(), TRIES);

        let (end, _) = asked_of(&["a", "b", "c"], |answer| {
            Err(Refused {
                why: "no".to_owned(),
                otherwise: Some(format!("the best of {answer}")),
            })
        })
        .await;
        assert_eq!(end.as_deref(), Ok("the best of c"));
    }
}
