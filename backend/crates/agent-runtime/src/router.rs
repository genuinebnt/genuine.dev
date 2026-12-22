//! Which model answers: a host names its models by route, an agent names the route it wants, and a model that is
//! unavailable hands over to the next one in the agent's list (plan §62 A5).
//!
//! The agent's spec says `route: {primary, fallback}` and the host says what each name means. A run's runtime is given
//! one [`Chain`], built from the agent's route, so the driver still sees a single [`ModelPort`].

use std::collections::BTreeMap;
use std::sync::Arc;

use agent_core::{Effect, ErrorClass, Message, Part, Role};
use agent_ports::{BoxFuture, ChunkSink, ModelError, ModelPort, ModelRequest, ModelResponse};
use serde_json::Value;

use agent_core::CallId;

/// The models a host offers, by the route name contracts use.
#[derive(Default, Clone)]
pub struct Models {
    by_route: BTreeMap<String, Arc<dyn ModelPort>>,
}

impl Models {
    /// No models yet.
    pub fn new() -> Self {
        Self::default()
    }

    /// Adds the model a route name stands for.
    #[must_use]
    pub fn with(mut self, route: impl Into<String>, model: Arc<dyn ModelPort>) -> Self {
        self.by_route.insert(route.into(), model);
        self
    }

    /// The model a route name stands for.
    pub fn get(&self, route: &str) -> Option<Arc<dyn ModelPort>> {
        self.by_route.get(route).cloned()
    }

    /// The route names this host offers.
    pub fn names(&self) -> impl Iterator<Item = &str> {
        self.by_route.keys().map(String::as_str)
    }

    /// The models an agent's route lists, first choice first, as one model that moves on to the next when one is
    /// unavailable. Names the host does not offer are an error, so a typo in a contract stops the load instead of
    /// showing up as a run that cannot start.
    pub fn chain(&self, primary: &str, fallback: &[String]) -> Result<Chain, UnknownRoute> {
        let links = std::iter::once(primary)
            .chain(fallback.iter().map(String::as_str))
            .map(|name| {
                self.by_route
                    .get(name)
                    .cloned()
                    .ok_or_else(|| UnknownRoute(name.to_owned()))
            })
            .collect::<Result<Vec<_>, _>>()?;
        Ok(Chain { links })
    }
}

/// A route the host has no model for.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("this host has no model for the route `{0}`")]
pub struct UnknownRoute(pub String);

/// An ordered list of models that act as one: the first answers, and when it is unavailable the next is asked instead.
pub struct Chain {
    links: Vec<Arc<dyn ModelPort>>,
}

impl Chain {
    /// A chain from models in order of preference. An empty list is a chain that always fails.
    pub fn of(links: Vec<Arc<dyn ModelPort>>) -> Self {
        Self { links }
    }
}

/// A chain that asks a stronger one for a step when the verifier has just turned the run's proposals back twice in a row, and
/// goes back to the usual one as soon as anything else happens (plan §16, §18, §69: "escalate one tier when the verifier fails
/// twice"). The verdict is read from the tool results the verifier left in the conversation. With no stronger chain it is the
/// usual one and nothing else.
pub struct Escalating {
    usual: Chain,
    stronger: Option<Chain>,
    after: usize,
}

impl Escalating {
    /// `usual` answers, except when the last `after` tool results in a row were proposals the verifier turned back and a
    /// `stronger` chain exists.
    pub fn new(usual: Chain, stronger: Option<Chain>, after: usize) -> Self {
        Self {
            usual,
            stronger,
            after,
        }
    }
}

/// How many tool results at the end of the conversation are proposals the verifier turned back, with no other result between them.
fn trailing_turned_back(messages: &[Message]) -> usize {
    let mut failures = 0;
    for message in messages.iter().rev() {
        match message.role {
            Role::Tool => {
                for part in message.parts.iter().rev() {
                    match part {
                        Part::ToolResult {
                            is_error: true,
                            content,
                            ..
                        } if content["message"]
                            .as_str()
                            .is_some_and(|text| text.starts_with(agent_core::REJECTED_PREFIX)) =>
                        {
                            failures += 1;
                        }
                        Part::ToolResult { .. } => return failures,
                        _ => {}
                    }
                }
            }
            // The model's own request for the calls that failed sits between two rounds of results.
            Role::Assistant => {}
            Role::User | Role::System => return failures,
        }
    }
    failures
}

impl ModelPort for Escalating {
    fn complete<'a>(
        &'a self,
        request: ModelRequest,
        sink: &'a mut dyn ChunkSink,
    ) -> BoxFuture<'a, Result<ModelResponse, ModelError>> {
        let stronger = self
            .stronger
            .as_ref()
            .filter(|_| trailing_turned_back(&request.messages) >= self.after);
        if stronger.is_some() {
            tracing::info!(
                "the check turned two proposals back in a row; asking the next size up for this step"
            );
        }
        stronger.unwrap_or(&self.usual).complete(request, sink)
    }
}

