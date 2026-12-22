//! Deterministic hooks (plan §26): ordinary functions the host registers at fixed points around a tool call. They run in
//! registration order, the model can neither add nor remove them, and when they disagree the most restrictive answer wins,
//! whatever order they were registered in.
//!
//! A hook cannot change the run's role, policy or limits: its only inputs are the call or the result in front of it, and
//! its only outputs are the verdicts below.

use std::sync::Arc;

use agent_core::{Message, Part, Run, RunId, RunState, ToolCall};
use agent_ports::ToolOutput;
use serde_json::Value;

/// What a hook says before a tool runs.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Gate {
    /// Let it run.
    Allow,
    /// Do not run it; the reason goes back to the model as data.
    Block(String),
}

/// What a hook says about a tool's result before the model sees it.
#[derive(Debug, Clone, PartialEq)]
pub enum Delivery {
    /// Pass it on as it is.
    Deliver,
    /// Pass this in its place (a redacted or shortened copy).
    Revise(Value),
    /// Pass it on as it is, and note the reason in the server log: a low-severity finding that is not worth hiding
    /// the result for.
    Warn(String),
    /// Do not pass it on; the model is told only the reason.
    Withhold(String),
}

/// What a hook says about the conversation before it is sent to the model.
#[derive(Debug, Clone, PartialEq)]
pub enum Prompt {
    /// Send it as it is.
    Send,
    /// Send this in its place (a scrubbed copy). Only what goes to the provider changes; the run's own record does not.
    Revise(Vec<Message>),
    /// Do not call the model; the run ends as refused and the reason goes to the server log.
    Refuse(String),
}

/// What a hook says about the model's answer, before it is recorded and acted on.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Reply {
    /// Keep it as it is.
    Accept,
    /// Record this text instead. Text already streamed to the client has been seen; this is what the log and the
    /// following steps hold.
    Revise(String),
    /// Throw the answer and its tool calls away; the run ends as refused and the reason goes to the server log.
    Reject(String),
}

/// One hook. Every method has a do-nothing default, so a hook implements only the points it cares about.
pub trait Hook: Send + Sync {
    /// A short name for the trace.
    fn name(&self) -> &str;

    /// Before the model is called, with the conversation it would be sent.
    fn before_model(&self, _messages: &[Message]) -> Prompt {
        Prompt::Send
    }

    /// After the model answered, with the text of the answer.
    fn after_model(&self, _text: &str) -> Reply {
        Reply::Accept
    }

    /// Before a tool runs.
    fn before_tool(&self, _call: &ToolCall) -> Gate {
        Gate::Allow
    }

    /// After a tool returned, before its result reaches the model or the log.
    fn after_tool(&self, _call: &ToolCall, _result: &Value) -> Delivery {
        Delivery::Deliver
    }

    /// After a tool made a proposal (its result named the text range it targeted), before the call is recorded as having
    /// made one. A block turns the call into a failure, so the log holds no proposal and the model is told why; the tool has
    /// already stored what it proposed, so the host that blocks here must also be able to discard it.
    fn on_proposal(&self, _call: &ToolCall, _range: u64) -> Gate {
        Gate::Allow
    }

    /// Once, when the run has ended. It can only observe: the run is over.
    fn on_stop(&self, _run: &Run) {}
}

/// The registered hooks, in the order they run.
#[derive(Clone, Default)]
pub struct Hooks {
    hooks: Vec<Arc<dyn Hook>>,
}

impl Hooks {
    /// No hooks.
    pub fn new() -> Self {
        Self::default()
    }

    /// Adds a hook after those already registered.
    #[must_use]
    pub fn with(mut self, hook: Arc<dyn Hook>) -> Self {
        self.hooks.push(hook);
        self
    }

    /// Whether anything is registered.
    pub fn is_empty(&self) -> bool {
        self.hooks.is_empty()
    }

    /// Asks every hook about the conversation before the model is called. A refusal beats a revision; revisions apply in
    /// registration order, each to what the one before left. `Ok(None)` means send it as it is.
    pub fn before_model(&self, messages: &[Message]) -> Result<Option<Vec<Message>>, String> {
        let mut refused: Vec<String> = Vec::new();
        let mut revised: Option<Vec<Message>> = None;
        for hook in &self.hooks {
            let current = revised.as_deref().unwrap_or(messages);
            match hook.before_model(current) {
                Prompt::Send => {}
                Prompt::Revise(messages) => revised = Some(messages),
                Prompt::Refuse(reason) => refused.push(format!("{}: {reason}", hook.name())),
            }
        }
        if refused.is_empty() {
            Ok(revised)
        } else {
            refused.sort();
            Err(refused.join("; "))
        }
    }

