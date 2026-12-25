//! The run driver: carries out the state machine's effects against the ports and logs every step.
//!
//! The state machine in `agent-core` decides; this crate does. It asks the budget gate before each model call,
//! streams the model's answer, runs server tools side by side under their time and size limits, waits for the
//! client, the owner or the clock, and writes one log record per event so a run can be resumed after a crash.

#![forbid(unsafe_code)]
#![deny(missing_docs)]

pub mod activity;
mod backoff;
pub mod breaker;
pub mod capacity;
pub mod card_scrub;
pub mod catalogue;
pub mod child;
mod claims;
pub mod hidden_text;
pub mod hooks;
pub mod hub;
pub mod key_shapes;
pub mod limit;
mod masked;
pub mod offload;
pub mod open_tools;
pub mod panel;
pub mod router;
pub mod shelf;
pub mod stall;
pub mod starts_small;
pub mod switches;

use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::time::Duration;

use agent_core::event::{Effect, Nudge};
use agent_core::hash::hash_value;
use agent_core::run::{Reject, Waiting};
use agent_core::tool::{Registry, RegistryError, Site};
use agent_core::{
    CallId, Config, DenyReason, ErrorClass, Event, Finding, Idempotency, Message, Part, Provenance,
    Role, Run, RunId, RunState, ToolCall, ToolDescriptor, ToolErrorClass, ToolName, ToolOutcome,
    Verdict, WaitReason, step,
};
use agent_ports::{
    Admission, Admit, BoxFuture, BudgetLeft, CancellationToken, ChunkSink, Claim, Clock, Inbound,
    Inbox, Ledger, ModelError, ModelPort, ModelRequest, ModelResponse, Progress, Proposed, Receipt,
    Recorded, Reported, RunStore, Signal, StepRecord, StoreError, Tool, ToolContext, ToolError,
    ToolOutput, Verifier,
};
use std::panic::AssertUnwindSafe;

use backoff::{after_tries, jittered, what_failed};
use open_tools::Offer;

use futures_util::FutureExt;
use futures_util::stream::{FuturesUnordered, StreamExt};
use serde_json::json;
use tokio::sync::Notify;

/// The tools a host has registered: the descriptors the state machine reasons about and the code that runs them.
pub struct Tools {
    by_name: BTreeMap<ToolName, Arc<dyn Tool>>,
    registry: Registry,
    ledger: Option<Arc<dyn Ledger>>,
    hooks: hooks::Hooks,
    verifier: Option<Arc<dyn Verifier>>,
    at_hand: open_tools::AtHand,
}

impl Tools {
    /// Registers tools. Fails on a duplicate name, a missing limit or a name that starts with a reserved verb.
    pub fn new(tools: Vec<Arc<dyn Tool>>, reserved_verbs: &[&str]) -> Result<Self, RegistryError> {
        let registry = Registry::build(
            tools.iter().map(|tool| tool.descriptor().clone()),
            reserved_verbs,
        )?;
        let by_name = tools
            .into_iter()
            .map(|tool| (tool.descriptor().name.clone(), tool))
            .collect();
        Ok(Self {
            by_name,
            registry,
            ledger: None,
            hooks: hooks::Hooks::new(),
            verifier: None,
            at_hand: open_tools::AtHand::default(),
        })
    }

    /// Registers the deterministic hooks that run around every tool call, here and in the browser (plan §26).
    #[must_use]
    pub fn with_hooks(mut self, hooks: hooks::Hooks) -> Self {
        self.hooks = hooks;
        self
    }

    /// Puts the side-effect ledger in front of every tool with an effect: a retry, a resume or a replay then answers
    /// from what was recorded instead of doing the effect again (plan §22). Without one, a call with an effect that was
    /// in flight at a crash is reported as interrupted and never run a second time.
    #[must_use]
    pub fn with_ledger(mut self, ledger: Arc<dyn Ledger>) -> Self {
        self.ledger = Some(ledger);
        self
    }

    /// Has `verifier` judge every proposal before the owner is asked about it (plan §16): one it turns back goes to the model
    /// as the call's error, at most [`MAX_REPAIRS`] times for a tool in a run, and after that the card is shown with what
    /// is still wrong.
    #[must_use]
    pub fn with_verifier(mut self, verifier: Arc<dyn Verifier>) -> Self {
        self.verifier = Some(verifier);
        self
    }

    /// Shows the model only these tools in full, and names the others for it to open (see [`open_tools`]). Without it, or
    /// with none, every step shows every tool the run may call.
    #[must_use]
    pub fn with_at_hand(mut self, at_hand: open_tools::AtHand) -> Self {
        self.at_hand = at_hand;
        self
    }

    /// The registry to put in the run's `Config`.
    pub fn registry(&self) -> &Registry {
        &self.registry
    }
}

