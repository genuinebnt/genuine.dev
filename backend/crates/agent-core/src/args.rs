//! Checks a tool call's arguments against the tool's `input_schema` before the tool sees them (plan §62 B7), so every tool
//! gets well-formed input and the model gets one clear sentence when it sends something else.
//!
//! Tool schemas are small: an object with typed properties. This understands the part of JSON Schema they use (`type`,
//! `properties`, `required`, `additionalProperties: false`, `enum`, `items`, `minimum`, `maximum`, `minLength`,
//! `maxLength`, `minItems`, `maxItems`). A keyword it does not know is not checked; the tool's own parsing still runs.

use serde_json::Value;

/// Why the arguments do not fit the schema: where, and what was expected, in words the model can act on.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("{at}: {problem}")]
pub struct ArgsMismatch {
    /// Where in the arguments, like `args.limit` or `args.tags[2]`.
    pub at: String,
    /// What is wrong.
    pub problem: String,
}

/// Checks `value` against `schema`.
pub fn check(schema: &Value, value: &Value) -> Result<(), ArgsMismatch> {
    check_at(schema, value, "args")
}

fn mismatch(at: &str, problem: impl Into<String>) -> ArgsMismatch {
    ArgsMismatch {
        at: at.to_owned(),
        problem: problem.into(),
    }
}

fn check_at(schema: &Value, value: &Value, at: &str) -> Result<(), ArgsMismatch> {
    let Some(schema) = schema.as_object() else {
        return Ok(());
    };
    if let Some(expected) = schema.get("type") {
        let fits = match expected {
            Value::String(name) => is_type(value, name),
            Value::Array(names) => names
                .iter()
                .filter_map(Value::as_str)
                .any(|name| is_type(value, name)),
            _ => true,
        };
        if !fits {
            return Err(mismatch(
                at,
                format!("expected {}, got {}", type_words(expected), kind(value)),
            ));
        }
    }
    if let Some(Value::Array(allowed)) = schema.get("enum")
        && !allowed.contains(value)
    {
        let listed: Vec<String> = allowed.iter().map(Value::to_string).collect();
        return Err(mismatch(
            at,
            format!("must be one of {}", listed.join(", ")),
        ));
    }
    match value {
        Value::Object(fields) => check_object(schema, fields, at),
        Value::Array(items) => check_array(schema, items, at),
        Value::String(text) => check_length(schema, text.chars().count(), at, "characters"),
        Value::Number(number) => check_range(schema, number.as_f64(), at),
        Value::Null | Value::Bool(_) => Ok(()),
    }
}

fn check_object(
    schema: &serde_json::Map<String, Value>,
    fields: &serde_json::Map<String, Value>,
    at: &str,
) -> Result<(), ArgsMismatch> {
    let properties = schema.get("properties").and_then(Value::as_object);
    if let Some(Value::Array(required)) = schema.get("required") {
        for name in required.iter().filter_map(Value::as_str) {
            if !fields.contains_key(name) {
                return Err(mismatch(at, format!("missing required field `{name}`")));
            }
        }
    }
    for (name, field) in fields {
        let path = format!("{at}.{name}");
        match properties.and_then(|known| known.get(name)) {
            Some(field_schema) => check_at(field_schema, field, &path)?,
            None if schema.get("additionalProperties") == Some(&Value::Bool(false)) => {
                let known: Vec<&str> = properties
                    .map(|p| p.keys().map(String::as_str).collect())
                    .unwrap_or_default();
                return Err(mismatch(
                    at,
                    format!(
                        "unknown field `{name}`; the fields are {}",
                        known.join(", ")
                    ),
                ));
            }
            None => {}
        }
    }
    Ok(())
}

fn check_array(
    schema: &serde_json::Map<String, Value>,
    items: &[Value],
    at: &str,
) -> Result<(), ArgsMismatch> {
    check_length_with(schema, items.len(), at, "items", "minItems", "maxItems")?;
    if let Some(item_schema) = schema.get("items") {
        for (index, item) in items.iter().enumerate() {
            check_at(item_schema, item, &format!("{at}[{index}]"))?;
        }
    }
    Ok(())
}

fn check_length(
    schema: &serde_json::Map<String, Value>,
    length: usize,
    at: &str,
    unit: &str,
) -> Result<(), ArgsMismatch> {
    check_length_with(schema, length, at, unit, "minLength", "maxLength")
}