    /// Asks every hook about the model's answer, on the same terms as [`Hooks::before_model`]. `Ok(None)` keeps the text.
    pub fn after_model(&self, text: &str) -> Result<Option<String>, String> {
        let mut rejected: Vec<String> = Vec::new();
        let mut revised: Option<String> = None;
        for hook in &self.hooks {
            let current = revised.as_deref().unwrap_or(text);
            match hook.after_model(current) {
                Reply::Accept => {}
                Reply::Revise(text) => revised = Some(text),
                Reply::Reject(reason) => rejected.push(format!("{}: {reason}", hook.name())),
            }
        }
        if rejected.is_empty() {
            Ok(revised)
        } else {
            rejected.sort();
            Err(rejected.join("; "))
        }
    }

    /// Asks every hook before a tool runs. One block stops it, and when several block, every reason is kept, in the
    /// hooks' names' order, so the message does not depend on registration order.
    pub fn before_tool(&self, call: &ToolCall) -> Gate {
        let mut reasons: Vec<String> = self
            .hooks
            .iter()
            .filter_map(|hook| match hook.before_tool(call) {
                Gate::Allow => None,
                Gate::Block(reason) => Some(format!("{}: {reason}", hook.name())),
            })
            .collect();
        if reasons.is_empty() {
            return Gate::Allow;
        }
        reasons.sort();
        Gate::Block(reasons.join("; "))
    }

    /// Asks every hook whether a proposal may stand, on the same terms as [`Hooks::before_tool`].
    pub fn on_proposal(&self, call: &ToolCall, range: u64) -> Gate {
        let mut reasons: Vec<String> = self
            .hooks
            .iter()
            .filter_map(|hook| match hook.on_proposal(call, range) {
                Gate::Allow => None,
                Gate::Block(reason) => Some(format!("{}: {reason}", hook.name())),
            })
            .collect();
        if reasons.is_empty() {
            return Gate::Allow;
        }
        reasons.sort();
        Gate::Block(reasons.join("; "))
    }

    /// Tells every hook the run has ended.
    pub fn on_stop(&self, run: &Run) {
        for hook in &self.hooks {
            hook.on_stop(run);
        }
    }

    /// Asks every hook about a result. A withhold beats a revision and a revision beats delivery; revisions apply in
    /// registration order, each to what the one before left, and a withhold ends it.
    pub fn after_tool(&self, call: &ToolCall, output: ToolOutput) -> Result<ToolOutput, String> {
        let mut withheld: Vec<String> = Vec::new();
        let mut current = output;
        for hook in &self.hooks {
            match hook.after_tool(call, &current.content) {
                Delivery::Deliver => {}
                Delivery::Warn(reason) => {
                    tracing::warn!(hook = hook.name(), tool = %call.tool, %reason, "a hook warned about a tool result");
                }
                Delivery::Revise(content) => current.content = content,
                Delivery::Withhold(reason) => withheld.push(format!("{}: {reason}", hook.name())),
            }
        }
        if withheld.is_empty() {
            Ok(current)
        } else {
            withheld.sort();
            Err(withheld.join("; "))
        }
    }
}

/// One thing the audit hook saw. It names what happened and to what, never the arguments or the result: those can hold
/// secrets and what visitors wrote.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AuditEntry {
    /// A tool was about to run.
    ToolStarted {
        /// The tool.
        tool: String,
        /// The call.
        call: String,
    },
    /// A tool returned a result.
    ToolFinished {
        /// The tool.
        tool: String,
        /// The call.
        call: String,
        /// How big the result was, in bytes of JSON.
        result_bytes: usize,
    },
    /// A tool made a proposal.
    ProposalMade {
        /// The tool.
        tool: String,
        /// The call.
        call: String,
        /// The key of the text range it targeted.
        range: u64,
    },
    /// The run ended.
    RunStopped {
        /// The run.
        run: RunId,
        /// Where it ended, as the state's name.
        state: String,
        /// Model steps taken.
        steps: u32,
    },
}