/// Why driving a run failed. These are faults of the host or the store, not outcomes of the run.
#[derive(Debug, thiserror::Error)]
pub enum DriverError {
    /// The log could not be written or read.
    #[error(transparent)]
    Store(#[from] StoreError),
    /// A log record could not be encoded or decoded.
    #[error("a log record could not be encoded or decoded: {0}")]
    Codec(#[from] serde_json::Error),
    /// The driver produced an event the state machine refused, which is a bug in the driver.
    #[error("the state machine refused the driver's {event} event: {reject}")]
    Refused {
        /// The event's name.
        event: &'static str,
        /// Why.
        reject: Reject,
    },
    /// There is nothing to resume.
    #[error("run {0} has an empty log")]
    EmptyLog(RunId),
    /// A stored record is not legal in order, so the log is corrupt.
    #[error("log record {seq} cannot be replayed: {reject}")]
    Replay {
        /// Position of the record.
        seq: usize,
        /// Why.
        reject: Reject,
    },
}

/// Renames the calls whose id the conversation or the same answer already used. Some providers number their calls from the
/// start again at every step. The id is what a result, the owner's answer and the ledger are found by, so a second call under
/// an old one would be given the first one's result without having run.
fn give_each_call_its_own_id(calls: &mut [ToolCall], conversation: &[Message]) {
    let mut taken: BTreeSet<CallId> = conversation
        .iter()
        .flat_map(|message| &message.parts)
        .filter_map(|part| match part {
            Part::ToolCall { call } => Some(call.id.clone()),
            _ => None,
        })
        .collect();
    for call in calls {
        if taken.contains(&call.id) {
            let start: String = call.id.as_str().chars().take(48).collect();
            let free = (2_u32..)
                .filter_map(|n| CallId::new(format!("{start}_{n}")).ok())
                .find(|id| !taken.contains(id));
            if let Some(free) = free {
                call.id = free;
            }
        }
        taken.insert(call.id.clone());
    }
}

/// Gives a call the name of the tool it means when only the spelling is off (`docs_move_block` for `docs.move_block`), which is
/// how models get a name wrong that they read in a sentence. The policy then judges it like any other call.
fn correct_the_spelling(calls: &mut [ToolCall], registry: &Registry) {
    for call in calls {
        if registry.get(&call.tool).is_some() {
            continue;
        }
        let asked = open_tools::spelling(call.tool.as_str());
        let mut meant = registry
            .iter()
            .filter(|tool| open_tools::spelling(tool.name.as_str()) == asked);
        if let (Some(tool), None) = (meant.next(), meant.next()) {
            call.tool = tool.name.clone();
        }
    }
}

/// A run that has ended, or is waiting for something the caller will never send (its inbox closed).
#[derive(Debug, Clone, PartialEq)]
pub struct Finished {
    /// The run at its end.
    pub run: Run,
    /// The whole conversation.
    pub messages: Vec<Message>,
}

struct State {
    run: Run,
    messages: Vec<Message>,
    seq: u64,
    queue: VecDeque<Effect>,
    /// Outside events that arrived while a model call was in flight; none may be lost.
    backlog: VecDeque<Inbound>,
    /// What the owner typed while the run was working, held until the next step boundary.
    said: Vec<String>,
    /// Tools that failed for a passing reason however often they were tried, which are not retried again in this run.
    spent_tools: BTreeSet<ToolName>,
    /// How many times the check turned a proposal back, per tool. Counted from zero again after a resume: a run may then get
    /// one more round, never fewer.
    turned_back: BTreeMap<ToolName, u32>,
    /// The last record, while it is still being kept. Only a model call starts before its record is: whatever it answers is
    /// acted on after, so a crash in between is a crash before the call.
    unsaved: Option<Receipt>,
}

impl State {
    /// Waits until everything handed to the store is kept.
    async fn settle(&mut self) -> Result<(), StoreError> {
        match self.unsaved.take() {
            Some(receipt) => receipt.kept().await,
            None => Ok(()),
        }
    }
}

/// How many times a proposal from one tool may be sent back to the model to fix before the owner is shown it anyway, with
/// what is still wrong marked on the card.
pub const MAX_REPAIRS: u32 = 2;

type ToolDone<'a> = BoxFuture<'a, (ToolCall, Result<ToolOutput, ToolError>)>;

/// The driver with everything it needs injected.
pub struct Runtime<M, S, A, C> {
    /// The model provider.
    pub model: M,
    /// The run log.
    pub store: S,
    /// The budget gate.
    pub admission: A,
    /// The clock.
    pub clock: C,
    /// The registered tools.
    pub tools: Tools,
}

impl<M, S, A, C> Runtime<M, S, A, C>
where
    M: ModelPort,
    S: RunStore,
    A: Admission,
    C: Clock,
{
    /// Starts a run with the given opening messages and drives it until it ends or the inbox closes.
    pub async fn start(
        &self,
        id: RunId,
        opening: Vec<Message>,
        config: &Config,
        inbox: &mut impl Inbox,
        sink: &mut dyn ChunkSink,
    ) -> Result<Finished, DriverError> {
        let mut state = State {
            run: Run::new(id),
            messages: Vec::new(),
            seq: 0,
            queue: VecDeque::new(),
            backlog: VecDeque::new(),
            said: Vec::new(),
            spent_tools: BTreeSet::new(),
            turned_back: BTreeMap::new(),
            unsaved: None,
        };
        let start = Event::Start {
            now_ms: self.clock.now_ms(),
            outside_text: opening.iter().any(Message::from_outside),
        };
        self.apply(config, &mut state, start, opening)
            .await?
            .map_err(|reject| DriverError::Refused {
                event: "start",
                reject,
            })?;
        self.drive(config, state, inbox, sink).await
    }

    /// Rebuilds a run from its log and carries on from where it stopped. A model call that was in flight is asked
    /// again, and a server tool that had no result is run again with the same idempotency key.
    pub async fn resume(
        &self,
        id: RunId,
        config: &Config,
        inbox: &mut impl Inbox,
        sink: &mut dyn ChunkSink,
    ) -> Result<Finished, DriverError> {
        let records = self.store.load(id).await?;
        if records.is_empty() {
            return Err(DriverError::EmptyLog(id));
        }
        let mut run = Run::new(id);
        let mut messages = Vec::new();
        let mut last_model_call = None;
        if let Some(last) = records.last() {
            self.clock.carry_on_from(last.at_ms);
        }
        for (index, record) in records.iter().enumerate() {
            let (event, recorded) = record.decode()?;
            let stepped = step(run, event, config)
                .map_err(|reject| DriverError::Replay { seq: index, reject })?;
            run = stepped.run;
            messages.extend(recorded);
            for effect in stepped.effects {
                if matches!(effect, Effect::CallModel { .. }) {
                    last_model_call = Some(effect);
                }
            }
        }
        let interrupted = if self.tools.ledger.is_some() {
            // The ledger decides per call when it is run, so nothing is set aside here.
            Vec::new()
        } else {
            interrupted_calls(&run, config)
        };
        let queue = outstanding(&run, last_model_call, &interrupted);
        let mut state = State {
            run,
            messages,
            seq: records.len() as u64,
            queue,
            backlog: VecDeque::new(),
            said: Vec::new(),
            spent_tools: BTreeSet::new(),
            turned_back: BTreeMap::new(),
            unsaved: None,
        };
        // A tool with an effect may already have run before the crash, and nothing records whether it did, so it is
        // reported to the model as interrupted instead of being run a second time.
        for call in interrupted {
            let error = ToolError {
                class: ToolErrorClass::Unavailable,
                message: format!(
                    "{} was interrupted before its result was recorded and has an effect, so it was not run again",
                    call.tool
                ),
            };
            let (event, messages) = tool_event(self.clock.now_ms(), &call.id, Err(error));
            self.apply_own(config, &mut state, event, messages).await?;
        }
        self.drive(config, state, inbox, sink).await
    }

    /// Feeds one event through the state machine and records it with its messages in one log row. A refusal comes back
    /// as the inner error so the caller can tell a client's mistake from the driver's own. The row is kept before this
    /// returns, unless a model call is all that follows from it: that starts while the row is written.
    async fn apply(
        &self,
        config: &Config,
        state: &mut State,
        event: Event,
        mut messages: Vec<Message>,
    ) -> Result<Result<(), Reject>, DriverError> {
        let stepped = match step(state.run.clone(), event.clone(), config) {
            Ok(stepped) => stepped,
            Err(reject) => return Ok(Err(reject)),
        };
        for effect in &stepped.effects {
            if let Effect::ReportDenied { call, reason } = effect {
                messages.push(tool_message(
                    &call.id,
                    denied(*reason),
                    true,
                    Provenance::System,
                ));
            }
        }
        let record = StepRecord::with_messages(state.seq, &event, &messages)?;
        state.settle().await?;
        state.unsaved = Some(self.store.submit(state.run.id, record).await);
        let only_a_model_call = !stepped.effects.is_empty()
            && stepped
                .effects
                .iter()
                .all(|effect| matches!(effect, Effect::CallModel { .. }));
        if !only_a_model_call {
            state.settle().await?;
        }
        state.seq += 1;
        state.messages.extend(messages);
        state.run = stepped.run;
        state.queue.extend(stepped.effects);
        Ok(Ok(()))
    }

    async fn apply_own(
        &self,
        config: &Config,
        state: &mut State,
        event: Event,
        messages: Vec<Message>,
    ) -> Result<(), DriverError> {
        let name = event.kind();
        self.apply(config, state, event, messages)
            .await?
            .map_err(|reject| DriverError::Refused {
                event: name,
                reject,
            })
    }

    async fn drive(
        &self,
        config: &Config,
        mut state: State,
        inbox: &mut impl Inbox,
        sink: &mut dyn ChunkSink,
    ) -> Result<Finished, DriverError> {
        let offer = Offer::new(self.allowed_tools(config), &self.tools.at_hand);
        let mut in_flight: FuturesUnordered<ToolDone<'_>> = FuturesUnordered::new();
        // Tools stop when the run stops: this token is cancelled when the driver returns, however it returns.
        let run_cancel = CancellationToken::new();
        let _stop_tools_on_exit = run_cancel.clone().drop_guard();
        let (progress, mut signals) = Progress::channel();
        let mut running: BTreeMap<CallId, LastSaid> = BTreeMap::new();
        let mut to_start: VecDeque<ToolCall> = VecDeque::new();
        let mut changing: Option<CallId> = None;
        let mut beat = tokio::time::interval_at(
            tokio::time::Instant::now() + HEARTBEAT_EVERY,
            HEARTBEAT_EVERY,
        );
        beat.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            while let Some(effect) = state.queue.pop_front() {
                // A call that cannot work is answered to the model now; the owner is only asked about one that can.
                if let Effect::RequestOwner { call } = &effect
                    && let Some(error) = self.refused_before_asking(call).await
                {
                    let (event, messages) = tool_event(self.clock.now_ms(), &call.id, Err(error));
                    self.apply_own(config, &mut state, event, messages).await?;
                    continue;
                }
                // The browser runs what it is told, so what a server tool is spared has to be stopped here.
                if let Effect::RunTool {
                    call,
                    site: Site::Client,
                } = &effect
                    && let Some(error) = self.unfit(call)
                {
                    let (event, messages) = tool_event(self.clock.now_ms(), &call.id, Err(error));
                    self.apply_own(config, &mut state, event, messages).await?;
                    continue;
                }
                if let Effect::RequestOwner { call } = &effect
                    && let Some(error) = self.check_before_asking(&mut state, call, sink).await
                {
                    let (event, messages) = tool_event(self.clock.now_ms(), &call.id, Err(error));
                    self.apply_own(config, &mut state, event, messages).await?;
                    continue;
                }
                sink.effect(&effect);
                match effect {
                    Effect::CallModel { step, nudge } => {
                        self.model_step(config, &mut state, &offer, step, nudge, inbox, sink)
                            .await?;
                    }
                    Effect::RunTool {
                        call,
                        site: Site::Server,
                    } => to_start.push_back(call),
                    // The client is told through `sink.effect`; its answer arrives on the inbox.
                    Effect::RunTool {
                        site: Site::Client, ..
                    }
                    | Effect::RequestOwner { .. }
                    | Effect::ReportDenied { .. }
                    | Effect::Suspend
                    | Effect::Hold
                    | Effect::Release
                    | Effect::Stop { .. }
                    | Effect::Finish
                    | Effect::Fail { .. } => {}
                }
            }
            if state.run.state.is_terminal() {
                break;
            }
            // Tools that propose a change run one at a time, in the order they were allowed: two that ran together would
            // each save over what the other wrote.
            let mut held = VecDeque::new();
            for call in to_start.drain(..) {
                let changes = config
                    .registry
                    .get(&call.tool)
                    .is_some_and(|tool| tool.effect == agent_core::EffectClass::Propose);
                if changes && changing.is_some() {
                    held.push_back(call);
                    continue;
                }
                if changes {
                    changing = Some(call.id.clone());
                }
                running.insert(call.id.clone(), LastSaid::started(self.clock.now_ms()));
                let context = ToolRun {
                    run: state.run.id,
                    cancel: run_cancel.child_token(),
                    progress: progress.for_call(call.id.clone()),
                    budget: budget_left(config, &state.run, self.clock.now_ms()),
                    tries: if state.spent_tools.contains(&call.tool) {
                        1
                    } else {
                        MAX_TOOL_TRIES
                    },
                };
                in_flight.push(self.run_tool(context, call));
            }
            to_start = held;
            let wake = if let Some(inbound) = state.backlog.pop_front() {
                Wake::Inbound(Some(inbound))
            } else {
                tokio::select! {
                    // What a tool said before it finished is passed on before its result.
                    biased;
                    Some(reported) = signals.recv() => Wake::Said(reported),
                    Some((call, result)) = in_flight.next(), if !in_flight.is_empty() => {
                        Wake::Tool(call, result)
                    }
                    _ = beat.tick(), if !running.is_empty() => Wake::Beat,
                    inbound = inbox.next() => Wake::Inbound(inbound),
                    () = wall_clock_wait(config, &state.run, self.clock.now_ms()) => Wake::Tick,
                    () = self.budget_back(&state.run) => Wake::BudgetBack,
                }
            };
            let now_ms = self.clock.now_ms();
            let (event, messages) = match wake {
                Wake::Said(reported) => {
                    pass_on(sink, &mut running, reported);
                    continue;
                }
                Wake::Beat => {
                    for (call, said) in &running {
                        sink.heartbeat(call, said.note.as_deref(), said.done, said.total);
                    }
                    continue;
                }
                Wake::Tool(call, result) => {
                    if changing.as_ref() == Some(&call.id) {
                        changing = None;
                    }
                    if let Some(said) = running.remove(&call.id) {
                        sink.tool_done(
                            &call.id,
                            result.is_ok(),
                            now_ms.saturating_sub(said.started_ms),
                        );
                    }
                    // It came back failing for a passing reason: whatever tries it had are used, and it gets no more.
                    if result.as_ref().is_err_and(|error| {
                        matches!(
                            error.class,
                            ToolErrorClass::Unavailable | ToolErrorClass::Timeout
                        )
                    }) {
                        state.spent_tools.insert(call.tool.clone());
                    }
                    tool_event(now_ms, &call.id, result)
                }
                Wake::Tick => (Event::Tick { now_ms }, Vec::new()),
                Wake::BudgetBack => (Event::BudgetRaised { now_ms }, Vec::new()),
                Wake::Inbound(None | Some(Inbound::Cancel)) => {
                    (Event::Cancel { now_ms }, Vec::new())
                }
                Wake::Inbound(Some(Inbound::OwnerDecision {
                    call,
                    approve,
                    edited,
                })) => {
                    let edited = edited.filter(|_| approve).map(|edit| {
                        state.said.push(format!(
                            "I changed your suggestion before I allowed it. What I allowed reads:\n\n{}",
                            edit.words
                        ));
                        edit.args
                    });
                    (
                        Event::OwnerDecision {
                            now_ms,
                            call,
                            approve,
                            edited,
                        },
                        Vec::new(),
                    )
                }
                Wake::Inbound(Some(Inbound::TurnedBack { call, findings })) => {
                    let error = turned_back_by_client(&mut state, &call, &findings);
                    tool_event(now_ms, &call, Err(error))
                }
                Wake::Inbound(Some(Inbound::ClientToolResult { call, result })) => {
                    let result = match state.run.pending.get(&call) {
                        Some(asked) => {
                            result.and_then(|output| self.delivered(&asked.call, output))
                        }
                        None => result,
                    };
                    tool_event(now_ms, &call, result)
                }
                Wake::Inbound(Some(Inbound::Pause)) => (Event::Pause { now_ms }, Vec::new()),
                Wake::Inbound(Some(Inbound::Resume)) => (Event::Resume { now_ms }, Vec::new()),
                Wake::Inbound(Some(Inbound::Say(text))) => {
                    state.said.push(text);
                    continue;
                }
            };
            // A refusal here is a client answering something the run is not waiting for; it changes nothing, but it is
            // kept in the server log so a confused client can be found.
            if let Err(reject) = self.apply(config, &mut state, event, messages).await? {
                tracing::warn!(run = %state.run.id, %reject, "the run ignored an outside event it was not waiting for");
            }
        }
        self.tools.hooks.on_stop(&state.run);
        Ok(Finished {
            run: state.run,
            messages: state.messages,
        })
    }

    /// Resolves once the budget that stopped the run lets it go on; never while the run is not stopped by it. Nothing tells
    /// the run that the cap was raised or that a new month began, so it asks.
    async fn budget_back(&self, run: &Run) {
        if run.state != RunState::BudgetStopped {
            std::future::pending::<()>().await;
        }
        loop {
            tokio::time::sleep(BUDGET_RECHECK_EVERY).await;
            if self.admission.admit(run.id, run.steps + 1).await == Admit::Allowed {
                return;
            }
        }
    }

    /// The tools the run's role may call. Which of them a step shows is [`open_tools`]' to say.
    fn allowed_tools(&self, config: &Config) -> Vec<ToolDescriptor> {
        let Some(role) = config.policy.role(&config.role) else {
            return Vec::new();
        };
        let mut allowed: Vec<ToolDescriptor> = config
            .registry
            .iter()
            .filter(|tool| role.allowed_tools.contains(&tool.name))
            .cloned()
            .collect();
        // Every role may end its own run; the core handles the call, so it is never in the registry or a policy.
        allowed.extend(ToolDescriptor::give_up());
        allowed
    }

    /// One model call: asks the budget gate, streams the answer, and listens for Stop while it runs.
    #[allow(clippy::too_many_arguments)]
    async fn model_step(
        &self,
        config: &Config,
        state: &mut State,
        offer: &Offer,
        step_number: u32,
        nudge: Option<Nudge>,
        inbox: &mut impl Inbox,
        sink: &mut dyn ChunkSink,
    ) -> Result<(), DriverError> {
        // A step boundary: every tool call so far has its result, so the owner's new words can join the conversation
        // without splitting a call from its answer.
        if !state.said.is_empty() {
            let said = std::mem::take(&mut state.said)
                .into_iter()
                .map(|text| Message::sourced(Role::User, Provenance::Owner, text))
                .collect();
            let event = Event::OwnerSaid {
                now_ms: self.clock.now_ms(),
            };
            self.apply_own(config, state, event, said).await?;
        }
        let turn = inbox.turn();
        let admitted = {
            let admitted = async {
                turn.await;
                self.admission.admit(state.run.id, step_number).await
            };
            tokio::pin!(admitted);
            // Work nobody waits for may be held here for minutes, and Stop has to reach it meanwhile.
            loop {
                tokio::select! {
                    biased;
                    admitted = &mut admitted => break Some(admitted),
                    inbound = inbox.next() => match inbound {
                        None | Some(Inbound::Cancel) => break None,
                        Some(Inbound::Say(text)) => state.said.push(text),
                        Some(other) => state.backlog.push_back(other),
                    }
                }
            }
        };
        let Some(admitted) = admitted else {
            let event = Event::Cancel {
                now_ms: self.clock.now_ms(),
            };
            return self.apply_own(config, state, event, Vec::new()).await;
        };
        if admitted == Admit::Denied {
            let event = Event::AdmitDenied {
                now_ms: self.clock.now_ms(),
            };
            return self.apply_own(config, state, event, Vec::new()).await;
        }
        let mut messages = state.messages.clone();
        if let Some(nudge) = &nudge {
            messages.push(Message::sourced(
                Role::System,
                Provenance::System,
                nudge_text(nudge),
            ));
        }
        if let Some(fitted) = agent_core::fit_to_budget(&messages, CONTEXT_BUDGET_BYTES) {
            messages = fitted;
        }
        // Hooks see exactly what would be sent; a revision changes the request only, not the run's own record.
        match self.tools.hooks.before_model(&messages) {
            Ok(Some(revised)) => messages = revised,
            Ok(None) => {}
            Err(reason) => {
                return self
                    .model_refused(config, state, "before", &reason, 0)
                    .await;
            }
        }
        let request = ModelRequest {
            step: step_number,
            messages,
            tools: offer.for_step(&state.messages),
        };
        // Every call made to a model for this step: the first, the chain's second tries and fallbacks, and the retries here.
        let mut calls = 0_u32;
        let mut attempt = 0_u32;
        let answer = loop {
            let spoke = AtomicBool::new(false);
            let again = AtomicU32::new(0);
            calls += 1;
            let answer = {
                let activity = Notify::new();
                let mut watched = Watched {
                    inner: sink,
                    offer,
                    activity: &activity,
                    spoke: &spoke,
                    again: &again,
                    room: calls_left(state.run.wire_attempts, calls),
                };
                watched.inner.model_requested(step_number);
                let call = self.model.complete(request.clone(), &mut watched);
                tokio::pin!(call);
                let out_of_time = wall_clock_wait(config, &state.run, self.clock.now_ms());
                tokio::pin!(out_of_time);
                let idle = Duration::from_millis(config.limits.max_model_idle_ms.max(1));
                loop {
                    tokio::select! {
                        result = &mut call => break Answer::Done(result),
                        () = &mut out_of_time => break Answer::OutOfTime,
                        heard = tokio::time::timeout(idle, activity.notified()) => {
                            if heard.is_err() {
                                break Answer::Stalled;
                            }
                        }
                        inbound = inbox.next() => match inbound {
                            None | Some(Inbound::Cancel) => break Answer::Cancelled,
                            Some(Inbound::Say(text)) => state.said.push(text),
                            Some(other) => state.backlog.push_back(other),
                        }
                    }
                }
            };
            let tried_again = again.load(Ordering::Relaxed);
            calls += tried_again;
            if let Answer::Done(Err(error)) = &answer
                && !spoke.load(Ordering::Relaxed)
                && attempt < retries_for(error.class, error.retry_after_ms)
                // A route that already tried again or moved on has had its retry; only a rate limit is worth
                // waiting out and going round once more.
                && (tried_again == 0 || error.class == ErrorClass::RateLimited)
            {
                if calls_left(state.run.wire_attempts, calls) > 0 {
                    attempt += 1;
                    let wait = jittered(retry_wait(error.class, error.retry_after_ms, attempt));
                    let why = if error.class == ErrorClass::RateLimited {
                        WaitReason::RateLimited
                    } else {
                        WaitReason::Retrying
                    };
                    let wait_ms = u64::try_from(wait.as_millis()).unwrap_or(u64::MAX);
                    tracing::warn!(run = %state.run.id, class = ?error.class, wait_ms, attempt, calls, "the model call failed before answering; trying again");
                    sink.waiting(why, wait_ms);
                    if wait_or_cancel(wait, inbox, &mut state.backlog).await {
                        break Answer::Cancelled;
                    }
                    continue;
                }
                tracing::warn!(run = %state.run.id, class = ?error.class, calls, "the ceiling on model calls is reached; not trying again");
            }
            break answer;
        };
        let now_ms = self.clock.now_ms();
        // A Pause pressed while the model was answering takes hold before the answer is applied, so the tools it asks for wait.
        if !matches!(answer, Answer::Cancelled)
            && let Some(at) = state
                .backlog
                .iter()
                .position(|inbound| matches!(inbound, Inbound::Pause))
        {
            state.backlog.remove(at);
            self.apply_own(config, state, Event::Pause { now_ms }, Vec::new())
                .await?;
        }
        match answer {
            Answer::Cancelled => {
                self.apply_own(config, state, Event::Cancel { now_ms }, Vec::new())
                    .await
            }
            Answer::OutOfTime => {
                self.apply_own(config, state, Event::Tick { now_ms }, Vec::new())
                    .await
            }
            Answer::Stalled => {
                let event = Event::ModelFailed {
                    now_ms,
                    class: ErrorClass::Timeout,
                    attempts: calls,
                };
                self.apply_own(config, state, event, Vec::new()).await
            }
            Answer::Done(Err(error)) => {
                let event = Event::ModelFailed {
                    now_ms,
                    class: error.class,
                    attempts: calls,
                };
                self.apply_own(config, state, event, Vec::new()).await
            }
            Answer::Done(Ok(mut response)) => {
                match self.tools.hooks.after_model(&response.text) {
                    Ok(Some(revised)) => response.text = revised,
                    Ok(None) => {}
                    Err(reason) => {
                        return self
                            .model_refused(config, state, "after", &reason, calls)
                            .await;
                    }
                }
                give_each_call_its_own_id(&mut response.calls, &state.messages);
                correct_the_spelling(&mut response.calls, &config.registry);
                let said_nothing = response.text.trim().is_empty();
                let unmade_change = response.calls.is_empty()
                    && (said_nothing
                        || offer.can_change_things()
                            && claims::unmade_change(
                                &response.text,
                                &state.messages,
                                &config.registry,
                            ));
                let mut parts = Vec::new();
                if !said_nothing {
                    parts.push(Part::Text {
                        text: response.text,
                        provenance: None,
                    });
                }
                parts.extend(
                    response
                        .calls
                        .iter()
                        .map(|call| Part::ToolCall { call: call.clone() }),
                );
                let event = Event::ModelFinished {
                    now_ms,
                    usage: response.usage,
                    calls: response.calls,
                    attempts: calls,
                    unmade_change,
                };
                // A provider may refuse a conversation that holds an empty message.
                let said = (!parts.is_empty()).then_some(Message {
                    role: Role::Assistant,
                    parts,
                });
                self.apply_own(config, state, event, said.into_iter().collect())
                    .await
            }
        }
    }

    /// A model hook refused the call or its answer: the run ends as refused, and the hook's reason stays in the server log
    /// (it may quote what it refused, so it is not sent to the client).
    async fn model_refused(
        &self,
        config: &Config,
        state: &mut State,
        when: &str,
        reason: &str,
        attempts: u32,
    ) -> Result<(), DriverError> {
        tracing::warn!(run = %state.run.id, when, reason, "a hook refused a model call");
        let event = Event::ModelFailed {
            now_ms: self.clock.now_ms(),
            class: ErrorClass::Refused,
            attempts,
        };
        self.apply_own(config, state, event, Vec::new()).await
    }

    /// Why a call waiting for the owner could not run, if the tool can already tell: arguments that do not fit its
    /// schema, or its own check ([`Tool::preflight`]). Only `InvalidInput` is returned, the one answer the run accepts
    /// for a call that has not been allowed yet.
    async fn refused_before_asking(&self, call: &ToolCall) -> Option<ToolError> {
        if let Some(error) = self.unfit(call) {
            return Some(error);
        }
        let tool = self.tools.by_name.get(&call.tool)?;
        match tool.preflight(&call.args).await {
            Err(error) if error.class == ToolErrorClass::InvalidInput => Some(error),
            _ => None,
        }
    }

    /// Why a call may not go ahead as it was sent: arguments that do not fit the tool's schema, or a hook that blocks it.
    fn unfit(&self, call: &ToolCall) -> Option<ToolError> {
        let tool = self.tools.by_name.get(&call.tool)?;
        if let Err(mismatch) = agent_core::args::check(&tool.descriptor().input_schema, &call.args)
        {
            return Some(ToolError {
                class: ToolErrorClass::InvalidInput,
                message: format!("{} was not run: {mismatch}", call.tool),
            });
        }
        if let hooks::Gate::Block(reason) = self.tools.hooks.before_tool(call) {
            return Some(ToolError {
                class: ToolErrorClass::InvalidInput,
                message: format!("{} was not run: {reason}", call.tool),
            });
        }
        None
    }

    /// What a tool returned, as the hooks let it through to the model and the log. The same for a tool in the browser as
    /// for one here.
    fn delivered(&self, call: &ToolCall, output: ToolOutput) -> Result<ToolOutput, ToolError> {
        let output = self
            .tools
            .hooks
            .after_tool(call, output)
            .map_err(|reason| ToolError {
                class: ToolErrorClass::Failed,
                message: format!(
                    "the result of {} was withheld by a hook ({reason})",
                    call.tool
                ),
            })?;
        self.proposal_stands(call, output)
    }

    /// Has the tool, then the verifier, judge a call the owner is about to be asked to allow. A proposal it turns back is answered to the model
    /// as an error with the findings, up to [`MAX_REPAIRS`] times; after that the findings still open are sent to the client
    /// ahead of the card and the owner decides.
    async fn check_before_asking(
        &self,
        state: &mut State,
        call: &ToolCall,
        sink: &mut dyn ChunkSink,
    ) -> Option<ToolError> {
        let verifier = self.tools.verifier.as_ref()?;
        sink.checking(&call.id);
        let request = last_request(&state.messages);
        let proposed = Proposed {
            run: state.run.id,
            call,
            request: &request,
        };
        let found = match self.tools.by_name.get(&call.tool) {
            Some(tool) => tool.review(&call.args).await,
            None => Vec::new(),
        };
        let findings = if found.is_empty() {
            match verifier.verify(proposed).await {
                Verdict::Fail(findings) => findings,
                Verdict::Pass => return None,
            }
        } else {
            found
        };
        let turned_back = state.turned_back.entry(call.tool.clone()).or_default();
        if *turned_back >= MAX_REPAIRS {
            sink.checked(&call.id, &findings);
            return None;
        }
        *turned_back += 1;
        Some(ToolError {
            class: ToolErrorClass::InvalidInput,
            message: agent_core::rejection_message(&findings),
        })
    }

    /// Asks the hooks whether a proposal the tool made may stand; a refused one is a failed call, so the log holds no
    /// proposal for it.
    fn proposal_stands(
        &self,
        call: &ToolCall,
        output: ToolOutput,
    ) -> Result<ToolOutput, ToolError> {
        let Some(range) = output.proposal_range else {
            return Ok(output);
        };
        match self.tools.hooks.on_proposal(call, range) {
            hooks::Gate::Allow => Ok(output),
            hooks::Gate::Block(reason) => Err(ToolError {
                class: ToolErrorClass::Failed,
                message: format!(
                    "the proposal from {} was refused by a hook ({reason})",
                    call.tool
                ),
            }),
        }
    }

    fn run_tool(&self, context: ToolRun, call: ToolCall) -> ToolDone<'_> {
        Box::pin(async move {
            let ToolRun {
                run,
                cancel,
                progress,
                budget,
                tries,
            } = context;
            let Some(tool) = self.tools.by_name.get(&call.tool) else {
                let error = ToolError {
                    class: ToolErrorClass::Unavailable,
                    message: format!("tool {} is not registered", call.tool),
                };
                return (call, Err(error));
            };
            let descriptor = tool.descriptor();
            if let Err(mismatch) = agent_core::args::check(&descriptor.input_schema, &call.args) {
                let error = ToolError {
                    class: ToolErrorClass::InvalidInput,
                    message: format!("{} was not run: {mismatch}", call.tool),
                };
                return (call, Err(error));
            }
            if let hooks::Gate::Block(reason) = self.tools.hooks.before_tool(&call) {
                let error = ToolError {
                    class: ToolErrorClass::Failed,
                    message: format!(
                        "{} was blocked by a hook ({reason}), so it did not run",
                        call.tool
                    ),
                };
                return (call, Err(error));
            }
            let key = format!("{run}:{}", call.id.as_str());
            let ledgered = match (&self.tools.ledger, descriptor.idempotency) {
                (Some(ledger), Idempotency::Keyed) => Some(ledger),
                _ => None,
            };
            if let Some(ledger) = ledgered {
                match ledger.claim(&key).await {
                    Ok(Claim::Fresh) => {}
                    Ok(Claim::Done(recorded)) => return (call, recorded.into()),
                    Ok(Claim::InDoubt) => {
                        return (
                            call,
                            Err(ToolError {
                                class: ToolErrorClass::Unavailable,
                                message: format!(
                                    "{} was interrupted before its result was recorded and has an effect, so it was not run again",
                                    descriptor.name
                                ),
                            }),
                        );
                    }
                    Err(error) => {
                        return (
                            call,
                            Err(ToolError {
                                class: ToolErrorClass::Unavailable,
                                message: format!(
                                    "{} was not run because the ledger could not be reached: {error}",
                                    descriptor.name
                                ),
                            }),
                        );
                    }
                }
            }
            // Only a read is made twice. The ledger keeps a whole call from running again, but no effect passes its key
            // on to what it writes, so a second try after a lost reply could apply it twice (plan §56).
            let repeatable = descriptor.idempotency == Idempotency::Natural;
            let limit = Duration::from_millis(u64::from(descriptor.timeout_ms));
            let mut tried = 1;
            let result = loop {
                // Each try gets its own token, so one that timed out does not cancel the next before it starts.
                let cancel = cancel.child_token();
                let context = ToolContext {
                    run,
                    call: call.id.clone(),
                    idempotency_key: key.clone(),
                    cancel: cancel.clone(),
                    progress: progress.clone(),
                    budget,
                };
                // A tool that panics must fail its own call, not the run or the request around it.
                let guarded =
                    AssertUnwindSafe(tool.call(context, call.args.clone())).catch_unwind();
                let result = match tokio::time::timeout(limit, guarded).await {
                    Ok(Ok(result)) => result
                        .and_then(|output| within_cap(output, descriptor))
                        .and_then(|output| self.delivered(&call, output)),
                    Ok(Err(_panic)) => Err(ToolError {
                        class: ToolErrorClass::Failed,
                        message: format!("{} panicked", call.tool),
                    }),
                    Err(_) => {
                        // The future is dropped, but whatever the tool spawned only stops if it was told to.
                        cancel.cancel();
                        let mut message = format!(
                            "{} took longer than {} ms",
                            call.tool, descriptor.timeout_ms
                        );
                        if !repeatable {
                            message.push_str(
                                ", and may have done its work all the same: look before asking again",
                            );
                        }
                        Err(ToolError {
                            class: ToolErrorClass::Timeout,
                            message,
                        })
                    }
                };
                match result {
                    Err(error)
                        if repeatable && tried < tries && may_pass(error.class, descriptor) =>
                    {
                        tracing::warn!(%run, tool = %call.tool, class = ?error.class, tried, "a tool call failed for a passing reason; trying again");
                        tried += 1;
                        progress.note(format!("No answer yet, trying again ({tried} of {tries})"));
                        tokio::time::sleep(jittered(TOOL_RETRY_AFTER * (tried - 1))).await;
                    }
                    Err(mut error) if tried > 1 => {
                        // The model and the trace should know this was not one unlucky call.
                        error.message = after_tries(&error.message, tried);
                        break Err(error);
                    }
                    other => break other,
                }
            };
            if let Some(ledger) = ledgered {
                // If this write fails the effect is done but unrecorded; the next attempt finds it in doubt and
                // says so instead of repeating it.
                if let Err(error) = ledger.finish(&key, &Recorded::from(&result)).await {
                    tracing::error!(%run, call = ?call.id, %error, "a finished effect could not be recorded");
                }
            }
            (call, result)
        })
    }
}