fn check_length_with(
    schema: &serde_json::Map<String, Value>,
    length: usize,
    at: &str,
    unit: &str,
    min_key: &str,
    max_key: &str,
) -> Result<(), ArgsMismatch> {
    let length = length as u64;
    if let Some(min) = schema.get(min_key).and_then(Value::as_u64)
        && length < min
    {
        return Err(mismatch(
            at,
            format!("must have at least {min} {unit}, has {length}"),
        ));
    }
    if let Some(max) = schema.get(max_key).and_then(Value::as_u64)
        && length > max
    {
        return Err(mismatch(
            at,
            format!("must have at most {max} {unit}, has {length}"),
        ));
    }
    Ok(())
}

fn check_range(
    schema: &serde_json::Map<String, Value>,
    number: Option<f64>,
    at: &str,
) -> Result<(), ArgsMismatch> {
    let Some(number) = number else {
        return Ok(());
    };
    if let Some(min) = schema.get("minimum").and_then(Value::as_f64)
        && number < min
    {
        return Err(mismatch(at, format!("must be at least {min}, is {number}")));
    }
    if let Some(max) = schema.get("maximum").and_then(Value::as_f64)
        && number > max
    {
        return Err(mismatch(at, format!("must be at most {max}, is {number}")));
    }
    Ok(())
}

fn is_type(value: &Value, name: &str) -> bool {
    match name {
        "object" => value.is_object(),
        "array" => value.is_array(),
        "string" => value.is_string(),
        "boolean" => value.is_boolean(),
        "null" => value.is_null(),
        "number" => value.is_number(),
        "integer" => value.as_i64().is_some() || value.as_u64().is_some(),
        _ => true,
    }
}

fn kind(value: &Value) -> &'static str {
    match value {
        Value::Null => "null",
        Value::Bool(_) => "a boolean",
        Value::Number(_) => "a number",
        Value::String(_) => "a string",
        Value::Array(_) => "a list",
        Value::Object(_) => "an object",
    }
}

fn type_words(expected: &Value) -> String {
    match expected {
        Value::String(name) => name.clone(),
        Value::Array(names) => names
            .iter()
            .filter_map(Value::as_str)
            .collect::<Vec<_>>()
            .join(" or "),
        other => other.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn schema() -> Value {
        json!({
            "type": "object",
            "properties": {
                "query": { "type": "string", "minLength": 1, "maxLength": 10 },
                "limit": { "type": "integer", "minimum": 1, "maximum": 20 },
                "mode": { "type": "string", "enum": ["fast", "deep"] },
                "tags": { "type": "array", "items": { "type": "string" }, "maxItems": 2 }
            },
            "required": ["query"],
            "additionalProperties": false
        })
    }

    #[test]
    fn arguments_that_fit_pass() {
        assert!(
            check(
                &schema(),
                &json!({ "query": "rust", "limit": 5, "mode": "fast", "tags": ["a"] })
            )
            .is_ok()
        );
    }

    #[test]
    fn a_missing_required_field_is_named() {
        let error = check(&schema(), &json!({ "limit": 5 })).expect_err("refused");
        assert_eq!(error.to_string(), "args: missing required field `query`");
    }

    #[test]
    fn a_wrong_type_says_what_was_expected_and_where() {
        let error = check(&schema(), &json!({ "query": "x", "limit": "5" })).expect_err("refused");
        assert_eq!(
            error.to_string(),
            "args.limit: expected integer, got a string"
        );
        let fractional =
            check(&schema(), &json!({ "query": "x", "limit": 2.5 })).expect_err("refused");
        assert_eq!(fractional.at, "args.limit");
    }

    #[test]
    fn an_unknown_field_is_refused_when_the_schema_closes_the_object() {
        let error = check(&schema(), &json!({ "query": "x", "sort": "new" })).expect_err("refused");
        assert!(error.problem.contains("unknown field `sort`"));
        assert!(check(&json!({ "type": "object" }), &json!({ "anything": 1 })).is_ok());
    }

    #[test]
    fn enums_ranges_lengths_and_list_items_are_checked() {
        assert!(check(&schema(), &json!({ "query": "x", "mode": "slow" })).is_err());
        assert!(check(&schema(), &json!({ "query": "x", "limit": 21 })).is_err());
        assert!(check(&schema(), &json!({ "query": "" })).is_err());
        assert!(check(&schema(), &json!({ "query": "x".repeat(11) })).is_err());
        assert!(check(&schema(), &json!({ "query": "x", "tags": ["a", "b", "c"] })).is_err());
        let item =
            check(&schema(), &json!({ "query": "x", "tags": ["a", 2] })).expect_err("refused");
        assert_eq!(item.at, "args.tags[1]");
    }

    #[test]
    fn arguments_that_are_not_an_object_are_refused() {
        let error = check(&schema(), &json!("rust")).expect_err("refused");
        assert_eq!(error.to_string(), "args: expected object, got a string");
    }
}