/// Where audit entries go.
pub trait AuditSink: Send + Sync {
    /// Records one entry.
    fn record(&self, entry: AuditEntry);
}

/// An audit sink that writes each entry to the server log under the target `audit`, so it can be filtered and shipped on its own.
pub struct TracingAudit;

impl AuditSink for TracingAudit {
    fn record(&self, entry: AuditEntry) {
        match entry {
            AuditEntry::ToolStarted { tool, call } => {
                tracing::info!(target: "audit", %tool, %call, "tool started");
            }
            AuditEntry::ToolFinished {
                tool,
                call,
                result_bytes,
            } => tracing::info!(target: "audit", %tool, %call, result_bytes, "tool finished"),
            AuditEntry::ProposalMade { tool, call, range } => {
                tracing::info!(target: "audit", %tool, %call, range, "proposal made");
            }
            AuditEntry::RunStopped { run, state, steps } => {
                tracing::info!(target: "audit", %run, %state, steps, "run stopped");
            }
        }
    }
}

/// Writes an entry for every tool call, proposal and run end to a sink, and changes nothing.
pub struct Audit {
    sink: Arc<dyn AuditSink>,
}

impl Audit {
    /// An audit hook that records to `sink`.
    pub fn new(sink: Arc<dyn AuditSink>) -> Self {
        Self { sink }
    }
}

/// The name of a run state without what it carries, so the log can be counted by it.
fn state_name(state: &RunState) -> String {
    match state {
        RunState::Failed(_) => "failed".to_owned(),
        other => serde_json::to_value(other)
            .ok()
            .and_then(|value| {
                value
                    .get("state")
                    .and_then(Value::as_str)
                    .map(str::to_owned)
            })
            .unwrap_or_else(|| "unknown".to_owned()),
    }
}

impl Hook for Audit {
    fn name(&self) -> &str {
        "audit"
    }

    fn before_tool(&self, call: &ToolCall) -> Gate {
        self.sink.record(AuditEntry::ToolStarted {
            tool: call.tool.to_string(),
            call: call.id.as_str().to_owned(),
        });
        Gate::Allow
    }

    fn after_tool(&self, call: &ToolCall, result: &Value) -> Delivery {
        self.sink.record(AuditEntry::ToolFinished {
            tool: call.tool.to_string(),
            call: call.id.as_str().to_owned(),
            result_bytes: serde_json::to_vec(result).map_or(0, |bytes| bytes.len()),
        });
        Delivery::Deliver
    }

    fn on_proposal(&self, call: &ToolCall, range: u64) -> Gate {
        self.sink.record(AuditEntry::ProposalMade {
            tool: call.tool.to_string(),
            call: call.id.as_str().to_owned(),
            range,
        });
        Gate::Allow
    }

    fn on_stop(&self, run: &Run) {
        self.sink.record(AuditEntry::RunStopped {
            run: run.id,
            state: state_name(&run.state),
            steps: run.steps,
        });
    }
}

/// Replaces every string in a result that contains a known secret with the same string with it masked. The host gives
/// the secrets it holds (a provider key, a token); the model and the log never see them.
pub struct Scrubber {
    secrets: Vec<String>,
}

/// The mask a secret is replaced with.
pub const MASK: &str = "[secret]";

/// Secrets shorter than this are ignored: masking "a" everywhere would wreck every result.
const MIN_SECRET_CHARS: usize = 8;

impl Scrubber {
    /// A scrubber for these secret values.
    pub fn new(secrets: impl IntoIterator<Item = String>) -> Self {
        Self {
            secrets: secrets
                .into_iter()
                .filter(|secret| secret.chars().count() >= MIN_SECRET_CHARS)
                .collect(),
        }
    }

    /// Whether any string in `value` holds a secret. Looks only, so the common case, a clean result, allocates nothing.
    fn holds_secret(&self, value: &Value) -> bool {
        match value {
            Value::String(text) => self
                .secrets
                .iter()
                .any(|secret| text.contains(secret.as_str())),
            Value::Array(items) => items.iter().any(|item| self.holds_secret(item)),
            Value::Object(map) => map.values().any(|item| self.holds_secret(item)),
            _ => false,
        }
    }

    fn text_holds_secret(&self, text: &str) -> bool {
        self.secrets
            .iter()
            .any(|secret| text.contains(secret.as_str()))
    }

