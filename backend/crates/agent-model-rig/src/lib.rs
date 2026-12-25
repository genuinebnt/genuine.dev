//! The model adapter: implements [`agent_ports::ModelPort`] on `rig-core`.
//!
//! The harness decides when to call the model, which tools exist and whether a call may run, so this adapter makes exactly
//! one provider call per step and never executes a tool or loops. Text is forwarded to the sink as it streams, and so are the
//! arguments of a call while the model writes them; the folded
//! reply carries the tool calls and the usage.

#![forbid(unsafe_code)]
#![deny(missing_docs)]

mod errors;
mod wire;

use std::collections::HashMap;
use std::sync::Arc;

use agent_core::ToolName;
use agent_ports::{
    BoxFuture, ChunkSink, FileSource, ModelError, ModelPort, ModelRequest, ModelResponse,
};
use futures_util::StreamExt;
use rig_core::DynModel;
use rig_core::completion::OnUnsupported;
use rig_core::message::AssistantContent;
use rig_core::operation::Completion;
use rig_core::streaming::{Item, Part as RigPart, PartKind, StreamEvent};

pub use errors::classify;
pub use rig_core::completion::Effort;
pub use wire::{
    FileBytes, Pricing, Reads, RepeatedFields, Tokens, file_as_content, from_rig_response,
    harness_tool_name, to_rig_request, wire_tool_name,
};

/// How hard the model is to think about a step; `None` leaves it to the provider's own default.
type EffortOf = Arc<dyn Fn(&ModelRequest) -> Option<Effort> + Send + Sync>;

/// A rig completion model as the harness's [`ModelPort`].
#[derive(Clone)]
pub struct RigModel {
    model: DynModel<Completion>,
    max_tokens: Option<u64>,
    pricing: Option<Pricing>,
    effort: Option<EffortOf>,
    files: Option<(Arc<dyn FileSource>, Reads)>,
}

impl RigModel {
    /// Wraps `model`. The host builds it from its own settings, so keys and base URLs never reach this crate.
    pub fn new(model: DynModel<Completion>) -> Self {
        Self {
            model,
            max_tokens: None,
            pricing: None,
            effort: None,
            files: None,
        }
    }

    /// Caps what one step may produce.
    pub fn with_max_tokens(mut self, max_tokens: u64) -> Self {
        self.max_tokens = Some(max_tokens);
        self
    }

    /// Prices steps at `pricing`, whatever the provider's client works out for them.
    pub fn with_pricing(mut self, pricing: Pricing) -> Self {
        self.pricing = Some(pricing);
        self
    }

    /// Says for each step how hard the model is to think. A model that has no such level answers as if nothing was said.
    pub fn with_effort(
        mut self,
        effort_of: impl Fn(&ModelRequest) -> Option<Effort> + Send + Sync + 'static,
    ) -> Self {
        self.effort = Some(Arc::new(effort_of));
        self
    }

    /// Lets the model be shown the files messages point at, read from `source`, of the kinds in `reads`. Without this, or
    /// for another kind, the model is told in words that it cannot see the file.
    pub fn with_files(mut self, source: Arc<dyn FileSource>, reads: Reads) -> Self {
        self.files = Some((source, reads));
        self
    }

    async fn bytes_of_files(&self, request: &ModelRequest) -> Result<FileBytes, ModelError> {
        let mut found = FileBytes::new();
        let Some((source, reads)) = &self.files else {
            return Ok(found);
        };
        for file in wire::files_in(request).filter(|file| reads.takes(&file.media_type)) {
            if found.contains_key(&file.id) {
                continue;
            }
            if let Some(bytes) = source.read(&file.id).await.map_err(wire::unknown)? {
                found.insert(file.id.clone(), bytes);
            }
        }
        Ok(found)
    }

    async fn step(
        &self,
        request: ModelRequest,
        sink: &mut dyn ChunkSink,
    ) -> Result<ModelResponse, ModelError> {
        let mut rig_request = to_rig_request(
            &request,
            self.max_tokens,
            self.bytes_of_files(&request).await?,
        )?;
        if let Some(effort) = self.effort.as_ref().and_then(|of| of(&request)) {
            rig_request.options = rig_request
                .options
                .reasoning(effort)
                .on_unsupported(OnUnsupported::Ignore);
        }
        let mut stream = self
            .model
            .stream(rig_request)
            .map_err(|error| classify(&error))?;
        // The arguments as they were sent. The folded reply holds them parsed, where a field sent twice has become one.
        let mut sent = HashMap::new();
        let mut repeated = RepeatedFields::new();
        // The calls this answer has opened, in the order the harness counts them.
        let mut opened: Vec<(RigPart, Option<ToolName>, bool)> = Vec::new();
        while let Some(item) = stream.next().await {
            match item.map_err(|error| classify(&error))? {
                Item::Event(StreamEvent::Text { text, .. }) => sink.text(&text),
                Item::Event(StreamEvent::Start {
                    part,
                    kind: PartKind::ToolCall,
                    name,
                }) => {
                    let tool = name.and_then(|name| harness_tool_name(name.as_str()));
                    opened.push((part, tool, true));
                }
                Item::Event(StreamEvent::Arguments { part, json }) => {
                    let call = opened.iter().position(|(open, ..)| *open == part);
                    if let Some(call) = call
                        && let (_, Some(tool), first) = &mut opened[call]
                    {
                        let call = u32::try_from(call).unwrap_or(u32::MAX);
                        sink.arguments(tool, call, &json, std::mem::take(first));
                    }
                    sent.entry(part).or_insert_with(String::new).push_str(&json);
                }
                Item::Event(StreamEvent::End {
                    part,
                    content: AssistantContent::ToolCall(call),
                }) => {
                    if let Some(json) = sent.remove(&part)
                        && agent_core::args::repeated_field(&json).is_some()
                    {
                        repeated.insert(call.id.wire().into_owned(), json);
                    }
                }
                _ => {}
            }
        }
        let response = stream.finish().await.map_err(|error| classify(&error))?;
        from_rig_response(&response, self.pricing, &repeated)
    }
}

impl ModelPort for RigModel {
    fn complete<'a>(
        &'a self,
        request: ModelRequest,
        sink: &'a mut dyn ChunkSink,
    ) -> BoxFuture<'a, Result<ModelResponse, ModelError>> {
        Box::pin(self.step(request, sink))
    }
}
