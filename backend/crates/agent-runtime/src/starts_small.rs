//! A small model that starts an answer and hands it over once, when the work turns out to be large: a program is about to be
//! written, a change came back refused twice, a change is claimed that no tool made, or the small model is not there. From then on
//! the usual model answers to the end of the run, so what a change of model costs (the provider has none of the run in its cache) is
//! paid once.
//!
//! What counts as large is the host's to say ([`LargeWork`]). It is asked about a call before the call is made: the usual model is
//! then asked for the same step in its place.

use std::sync::atomic::{AtomicBool, Ordering};

use agent_core::{CallId, EffectClass, ErrorClass, Message, Part, Role, ToolCall};
use agent_ports::{BoxFuture, ChunkSink, ModelError, ModelPort, ModelRequest, ModelResponse};

use crate::router::Spoken;
use crate::tells_of_an_unmade_change;

/// Whether a call is work for the usual model. The request says what the tool does.
pub type LargeWork = Box<dyn Fn(&ModelRequest, &ToolCall) -> bool + Send + Sync>;

/// How many changes may come back refused before the usual model takes over.
const REFUSED_BEFORE_MOVING: usize = 2;

/// The model that starts, and what both are called, for the client to say which one answered.
pub struct Small<S> {
    /// The one that starts.
    pub model: S,
    /// Its name.
    pub name: String,
    /// The name of the one that takes over.
    pub usual_name: String,
    /// What it is not left to do.
    pub is_large: LargeWork,
}

/// One answer's model: the small one until it moves, the usual one after that. Without a small one it is the usual one and nothing
/// else. It holds whether it has moved, so each run needs its own.
pub struct StartsSmall<S, U> {
    small: Option<Small<S>>,
    usual: U,
    has_started: AtomicBool,
    has_moved: AtomicBool,
}

impl<S: ModelPort, U: ModelPort> StartsSmall<S, U> {
    /// `usual` answers alone when there is no `small`.
    pub fn new(usual: U, small: Option<Small<S>>) -> Self {
        Self {
            small,
            usual,
            has_started: AtomicBool::new(false),
            has_moved: AtomicBool::new(false),
        }
    }

    async fn go_on(
        &self,
        small: &Small<S>,
        request: ModelRequest,
        sink: &mut dyn ChunkSink,
    ) -> Result<ModelResponse, ModelError> {
        if !self.has_moved.swap(true, Ordering::Relaxed) {
            sink.answering(&small.usual_name);
        }
        self.usual.complete(request, sink).await
    }

    async fn answer(
        &self,
        small: &Small<S>,
        request: ModelRequest,
        sink: &mut dyn ChunkSink,
    ) -> Result<ModelResponse, ModelError> {
        // A run that waited for the owner is built again, so what was already asked for is read from the conversation too.
        if self.has_moved.load(Ordering::Relaxed) || is_large_by_now(&request, &small.is_large) {
            return self.go_on(small, request, sink).await;
        }
        if !self.has_started.swap(true, Ordering::Relaxed) {
            sink.answering(&small.name);
        }
        let mut spoken = Spoken::over(sink);
        let first = match small.model.complete(request.clone(), &mut spoken).await {
            Ok(first) => first,
            Err(error) => {
                if spoken.has_spoken()
                    || !the_usual_may_answer(error.class)
                    || !spoken.another_attempt()
                {
                    return Err(error);
                }
                tracing::info!(class = ?error.class, "the small model did not answer; the usual one goes on");
                return self.go_on(small, request, sink).await;
            }
        };
        let is_large = first
            .calls
            .iter()
            .any(|call| (small.is_large)(&request, call));
        if !is_large || !spoken.another_attempt() {
            return Ok(first);
        }
        if spoken.has_spoken() {
            spoken.text("\n\n");
        }
        tracing::info!(
            "the work is large; the usual model does this step in place of the small one"
        );
        match self.go_on(small, request, sink).await {
            Ok(second) => Ok(both(first, second)),
            // What the small one asked for is sound, and the tools check it: better than an answer that ends here.
            Err(error) => {
                tracing::warn!(class = ?error.class, "the usual model did not answer; what the small one asked for stands");
                Ok(first)
            }
        }
    }
}

/// Unlike a chain, a conversation too long for the small model is worth sending on: the usual one mostly holds more.
fn the_usual_may_answer(class: ErrorClass) -> bool {
    class != ErrorClass::Refused
}