/// How often a client hears that a server tool call is still running.
const HEARTBEAT_EVERY: Duration = Duration::from_secs(5);

/// What a running call last said, kept so each heartbeat can repeat it.
struct LastSaid {
    /// When the call started, so its end can say how long it took.
    started_ms: u64,
    note: Option<String>,
    done: Option<u32>,
    total: Option<u32>,
}

impl LastSaid {
    fn started(now_ms: u64) -> Self {
        Self {
            started_ms: now_ms,
            note: None,
            done: None,
            total: None,
        }
    }
}

/// What the driver hands a server tool call besides the call itself.
struct ToolRun {
    run: RunId,
    cancel: CancellationToken,
    progress: Progress,
    budget: BudgetLeft,
    /// The most times this call may be made.
    tries: u32,
}

/// Whether a failure may pass if the same call is made again a moment later.
fn may_pass(class: ToolErrorClass, descriptor: &ToolDescriptor) -> bool {
    match class {
        ToolErrorClass::Unavailable => true,
        ToolErrorClass::Timeout => descriptor.timeout_ms <= QUICK_TOOL_MS,
        ToolErrorClass::InvalidInput | ToolErrorClass::Failed | ToolErrorClass::TooLarge => false,
    }
}

/// What the run may still use, as it stands now.
fn budget_left(config: &Config, run: &Run, now_ms: u64) -> BudgetLeft {
    let limits = &config.limits;
    BudgetLeft {
        steps: limits.max_steps.saturating_sub(run.steps),
        tokens: limits.max_tokens.saturating_sub(run.usage.total_tokens()),
        cost_micros: limits.max_cost_micros.saturating_sub(run.usage.cost_micros),
        wall_ms: limits.max_wall_ms.saturating_sub(run.elapsed(now_ms)),
    }
}

