//! Deterministic hooks (plan §26): ordinary functions the host registers at fixed points around a tool call. They run in
//! registration order, the model can neither add nor remove them, and when they disagree the most restrictive answer wins,
//! whatever order they were registered in.
//!
//! A hook cannot change the run's role, policy or limits: its only inputs are the call or the result in front of it, and
//! its only outputs are the verdicts below.

use std::sync::Arc;

use agent_core::ToolCall;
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
    /// Do not pass it on; the model is told only the reason.
    Withhold(String),
}

/// One hook. Every method has a do-nothing default, so a hook implements only the points it cares about.
pub trait Hook: Send + Sync {
    /// A short name for the trace.
    fn name(&self) -> &str;

    /// Before a tool runs.
    fn before_tool(&self, _call: &ToolCall) -> Gate {
        Gate::Allow
    }

    /// After a tool returned, before its result reaches the model or the log.
    fn after_tool(&self, _call: &ToolCall, _result: &Value) -> Delivery {
        Delivery::Deliver
    }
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

    /// Asks every hook about a result. A withhold beats a revision and a revision beats delivery; revisions apply in
    /// registration order, each to what the one before left, and a withhold ends it.
    pub fn after_tool(&self, call: &ToolCall, output: ToolOutput) -> Result<ToolOutput, String> {
        let mut withheld: Vec<String> = Vec::new();
        let mut current = output;
        for hook in &self.hooks {
            match hook.after_tool(call, &current.content) {
                Delivery::Deliver => {}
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

    fn scrub(&self, value: &Value) -> Option<Value> {
        match value {
            Value::String(text) => {
                let mut masked = text.clone();
                for secret in &self.secrets {
                    masked = masked.replace(secret.as_str(), MASK);
                }
                (masked != *text).then_some(Value::String(masked))
            }
            Value::Array(items) => {
                let scrubbed: Vec<Option<Value>> =
                    items.iter().map(|item| self.scrub(item)).collect();
                scrubbed.iter().any(Option::is_some).then(|| {
                    Value::Array(
                        items
                            .iter()
                            .zip(scrubbed)
                            .map(|(item, new)| new.unwrap_or_else(|| item.clone()))
                            .collect(),
                    )
                })
            }
            Value::Object(map) => {
                let scrubbed: Vec<(&String, Option<Value>)> = map
                    .iter()
                    .map(|(key, item)| (key, self.scrub(item)))
                    .collect();
                scrubbed.iter().any(|(_, new)| new.is_some()).then(|| {
                    Value::Object(
                        map.iter()
                            .zip(scrubbed)
                            .map(|((key, item), (_, new))| {
                                (key.clone(), new.unwrap_or_else(|| item.clone()))
                            })
                            .collect(),
                    )
                })
            }
            _ => None,
        }
    }
}

impl Hook for Scrubber {
    fn name(&self) -> &str {
        "scrub"
    }

    fn after_tool(&self, _call: &ToolCall, result: &Value) -> Delivery {
        self.scrub(result)
            .map_or(Delivery::Deliver, Delivery::Revise)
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
        let hooks = Hooks::new().with(Arc::new(Scrubber::new([
            "sk-live-12345678".to_owned(),
            "tiny".to_owned(),
        ])));
        let result = json!({"text": "key is sk-live-12345678 ok", "list": ["a", "sk-live-12345678"], "n": 3, "t": "tiny"});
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
    fn a_result_with_no_secret_is_passed_on_untouched() {
        let hooks = Hooks::new().with(Arc::new(Scrubber::new(["sk-live-12345678".to_owned()])));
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
}
