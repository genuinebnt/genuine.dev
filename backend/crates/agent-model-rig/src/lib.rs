//! The model adapter: implements [`agent_ports::ModelPort`] on `rig-core`.
//!
//! The harness decides when to call the model, which tools exist and whether a call may run, so this adapter makes exactly
//! one provider call per step and never executes a tool or loops. Text is forwarded to the sink as it streams; the folded
//! reply carries the tool calls and the usage.

#![forbid(unsafe_code)]
#![deny(missing_docs)]

mod errors;
mod wire;

use agent_ports::{BoxFuture, ChunkSink, ModelError, ModelPort, ModelRequest, ModelResponse};
use futures_util::StreamExt;
use rig_core::DynModel;
use rig_core::operation::Completion;
use rig_core::streaming::{Item, StreamEvent};

pub use errors::classify;
pub use wire::{Pricing, from_rig_response, harness_tool_name, to_rig_request, wire_tool_name};

/// A rig completion model as the harness's [`ModelPort`].
#[derive(Clone)]
pub struct RigModel {
    model: DynModel<Completion>,
    max_tokens: Option<u64>,
    pricing: Option<Pricing>,
}

impl RigModel {
    /// Wraps `model`. The host builds it from its own settings, so keys and base URLs never reach this crate.
    pub fn new(model: DynModel<Completion>) -> Self {
        Self {
            model,
            max_tokens: None,
            pricing: None,
        }
    }

    /// Caps what one step may produce.
    pub fn with_max_tokens(mut self, max_tokens: u64) -> Self {
        self.max_tokens = Some(max_tokens);
        self
    }

    /// Prices steps for providers that report tokens but no cost.
    pub fn with_pricing(mut self, pricing: Pricing) -> Self {
        self.pricing = Some(pricing);
        self
    }

    async fn step(
        &self,
        request: ModelRequest,
        sink: &mut dyn ChunkSink,
    ) -> Result<ModelResponse, ModelError> {
        let rig_request = to_rig_request(&request, self.max_tokens)?;
        let mut stream = self
            .model
            .stream(rig_request)
            .map_err(|error| classify(&error))?;
        while let Some(item) = stream.next().await {
            if let Item::Event(StreamEvent::Text { text, .. }) =
                item.map_err(|error| classify(&error))?
            {
                sink.text(&text);
            }
        }
        let response = stream.finish().await.map_err(|error| classify(&error))?;
        from_rig_response(&response, self.pricing)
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