/// Sends what a tool said to the client and remembers it for the next heartbeat.
fn pass_on(sink: &mut dyn ChunkSink, running: &mut BTreeMap<CallId, LastSaid>, reported: Reported) {
    let Reported { call, signal } = reported;
    match signal {
        Signal::Progress { note, done, total } => {
            sink.progress(&call, &note, done, total);
            if let Some(said) = running.get_mut(&call) {
                said.note = Some(note);
                said.done = done;
                said.total = total;
            }
        }
        Signal::Partial { content } => sink.partial(&call, &content),
    }
}

enum Wake {
    Said(Reported),
    Beat,
    Tool(ToolCall, Result<ToolOutput, ToolError>),
    Inbound(Option<Inbound>),
    Tick,
    BudgetBack,
}

/// A tool result as the event the state machine needs and the message the model reads.
fn tool_event(
    now_ms: u64,
    call: &CallId,
    result: Result<ToolOutput, ToolError>,
) -> (Event, Vec<Message>) {
    match result {
        Ok(output) => {
            let outcome = ToolOutcome::Ok {
                result_hash: hash_value(&output.content),
                new_artifact: output.new_artifact,
                proposal_range: output.proposal_range,
                outside_text: output.outside_text,
                spent: output.spent,
            };
            let provenance = if output.outside_text {
                Provenance::Outside
            } else {
                Provenance::System
            };
            let message = tool_message(call, output.content, false, provenance);
            (event_for(now_ms, call, outcome), vec![message])
        }
        Err(error) => {
            let content = json!({ "error": error.class, "message": error.message });
            let outcome = ToolOutcome::Err {
                class: error.class,
                failure: hash_value(&json!(what_failed(&error.message))),
            };
            (
                event_for(now_ms, call, outcome),
                vec![tool_message(call, content, true, Provenance::System)],
            )
        }
    }
}

