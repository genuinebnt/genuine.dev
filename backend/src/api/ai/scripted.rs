//! A stand-in for the model in tests: it gives set answers in turn and keeps what it was sent.

use std::future::{Ready, ready};
use std::sync::{Arc, Mutex};

use crate::api::ApiError;
use crate::app::ports::AiMessage;

pub type SeenPrompts = Arc<Mutex<Vec<Vec<AiMessage>>>>;

pub fn scripted(
    answers: Vec<&'static str>,
) -> (
    SeenPrompts,
    impl FnMut(Vec<AiMessage>) -> Ready<Result<String, ApiError>>,
) {
    let seen = SeenPrompts::default();
    let log = Arc::clone(&seen);
    let mut answers = answers.into_iter();
    let ask = move |messages: Vec<AiMessage>| {
        log.lock().expect("not poisoned").push(messages);
        ready(Ok(answers.next().unwrap_or_default().to_owned()))
    };
    (seen, ask)
}