/// Whether another model could do better after this failure. A provider that is down, slow to answer, refusing the key or
/// failing for no known reason may not be the next one's problem; a request too long for one model, or refused as a
/// request, would fail the same way anywhere, and trying again elsewhere would only repeat the cost.
fn another_model_may_answer(class: ErrorClass) -> bool {
    matches!(
        class,
        ErrorClass::Transient | ErrorClass::RateLimited | ErrorClass::Auth | ErrorClass::Unknown
    )
}

/// Passes everything on and notes whether any text went out: a model that failed after speaking cannot be replaced
/// without the client reading the answer twice.
struct Spoken<'a> {
    inner: &'a mut dyn ChunkSink,
    spoke: bool,
}

impl ChunkSink for Spoken<'_> {
    fn text(&mut self, chunk: &str) {
        self.spoke = true;
        self.inner.text(chunk);
    }

    fn effect(&mut self, effect: &Effect) {
        self.inner.effect(effect);
    }

    fn progress(&mut self, call: &CallId, note: &str, done: Option<u32>, total: Option<u32>) {
        self.inner.progress(call, note, done, total);
    }

    fn partial(&mut self, call: &CallId, content: &Value) {
        self.inner.partial(call, content);
    }

    fn tool_done(&mut self, call: &CallId, ok: bool, ms: u64) {
        self.inner.tool_done(call, ok, ms);
    }

    fn heartbeat(
        &mut self,
        call: &CallId,
        note: Option<&str>,
        done: Option<u32>,
        total: Option<u32>,
    ) {
        self.inner.heartbeat(call, note, done, total);
    }
}