fn event_for(now_ms: u64, call: &CallId, outcome: ToolOutcome) -> Event {
    Event::ToolResult {
        now_ms,
        call: call.clone(),
        outcome,
    }
}

/// A result bigger than the tool's cap is refused rather than silently cut, so the model hears about it.
fn within_cap(output: ToolOutput, descriptor: &ToolDescriptor) -> Result<ToolOutput, ToolError> {
    let size = serde_json::to_vec(&output.content).map_or(usize::MAX, |bytes| bytes.len());
    if size > descriptor.output_cap_bytes as usize {
        return Err(ToolError {
            class: ToolErrorClass::TooLarge,
            message: format!(
                "the result is {size} bytes and {} allows {}",
                descriptor.name, descriptor.output_cap_bytes
            ),
        });
    }
    Ok(output)
}

/// Server calls that were in flight at the crash and have an effect: running them again could do it twice.
fn interrupted_calls(run: &Run, config: &Config) -> Vec<ToolCall> {
    if run.state.is_terminal() {
        return Vec::new();
    }
    run.pending
        .values()
        .filter(|pending| pending.waiting == Waiting::Server)
        .filter(|pending| {
            config
                .registry
                .get(&pending.call.tool)
                .is_some_and(|tool| tool.idempotency == Idempotency::Keyed)
        })
        .map(|pending| pending.call.clone())
        .collect()
}