    /// `text` with every secret this scrubber holds masked; for text the host writes somewhere the hook cannot reach.
    pub fn mask(&self, text: &str) -> String {
        self.masked_text(text)
    }

    fn masked_text(&self, text: &str) -> String {
        self.secrets.iter().fold(text.to_owned(), |text, secret| {
            text.replace(secret.as_str(), MASK)
        })
    }

    /// A copy of `value` with every secret masked.
    fn masked(&self, value: &Value) -> Value {
        match value {
            Value::String(text) => {
                let mut masked = text.clone();
                for secret in &self.secrets {
                    masked = masked.replace(secret.as_str(), MASK);
                }
                Value::String(masked)
            }
            Value::Array(items) => {
                Value::Array(items.iter().map(|item| self.masked(item)).collect())
            }
            Value::Object(map) => Value::Object(
                map.iter()
                    .map(|(key, item)| (key.clone(), self.masked(item)))
                    .collect(),
            ),
            other => other.clone(),
        }
    }
}

impl Hook for Scrubber {
    fn name(&self) -> &str {
        "scrub"
    }

    fn before_model(&self, messages: &[Message]) -> Prompt {
        let holds = |part: &Part| match part {
            Part::Text { text, .. } => self.text_holds_secret(text),
            Part::ToolResult { content, .. } => self.holds_secret(content),
            Part::File { .. } => false,
            Part::ToolCall { call } => self.holds_secret(&call.args),
        };
        if !messages.iter().flat_map(|m| &m.parts).any(holds) {
            return Prompt::Send;
        }
        Prompt::Revise(
            messages
                .iter()
                .map(|message| Message {
                    role: message.role,
                    parts: message
                        .parts
                        .iter()
                        .map(|part| match part {
                            Part::Text { text, provenance } => Part::Text {
                                text: self.masked_text(text),
                                provenance: *provenance,
                            },
                            Part::ToolResult {
                                call,
                                content,
                                is_error,
                                provenance,
                            } => Part::ToolResult {
                                call: call.clone(),
                                content: self.masked(content),
                                is_error: *is_error,
                                provenance: *provenance,
                            },
                            Part::File { .. } => part.clone(),
                            Part::ToolCall { call } => Part::ToolCall {
                                call: ToolCall {
                                    args: self.masked(&call.args),
                                    ..call.clone()
                                },
                            },
                        })
                        .collect(),
                })
                .collect(),
        )
    }

    fn after_model(&self, text: &str) -> Reply {
        if self.text_holds_secret(text) {
            Reply::Revise(self.masked_text(text))
        } else {
            Reply::Accept
        }
    }

    fn after_tool(&self, _call: &ToolCall, result: &Value) -> Delivery {
        if self.holds_secret(result) {
            Delivery::Revise(self.masked(result))
        } else {
            Delivery::Deliver
        }
    }
}

/// Withholds a result whose text is longer than a limit, instead of letting one tool crowd the conversation out.
pub struct LengthLimit {
    /// The most characters of text, counted over every string in the result.
    pub max_chars: usize,
}

fn text_chars(value: &Value) -> usize {
    match value {
        Value::String(text) => text.chars().count(),
        Value::Array(items) => items.iter().map(text_chars).sum(),
        Value::Object(map) => map.values().map(text_chars).sum(),
        _ => 0,
    }
}

impl Hook for LengthLimit {
    fn name(&self) -> &str {
        "length"
    }

    fn after_tool(&self, call: &ToolCall, result: &Value) -> Delivery {
        let size = text_chars(result);
        if size > self.max_chars {
            Delivery::Withhold(format!(
                "{} returned {size} characters and the most allowed is {}; ask for less",
                call.tool, self.max_chars
            ))
        } else {
            Delivery::Deliver
        }
    }
}

#[cfg(test)]
mod tests {
    /// A value shaped like a key, built at run time so no key-shaped text sits in the source.
    fn fake_key() -> String {
        format!("{}-{}-{}", "sk", "live", "12345678")
    }

    use agent_core::{CallId, ToolName};
    use serde_json::json;

    use super::*;

    fn call() -> ToolCall {
        ToolCall {
            id: CallId::new("c1").expect("id"),
            tool: ToolName::new("site.search").expect("tool"),
            args: json!({}),
        }
    }