/// The second answer, after the words of the first, which the owner has already read. Both were paid for.
fn both(first: ModelResponse, second: ModelResponse) -> ModelResponse {
    let words: Vec<&str> = [first.text.trim_end(), second.text.trim()]
        .into_iter()
        .filter(|words| !words.is_empty())
        .collect();
    ModelResponse {
        text: words.join("\n\n"),
        calls: second.calls,
        usage: first.usage.plus(second.usage),
    }
}

/// Whether what was done since the owner last spoke already is work for the usual model.
fn is_large_by_now(request: &ModelRequest, is_large: &LargeWork) -> bool {
    let since_asked = request
        .messages
        .iter()
        .rposition(|message| message.role == Role::User)
        .map_or(&request.messages[..], |asked| &request.messages[asked..]);
    let proposes = |call: &ToolCall| {
        request
            .tools
            .iter()
            .any(|tool| tool.name == call.tool && tool.effect != EffectClass::Read)
    };
    let mut changes: Vec<&CallId> = Vec::new();
    let mut refused = 0;
    for part in since_asked.iter().flat_map(|message| &message.parts) {
        match part {
            Part::ToolCall { call } if is_large(request, call) => return true,
            Part::ToolCall { call } if proposes(call) => changes.push(&call.id),
            Part::ToolResult {
                call,
                is_error: true,
                ..
            } if changes.contains(&call) => refused += 1,
            _ => {}
        }
    }
    refused >= REFUSED_BEFORE_MOVING || since_asked.last().is_some_and(says_nothing_was_made)
}

fn says_nothing_was_made(message: &Message) -> bool {
    message.role == Role::System
        && message
            .parts
            .iter()
            .any(|part| matches!(part, Part::Text { text, .. } if tells_of_an_unmade_change(text)))
}