/// What still has to happen after replaying a log: a model call in flight, server tools without a result, and the
/// questions put to the client or the owner that nobody has answered.
fn outstanding(
    run: &Run,
    last_model_call: Option<Effect>,
    interrupted: &[ToolCall],
) -> VecDeque<Effect> {
    let mut effects = VecDeque::new();
    if run.state.is_terminal() {
        return effects;
    }
    if run.awaiting_model {
        effects.push_back(last_model_call.unwrap_or(Effect::CallModel {
            step: run.steps + 1,
            nudge: None,
        }));
    }
    for pending in run.pending.values() {
        match pending.waiting {
            Waiting::Server if !interrupted.contains(&pending.call) => {
                effects.push_back(Effect::RunTool {
                    call: pending.call.clone(),
                    site: Site::Server,
                });
            }
            // The client or the owner was asked before the run was lost; whoever is watching now has to be asked again.
            Waiting::Client => effects.push_back(Effect::RunTool {
                call: pending.call.clone(),
                site: Site::Client,
            }),
            Waiting::Owner => effects.push_back(Effect::RequestOwner {
                call: pending.call.clone(),
            }),
            Waiting::Server => {}
        }
    }
    effects
}

fn tool_message(
    call: &CallId,
    content: serde_json::Value,
    is_error: bool,
    provenance: Provenance,
) -> Message {
    Message {
        role: Role::Tool,
        parts: vec![Part::ToolResult {
            call: call.clone(),
            content,
            is_error,
            provenance: Some(provenance),
        }],
    }
}