impl ModelPort for Chain {
    fn complete<'a>(
        &'a self,
        request: ModelRequest,
        sink: &'a mut dyn ChunkSink,
    ) -> BoxFuture<'a, Result<ModelResponse, ModelError>> {
        Box::pin(async move {
            let mut last = ModelError {
                class: ErrorClass::Unknown,
                retry_after_ms: None,
                message: "no model is configured for this route".to_owned(),
            };
            let mut spoken = Spoken {
                inner: sink,
                spoke: false,
            };
            for (position, model) in self.links.iter().enumerate() {
                match model.complete(request.clone(), &mut spoken).await {
                    Ok(response) => return Ok(response),
                    Err(error) => {
                        let can_move_on = another_model_may_answer(error.class) && !spoken.spoke;
                        if can_move_on && position + 1 < self.links.len() {
                            tracing::warn!(class = ?error.class, position, "a model was unavailable; asking the next one on the route");
                            last = error;
                            continue;
                        }
                        return Err(error);
                    }
                }
            }
            Err(last)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use agent_core::{Message, Role, Usage};
    use agent_ports::NullSink;
    use agent_testkit::ScriptedModel;

    fn request() -> ModelRequest {
        ModelRequest {
            step: 0,
            messages: vec![Message::text(Role::User, "hi")],
            tools: vec![],
        }
    }

    fn answer(text: &str) -> Result<ModelResponse, ModelError> {
        Ok(ModelResponse {
            text: text.to_owned(),
            calls: vec![],
            usage: Usage::default(),
        })
    }

    fn fault(class: ErrorClass) -> Result<ModelResponse, ModelError> {
        Err(ModelError {
            class,
            retry_after_ms: None,
            message: "down".to_owned(),
        })
    }

    fn model(script: Vec<Result<ModelResponse, ModelError>>) -> Arc<ScriptedModel> {
        Arc::new(ScriptedModel::new(script))
    }

    /// A model that says something and then fails, as a provider that drops the connection mid-answer does.
    struct SpeaksThenFails;

    impl ModelPort for SpeaksThenFails {
        fn complete<'a>(
            &'a self,
            _request: ModelRequest,
            sink: &'a mut dyn ChunkSink,
        ) -> BoxFuture<'a, Result<ModelResponse, ModelError>> {
            Box::pin(async move {
                sink.text("Half an ans");
                fault(ErrorClass::Transient)
            })
        }
    }

    #[tokio::test]
    async fn the_next_model_answers_when_the_first_is_unavailable() {
        let fast = model(vec![fault(ErrorClass::Transient)]);
        let main = model(vec![answer("from main")]);
        let models = Models::new()
            .with("fast", fast.clone())
            .with("balanced", main.clone());

        let chain = models
            .chain("fast", &["balanced".to_owned()])
            .expect("chain");
        let reply = chain
            .complete(request(), &mut NullSink)
            .await
            .expect("answered");

        assert_eq!(reply.text, "from main");
        assert_eq!((fast.requests().len(), main.requests().len()), (1, 1));
    }

    #[tokio::test]
    async fn a_model_that_already_spoke_is_not_replaced_so_the_reader_never_sees_two_answers() {
        let main = model(vec![answer("from main")]);
        let models = Models::new()
            .with("fast", Arc::new(SpeaksThenFails))
            .with("balanced", main.clone());

        let chain = models
            .chain("fast", &["balanced".to_owned()])
            .expect("chain");
        let outcome = chain.complete(request(), &mut NullSink).await;

        assert_eq!(outcome.expect_err("failed").class, ErrorClass::Transient);
        assert!(
            main.requests().is_empty(),
            "the second model must not be asked"
        );
    }

    #[tokio::test]
    async fn a_request_one_model_refuses_or_cannot_fit_is_not_sent_to_the_next() {
        for class in [ErrorClass::Refused, ErrorClass::ContextTooLong] {
            let main = model(vec![answer("from main")]);
            let models = Models::new()
                .with("fast", model(vec![fault(class)]))
                .with("balanced", main.clone());

            let chain = models
                .chain("fast", &["balanced".to_owned()])
                .expect("chain");
            let outcome = chain.complete(request(), &mut NullSink).await;

            assert_eq!(outcome.expect_err("failed").class, class);
            assert!(main.requests().is_empty());
        }
    }

    #[tokio::test]
    async fn when_every_model_is_unavailable_the_last_failure_is_what_the_run_sees() {
        let models = Models::new()
            .with("fast", model(vec![fault(ErrorClass::Transient)]))
            .with("balanced", model(vec![fault(ErrorClass::RateLimited)]));

        let chain = models
            .chain("fast", &["balanced".to_owned()])
            .expect("chain");

        assert_eq!(
            chain
                .complete(request(), &mut NullSink)
                .await
                .expect_err("failed")
                .class,
            ErrorClass::RateLimited
        );
    }

    #[test]
    fn a_route_the_host_has_no_model_for_is_named_in_the_error() {
        let models = Models::new().with("fast", model(vec![]));

        let error = models
            .chain("fast", &["balnced".to_owned()])
            .err()
            .expect("unknown route");

        assert_eq!(error, UnknownRoute("balnced".to_owned()));
    }

    /// A round of results: `true` is a proposal the verifier turned back, `false` a call that worked.
    fn tool_results(errors: &[bool]) -> Message {
        Message {
            role: Role::Tool,
            parts: errors
                .iter()
                .enumerate()
                .map(|(n, is_error)| Part::ToolResult {
                    call: agent_core::CallId::new(format!("c{n}")).expect("id"),
                    content: if *is_error {
                        serde_json::json!({ "message": agent_core::rejection_message(&[]) })
                    } else {
                        serde_json::json!({})
                    },
                    is_error: *is_error,
                    provenance: None,
                })
                .collect(),
        }
    }

    fn asked() -> Message {
        Message::text(Role::Assistant, "calling a tool")
    }

    #[test]
    fn turned_back_proposals_count_only_back_to_the_last_result_that_was_not_one() {
        let messages = [
            Message::text(Role::User, "go"),
            asked(),
            tool_results(&[true]),
            asked(),
            tool_results(&[false]),
            asked(),
            tool_results(&[true]),
            asked(),
            tool_results(&[true, true]),
        ];
        assert_eq!(trailing_turned_back(&messages), 3);
        assert_eq!(trailing_turned_back(&messages[..5]), 0);
        assert_eq!(trailing_turned_back(&messages[..3]), 1);
    }

    #[test]
    fn a_tool_that_failed_for_another_reason_is_not_a_verdict() {
        let failed = Message {
            role: Role::Tool,
            parts: vec![Part::ToolResult {
                call: agent_core::CallId::new("c0").expect("id"),
                content: serde_json::json!({ "message": "the quote is not in the draft" }),
                is_error: true,
                provenance: None,
            }],
        };

        assert_eq!(trailing_turned_back(&[asked(), failed]), 0);
    }

    #[tokio::test]
    async fn the_stronger_chain_answers_only_while_the_verifier_keeps_turning_proposals_back() {
        let usual = Chain::of(vec![model(vec![answer("usual"), answer("usual again")])]);
        let stronger = Chain::of(vec![model(vec![answer("stronger")])]);
        let escalating = Escalating::new(usual, Some(stronger), 2);
        let ask = |messages: Vec<Message>| ModelRequest {
            step: 1,
            messages,
            tools: vec![],
        };
        let failing = vec![
            Message::text(Role::User, "go"),
            asked(),
            tool_results(&[true]),
            asked(),
            tool_results(&[true]),
        ];
        let mut recovered = failing.clone();
        recovered.push(asked());
        recovered.push(tool_results(&[false]));

        let one_failure = escalating
            .complete(ask(failing[..3].to_vec()), &mut NullSink)
            .await
            .expect("answers");
        let two_failures = escalating
            .complete(ask(failing), &mut NullSink)
            .await
            .expect("answers");
        let after_a_success = escalating
            .complete(ask(recovered), &mut NullSink)
            .await
            .expect("answers");

        assert_eq!(one_failure.text, "usual");
        assert_eq!(two_failures.text, "stronger");
        assert_eq!(after_a_success.text, "usual again");
    }
}