impl<S: ModelPort, U: ModelPort> ModelPort for StartsSmall<S, U> {
    fn complete<'a>(
        &'a self,
        request: ModelRequest,
        sink: &'a mut dyn ChunkSink,
    ) -> BoxFuture<'a, Result<ModelResponse, ModelError>> {
        match &self.small {
            Some(small) => Box::pin(self.answer(small, request, sink)),
            None => self.usual.complete(request, sink),
        }
    }
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use std::sync::Arc;

    use agent_core::{Idempotency, Site, ToolDescriptor, ToolName, Usage};
    use agent_testkit::ScriptedModel;
    use serde_json::json;

    use super::*;
    use crate::router::Chain;

    type Step = Result<ModelResponse, ModelError>;

    fn call(id: &str, words: &str) -> ToolCall {
        ToolCall {
            id: CallId::new(id).expect("an id"),
            tool: ToolName::new("docs.replace_text").expect("a name"),
            args: json!({ "replacement": words }),
        }
    }

    fn says(text: &str, calls: Vec<ToolCall>) -> Step {
        Ok(ModelResponse {
            text: text.to_owned(),
            calls,
            usage: Usage {
                output_tokens: 10,
                ..Usage::default()
            },
        })
    }

    fn fails(class: ErrorClass) -> Step {
        Err(ModelError {
            class,
            retry_after_ms: None,
            message: "no".to_owned(),
        })
    }

    struct Pair {
        small: Arc<ScriptedModel>,
        usual: Arc<ScriptedModel>,
        both: StartsSmall<Chain, Chain>,
    }

    /// A program is what the usual model does here.
    fn pair(small: Vec<Step>, usual: Vec<Step>) -> Pair {
        let small = Arc::new(ScriptedModel::new(small));
        let usual = Arc::new(ScriptedModel::new(usual));
        let both = StartsSmall::new(
            Chain::of(vec![usual.clone()]),
            Some(Small {
                model: Chain::of(vec![small.clone()]),
                name: "small".to_owned(),
                usual_name: "usual".to_owned(),
                is_large: Box::new(|_, call| call.args.to_string().contains("fn main")),
            }),
        );
        Pair { small, usual, both }
    }

    fn request(messages: Vec<Message>) -> ModelRequest {
        ModelRequest {
            step: 1,
            messages,
            tools: vec![ToolDescriptor {
                name: ToolName::new("docs.replace_text").expect("a name"),
                description: String::new(),
                input_schema: json!({"type": "object"}),
                effect: EffectClass::Propose,
                site: Site::Server,
                timeout_ms: 1_000,
                output_cap_bytes: 1_000,
                idempotency: Idempotency::Natural,
                requires_owner: true,
                owner_when_tainted: false,
            }],
        }
    }

    fn question() -> Message {
        Message::text(Role::User, "shorten it")
    }

    fn refused(id: &str) -> [Message; 2] {
        [
            Message {
                role: Role::Assistant,
                parts: vec![Part::ToolCall {
                    call: call(id, "words"),
                }],
            },
            Message {
                role: Role::Tool,
                parts: vec![Part::ToolResult {
                    call: CallId::new(id).expect("an id"),
                    content: json!({ "message": "the quote is not in the draft" }),
                    is_error: true,
                    provenance: None,
                }],
            },
        ]
    }

    #[derive(Default)]
    struct Heard {
        text: String,
        models: Vec<String>,
    }

    impl ChunkSink for Heard {
        fn text(&mut self, chunk: &str) {
            self.text.push_str(chunk);
        }
        fn answering(&mut self, model: &str) {
            self.models.push(model.to_owned());
        }
    }

    #[tokio::test]
    async fn small_work_never_reaches_the_usual_model() {
        let pair = pair(
            vec![
                says("", vec![call("1", "fewer words")]),
                says("Done", vec![]),
            ],
            vec![],
        );
        let mut heard = Heard::default();

        for _ in 0..2 {
            pair.both
                .complete(request(vec![question()]), &mut heard)
                .await
                .expect("answers");
        }

        assert!(pair.usual.requests().is_empty());
        assert_eq!(heard.models, ["small"]);
    }

    #[tokio::test]
    async fn a_large_call_is_asked_for_again_and_the_usual_model_stays() {
        let pair = pair(
            vec![says("I move the program.", vec![call("1", "fn main() {}")])],
            vec![
                says("", vec![call("2", "the whole program")]),
                says("Done", vec![]),
            ],
        );
        let mut heard = Heard::default();

        let step = pair
            .both
            .complete(request(vec![question()]), &mut heard)
            .await
            .expect("answers");
        pair.both
            .complete(request(vec![question()]), &mut heard)
            .await
            .expect("answers");

        assert_eq!(step.calls, [call("2", "the whole program")]);
        assert_eq!(step.text, "I move the program.");
        assert_eq!(step.usage.output_tokens, 20, "both were paid for");
        assert_eq!(pair.small.requests().len(), 1);
        assert_eq!(heard.models, ["small", "usual"]);
    }

    #[tokio::test]
    async fn a_change_refused_twice_or_claimed_and_not_made_is_given_to_the_usual_model() {
        let [one, two] = [refused("1"), refused("2")];
        let twice = [vec![question()], one.to_vec(), two.to_vec()].concat();
        let claimed = vec![
            question(),
            Message::text(Role::Assistant, "I have shortened it."),
            Message::text(Role::System, crate::UNMADE_CHANGE),
        ];
        for messages in [twice, claimed] {
            let pair = pair(vec![], vec![says("Done", vec![])]);
            pair.both
                .complete(request(messages), &mut Heard::default())
                .await
                .expect("the usual model answers");
        }

        let once = [vec![question()], refused("1").to_vec()].concat();
        let pair = pair(vec![says("Done", vec![])], vec![]);
        pair.both
            .complete(request(once), &mut Heard::default())
            .await
            .expect("the small model tries again");
    }

    #[tokio::test]
    async fn refusals_of_an_earlier_question_do_not_count() {
        let messages = [
            vec![question()],
            refused("1").to_vec(),
            refused("2").to_vec(),
            vec![question()],
        ]
        .concat();
        let pair = pair(vec![says("Done", vec![])], vec![]);

        pair.both
            .complete(request(messages), &mut Heard::default())
            .await
            .expect("the small model answers");
    }

    #[tokio::test]
    async fn a_small_model_that_is_used_up_or_too_small_hands_over_and_one_that_refuses_does_not() {
        for class in [ErrorClass::RateLimited, ErrorClass::ContextTooLong] {
            let pair = pair(vec![fails(class)], vec![says("Done", vec![])]);
            let answer = pair
                .both
                .complete(request(vec![question()]), &mut Heard::default())
                .await
                .expect("the usual model answers");
            assert_eq!(answer.text, "Done");
        }

        let pair = pair(vec![fails(ErrorClass::Refused)], vec![]);
        pair.both
            .complete(request(vec![question()]), &mut Heard::default())
            .await
            .expect_err("a refusal stands");
    }

    #[tokio::test]
    async fn what_the_small_model_asked_for_stands_when_the_usual_one_is_down() {
        let pair = pair(
            vec![says("", vec![call("1", "fn main() {}")])],
            vec![fails(ErrorClass::Transient)],
        );

        let step = pair
            .both
            .complete(request(vec![question()]), &mut Heard::default())
            .await
            .expect("the small one's step");

        assert_eq!(step.calls, [call("1", "fn main() {}")]);
    }
}