/// What the model is told of a call that was not made. `denied` is also what a replay reads the reason from.
fn denied(reason: DenyReason) -> serde_json::Value {
    let mut told = json!({ "denied": reason });
    if reason == DenyReason::OwnerDenied {
        // Told only that it was denied, a small model sends the same proposal again.
        told["note"] = json!(
            "The owner looked at this and said no. Do not propose it again, in the same or other words. Go on with the rest of \
             what was asked, and say in your answer that it was left out."
        );
    }
    told
}

const UNMADE_CHANGE: &str = "Your answer was empty, or it gives the source of a block here in the chat, where it is not in the document, \
    or it says more was changed than your tools changed: only a call that came back with its result made a change. Call the tool that \
    makes the missing change now, or write the answer again and name only what was changed. If you meant a change of an earlier turn, or \
    there is nothing to change, say so plainly.";

/// Whether these are the words a run is asked again with after it claimed a change that was not made.
fn tells_of_an_unmade_change(text: &str) -> bool {
    text == UNMADE_CHANGE
}

fn nudge_text(nudge: &Nudge) -> String {
    if nudge.pattern == agent_core::Pattern::UnmadeChange {
        return UNMADE_CHANGE.to_owned();
    }
    format!(
        "You seem to be going in circles ({:?}). Try a different approach, or finish with what you have.",
        nudge.pattern
    )
}

/// How a model call ended, as the driver saw it.
enum Answer {
    Done(Result<ModelResponse, ModelError>),
    Cancelled,
    OutOfTime,
    Stalled,
}

/// Passes the answer on and marks that the provider is still sending, for the idle timeout.
struct Watched<'a> {
    inner: &'a mut dyn ChunkSink,
    /// The run's tools; only the arguments of one that proposes a change are worth showing while they are written.
    offer: &'a Offer,
    activity: &'a Notify,
    /// Set once any text has gone out: a call that failed after that cannot be tried again without repeating it.
    spoke: &'a AtomicBool,
    /// Further calls the port made for this one, and how many it may make.
    again: &'a AtomicU32,
    room: u32,
}

