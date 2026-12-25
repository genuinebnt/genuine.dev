//! The wire contract: what a host or a client may send to or receive from the harness.
//!
//! The contract is a versioned JSON Schema generated from the Rust types, committed as
//! `contract/agent-wire.schema.json` and checked for drift in CI, so a non-Rust client (the browser, another
//! app) is generated from the same source and a type change cannot go unnoticed.

/// Bumped when the wire shape changes. A removed or retyped field is a major bump; an added optional field is a minor one.
pub const CONTRACT_VERSION: &str = "0.14.0";

#[cfg(feature = "schema")]
mod export {
    use super::CONTRACT_VERSION;
    use crate::{Effect, Event, Frame, Limits, Message, Policy, Run, StopReason, ToolDescriptor};
    use schemars::generate::SchemaSettings;
    use serde_json::{Value, json};

    /// The whole wire contract as one JSON document with a `$defs` entry per public wire type.
    pub fn wire_schema() -> Value {
        let mut generator = SchemaSettings::draft2020_12().into_generator();
        let roots = [
            ("Event", generator.subschema_for::<Event>()),
            ("Effect", generator.subschema_for::<Effect>()),
            ("Frame", generator.subschema_for::<Frame>()),
            ("Run", generator.subschema_for::<Run>()),
            ("Message", generator.subschema_for::<Message>()),
            ("Policy", generator.subschema_for::<Policy>()),
            ("Limits", generator.subschema_for::<Limits>()),
            ("StopReason", generator.subschema_for::<StopReason>()),
            (
                "ToolDescriptor",
                generator.subschema_for::<ToolDescriptor>(),
            ),
        ];
        let definitions = generator.take_definitions(true);
        let entry_points: serde_json::Map<String, Value> = roots
            .into_iter()
            .map(|(name, schema)| (name.to_owned(), Value::from(schema)))
            .collect();
        json!({
            "$schema": "https://json-schema.org/draft/2020-12/schema",
            "title": "agent-wire",
            "version": CONTRACT_VERSION,
            "entryPoints": entry_points,
            "$defs": definitions,
        })
    }
}

#[cfg(feature = "schema")]
pub use export::wire_schema;

#[cfg(all(test, feature = "schema"))]
mod tests {
    use super::*;

    const COMMITTED: &str = include_str!("../contract/agent-wire.schema.json");

    #[allow(clippy::expect_used)] // test helper
    fn rendered() -> String {
        let mut text = serde_json::to_string_pretty(&wire_schema()).expect("schema serialises");
        text.push('\n');
        text
    }

    #[test]
    fn committed_contract_matches_the_types() {
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/contract/agent-wire.schema.json"
        );
        if std::env::var_os("UPDATE_CONTRACT").is_some() {
            std::fs::write(path, rendered()).expect("write contract");
            return;
        }
        assert_eq!(
            COMMITTED,
            rendered(),
            "wire types changed: bump CONTRACT_VERSION if the shape is not backward compatible, then run with UPDATE_CONTRACT=1"
        );
    }

    #[test]
    fn contract_declares_its_version() {
        assert_eq!(wire_schema()["version"], CONTRACT_VERSION);
    }
}