    struct Blocks(&'static str, &'static str);
    impl Hook for Blocks {
        fn name(&self) -> &str {
            self.0
        }
        fn before_tool(&self, _call: &ToolCall) -> Gate {
            Gate::Block(self.1.to_owned())
        }
    }

    struct Replaces(&'static str, Value);
    impl Hook for Replaces {
        fn name(&self) -> &str {
            self.0
        }
        fn after_tool(&self, _call: &ToolCall, _result: &Value) -> Delivery {
            Delivery::Revise(self.1.clone())
        }
    }

    struct Withholds(&'static str);
    impl Hook for Withholds {
        fn name(&self) -> &str {
            self.0
        }
        fn after_tool(&self, _call: &ToolCall, _result: &Value) -> Delivery {
            Delivery::Withhold("no".into())
        }
    }

    struct Passes;
    impl Hook for Passes {
        fn name(&self) -> &str {
            "pass"
        }
    }

    #[test]
    fn no_hooks_or_only_agreeable_ones_let_a_call_through() {
        assert_eq!(Hooks::new().before_tool(&call()), Gate::Allow);
        assert_eq!(
            Hooks::new().with(Arc::new(Passes)).before_tool(&call()),
            Gate::Allow
        );
    }

    #[test]
    fn one_block_is_enough_and_the_message_does_not_depend_on_registration_order() {
        let ab = Hooks::new()
            .with(Arc::new(Blocks("a", "x")))
            .with(Arc::new(Passes))
            .with(Arc::new(Blocks("b", "y")));
        let ba = Hooks::new()
            .with(Arc::new(Blocks("b", "y")))
            .with(Arc::new(Passes))
            .with(Arc::new(Blocks("a", "x")));
        assert_eq!(ab.before_tool(&call()), Gate::Block("a: x; b: y".into()));
        assert_eq!(ab.before_tool(&call()), ba.before_tool(&call()));
    }

    #[test]
    fn a_withhold_beats_a_revision_whatever_the_order() {
        let output = || ToolOutput::content(json!({"text": "secret"}));
        let first = Hooks::new()
            .with(Arc::new(Replaces("r", json!("cut"))))
            .with(Arc::new(Withholds("w")));
        let second = Hooks::new()
            .with(Arc::new(Withholds("w")))
            .with(Arc::new(Replaces("r", json!("cut"))));
        assert_eq!(first.after_tool(&call(), output()), Err("w: no".into()));
        assert_eq!(second.after_tool(&call(), output()), Err("w: no".into()));
    }

    #[test]
    fn revisions_apply_in_registration_order() {
        let hooks = Hooks::new()
            .with(Arc::new(Replaces("one", json!("first"))))
            .with(Arc::new(Replaces("two", json!("second"))));
        let out = hooks
            .after_tool(&call(), ToolOutput::content(json!("original")))
            .expect("delivered");
        assert_eq!(out.content, json!("second"));
    }

    #[test]
    fn the_scrubber_masks_a_known_secret_anywhere_in_a_result_and_leaves_the_rest() {
        let hooks = Hooks::new().with(Arc::new(Scrubber::new([fake_key(), "tiny".to_owned()])));
        let key = fake_key();
        let result =
            json!({"text": format!("key is {key} ok"), "list": ["a", key], "n": 3, "t": "tiny"});
        let out = hooks
            .after_tool(&call(), ToolOutput::content(result))
            .expect("delivered");
        assert_eq!(
            out.content,
            json!({"text": "key is [secret] ok", "list": ["a", "[secret]"], "n": 3, "t": "tiny"}),
            "a secret shorter than eight characters is not masked"
        );
    }

    #[test]
    fn a_warning_delivers_the_result_unchanged() {
        struct Warner;
        impl Hook for Warner {
            fn name(&self) -> &str {
                "warner"
            }
            fn after_tool(&self, _call: &ToolCall, _result: &Value) -> Delivery {
                Delivery::Warn("looks odd".to_owned())
            }
        }
        let hooks = Hooks::new().with(Arc::new(Warner));
        let output = ToolOutput::content(json!({"a": 1}));
        let delivered = hooks.after_tool(&call(), output).expect("delivered");
        assert_eq!(delivered.content, json!({"a": 1}));
    }

    #[test]
    fn a_result_with_no_secret_is_passed_on_untouched() {
        let hooks = Hooks::new().with(Arc::new(Scrubber::new([fake_key()])));
        let result = json!({"text": "all clear"});
        let out = hooks
            .after_tool(&call(), ToolOutput::content(result.clone()))
            .expect("delivered");
        assert_eq!(out.content, result);
    }

    #[test]
    fn the_length_limit_withholds_a_result_that_is_too_long_and_says_how_much() {
        let hooks = Hooks::new().with(Arc::new(LengthLimit { max_chars: 10 }));
        let long = hooks.after_tool(
            &call(),
            ToolOutput::content(json!({"a": "123456", "b": "123456"})),
        );
        assert!(
            matches!(&long, Err(reason) if reason.contains("12 characters")),
            "{long:?}"
        );
        assert!(
            hooks
                .after_tool(&call(), ToolOutput::content(json!("short")))
                .is_ok()
        );
    }

    fn permutations<T: Clone>(items: &[T]) -> Vec<Vec<T>> {
        if items.len() <= 1 {
            return vec![items.to_vec()];
        }
        let mut all = Vec::new();
        for index in 0..items.len() {
            let mut rest = items.to_vec();
            let first = rest.remove(index);
            for mut tail in permutations(&rest) {
                tail.insert(0, first.clone());
                all.push(tail);
            }
        }
        all
    }

    #[test]
    fn the_verdict_kind_is_the_same_for_every_registration_order() {
        let makers: Vec<fn() -> Arc<dyn Hook>> = vec![
            || Arc::new(Blocks("a", "x")),
            || Arc::new(Passes),
            || Arc::new(Blocks("b", "y")),
            || Arc::new(Withholds("w")),
            || Arc::new(Replaces("r", json!("cut"))),
        ];
        let mut gates = Vec::new();
        let mut deliveries = Vec::new();
        for order in permutations(&makers) {
            let hooks = order
                .iter()
                .fold(Hooks::new(), |hooks, make| hooks.with(make()));
            gates.push(hooks.before_tool(&call()));
            deliveries.push(hooks.after_tool(&call(), ToolOutput::content(json!("x"))));
        }
        assert_eq!(gates.len(), 120);
        assert!(gates.iter().all(|gate| *gate == gates[0]), "{gates:?}");
        assert!(
            deliveries.iter().all(|d| *d == deliveries[0]),
            "{deliveries:?}"
        );
        assert_eq!(deliveries[0], Err("w: no".into()));
    }

    use agent_core::Role;

    fn said(text: &str) -> Vec<Message> {
        vec![Message::text(Role::User, text)]
    }

    struct Refuses(&'static str);
    impl Hook for Refuses {
        fn name(&self) -> &str {
            self.0
        }
        fn before_model(&self, _messages: &[Message]) -> Prompt {
            Prompt::Refuse("no".into())
        }
        fn after_model(&self, _text: &str) -> Reply {
            Reply::Reject("no".into())
        }
    }

    #[test]
    fn the_scrubber_masks_a_secret_the_owner_pasted_before_the_provider_sees_it() {
        let hooks = Hooks::new().with(Arc::new(Scrubber::new([fake_key()])));

        let sent = hooks
            .before_model(&said(&format!("my key is {} ok", fake_key())))
            .expect("not refused")
            .expect("revised");

        assert_eq!(sent, said("my key is [secret] ok"));
        assert_eq!(hooks.before_model(&said("clean")), Ok(None));
    }

    #[test]
    fn the_scrubber_masks_a_secret_in_the_answer_that_is_recorded() {
        let hooks = Hooks::new().with(Arc::new(Scrubber::new([fake_key()])));

        let kept = hooks.after_model(&format!("it is {}", fake_key()));

        assert_eq!(kept, Ok(Some("it is [secret]".into())));
        assert_eq!(hooks.after_model("fine"), Ok(None));
    }

    #[test]
    fn a_refusal_of_the_model_call_beats_a_revision_whatever_the_order() {
        let scrub = || -> Arc<dyn Hook> { Arc::new(Scrubber::new([fake_key()])) };
        let secret = said(&fake_key());
        let first = Hooks::new().with(scrub()).with(Arc::new(Refuses("r")));
        let second = Hooks::new().with(Arc::new(Refuses("r"))).with(scrub());

        assert_eq!(first.before_model(&secret), Err("r: no".into()));
        assert_eq!(second.before_model(&secret), Err("r: no".into()));
        assert_eq!(first.after_model("x"), Err("r: no".into()));
    }
}