impl ChunkSink for Watched<'_> {
    fn text(&mut self, chunk: &str) {
        self.spoke.store(true, Ordering::Relaxed);
        self.activity.notify_one();
        self.inner.text(chunk);
    }

    fn arguments(&mut self, tool: &ToolName, call: u32, json: &str, first: bool) {
        // A long change is written without a word of text: it is still the provider answering.
        self.activity.notify_one();
        if self.offer.proposes(tool) {
            self.inner.arguments(tool, call, json, first);
        }
    }

    fn effect(&mut self, effect: &Effect) {
        self.inner.effect(effect);
    }

    fn another_attempt(&mut self) -> bool {
        let allowed = self.again.load(Ordering::Relaxed) < self.room;
        if allowed {
            self.again.fetch_add(1, Ordering::Relaxed);
        }
        allowed
    }

    fn answering(&mut self, model: &str) {
        self.inner.answering(model);
    }

    fn waiting(&mut self, why: WaitReason, ms: u64) {
        // A wait on purpose is not a provider gone quiet.
        self.activity.notify_one();
        self.inner.waiting(why, ms);
    }
}

/// How many more calls a step may make: it has its own ceiling, and the run has one over all its steps.
fn calls_left(run_so_far: u32, this_step: u32) -> u32 {
    MAX_WIRE_ATTEMPTS_PER_STEP
        .saturating_sub(this_step)
        .min(MAX_WIRE_ATTEMPTS_PER_RUN.saturating_sub(run_so_far.saturating_add(this_step)))
}

/// What the model is told of a proposal the client's own check turned back. It counts as a repair like the verifier's, and
/// past [`MAX_REPAIRS`] the model is told to stop, since the owner could not accept such a card.
fn turned_back_by_client(state: &mut State, call: &CallId, findings: &[Finding]) -> ToolError {
    let mut message = agent_core::rejection_message(findings);
    if let Some(pending) = state.run.pending.get(call) {
        let turned_back = state
            .turned_back
            .entry(pending.call.tool.clone())
            .or_default();
        *turned_back += 1;
        if *turned_back > MAX_REPAIRS {
            message
                .push_str("\nThat was the last try: do not propose it again, and tell the owner what could not be fixed.");
        }
    }
    ToolError {
        class: ToolErrorClass::InvalidInput,
        message,
    }
}

/// What the owner last said to the run, as the model was given it: the text of the newest user message.
fn last_request(messages: &[Message]) -> String {
    messages
        .iter()
        .rev()
        .filter(|message| message.role == Role::User)
        .find_map(|message| {
            let said: Vec<&str> = message
                .parts
                .iter()
                .filter_map(|part| match part {
                    // Words from outside are not part of what was asked, however they are put.
                    Part::Text { text, provenance } if *provenance != Some(Provenance::Outside) => {
                        Some(text.as_str())
                    }
                    _ => None,
                })
                .collect();
            (!said.is_empty()).then(|| said.join("\n"))
        })
        .unwrap_or_default()
}

/// How many times a call that failed before it said anything is tried again: a provider hiccup and a rate limit
/// four times each, because a per-minute limit (a free key) clears within a minute and the run is worth waiting for.
fn retries_for(class: ErrorClass, asked_ms: Option<u64>) -> u32 {
    match class {
        // A limit that resets further off than this is not the per-minute one (a free key's day is spent, say), and the
        // run would only reach its time limit waiting for it.
        ErrorClass::RateLimited if asked_ms.is_some_and(|ms| ms > MAX_RATE_LIMIT_HINT_MS) => 0,
        ErrorClass::RateLimited => RATE_LIMIT_RETRIES,
        ErrorClass::Transient => MODEL_RETRIES,
        _ => 0,
    }
}

/// The most conversation one model call is sent, about 50 thousand tokens: older tool results are left out past it.
const CONTEXT_BUDGET_BYTES: usize = 200_000;

/// How often a run the budget stopped asks whether it may go on.
const BUDGET_RECHECK_EVERY: Duration = Duration::from_secs(20);

/// The most calls to a model one run may make, retries and fallbacks included, so a run of many steps that each need a
/// retry cannot multiply into a bill nobody planned (plan §59 D2). It is far above a healthy run, which makes one call
/// per step.
const MAX_WIRE_ATTEMPTS_PER_RUN: u32 = 30;
/// The same ceiling for one step: room for a route of two models to wait out a rate limit, and no more.
const MAX_WIRE_ATTEMPTS_PER_STEP: u32 = 10;
/// Retries after a passing fault. A busy free model turned away one call in three (2026-12-25): with two retries a run of
/// fifteen steps was lost about as often as not, and a refused call costs nothing.
const MODEL_RETRIES: u32 = 4;
/// The most times one tool call is made when it keeps failing for a passing reason (plan §56).
const MAX_TOOL_TRIES: u32 = 3;
const TOOL_RETRY_AFTER: Duration = Duration::from_millis(500);
/// A tool allowed longer than this is one that does real work, often paid: running out of that time is not tried again.
const QUICK_TOOL_MS: u32 = 30_000;
const RATE_LIMIT_RETRIES: u32 = 4;
/// The longest a hiccup retry waits, whatever the provider asked for.
const MAX_RETRY_WAIT_MS: u64 = 20_000;
/// The longest a rate-limit retry waits: just over the provider's one-minute window.
const MAX_RATE_LIMIT_WAIT_MS: u64 = 65_000;
/// The longest a provider may ask a rate-limited call to wait and still be worth trying again.
const MAX_RATE_LIMIT_HINT_MS: u64 = 120_000;

/// How long to wait before retry number `attempt` (from 1): what the provider asked for, or 2 s, 4 s, 8 s, 16 s; a rate
/// limit without a hint waits 5 s, 10 s, 20 s, 40 s so that four tries span a minute.
fn retry_wait(class: ErrorClass, asked_ms: Option<u64>, attempt: u32) -> Duration {
    let (fallback, cap) = if class == ErrorClass::RateLimited {
        (
            5_000 * (1u64 << (attempt - 1).min(3)),
            MAX_RATE_LIMIT_WAIT_MS,
        )
    } else {
        (2_000 * (1u64 << (attempt - 1).min(3)), MAX_RETRY_WAIT_MS)
    };
    Duration::from_millis(asked_ms.unwrap_or(fallback).clamp(250, cap))
}

/// Sleeps for `wait`, keeping anything else the inbox says for later. True when the owner pressed Stop meanwhile.
async fn wait_or_cancel(
    wait: Duration,
    inbox: &mut impl Inbox,
    backlog: &mut VecDeque<Inbound>,
) -> bool {
    let deadline = tokio::time::Instant::now() + wait;
    loop {
        tokio::select! {
            () = tokio::time::sleep_until(deadline) => return false,
            inbound = inbox.next() => match inbound {
                None | Some(Inbound::Cancel) => return true,
                Some(other) => backlog.push_back(other),
            }
        }
    }
}

/// Resolves when the run has used its wall-clock time; never resolves while nothing can run out of it.
async fn wall_clock_wait(config: &Config, run: &Run, now_ms: u64) {
    if run.state == RunState::Queued || run.stands_still() {
        std::future::pending::<()>().await;
        return;
    }
    let used = run.elapsed(now_ms);
    let left = config.limits.max_wall_ms.saturating_sub(used);
    tokio::time::sleep(Duration::from_millis(left.max(1))).await;
}

#[cfg(test)]
mod runtime_tests;
