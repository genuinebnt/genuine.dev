//! A stable hash of JSON values, used to recognise "the same call" and "the same result".
//!
//! It must give the same number in every process and every version, because run logs are replayed, so
//! it is FNV-1a over a canonical text form (object keys sorted) rather than anything seeded.

use serde_json::Value;

const OFFSET: u64 = 0xcbf2_9ce4_8422_2325;
const PRIME: u64 = 0x0100_0000_01b3;

/// FNV-1a over raw bytes.
pub fn fnv1a(bytes: &[u8]) -> u64 {
    let mut hash = OFFSET;
    for byte in bytes {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(PRIME);
    }
    hash
}

fn write_canonical(value: &Value, out: &mut String) {
    match value {
        Value::Null => out.push_str("null"),
        Value::Bool(b) => out.push_str(if *b { "true" } else { "false" }),
        Value::Number(n) => out.push_str(&n.to_string()),
        Value::String(s) => {
            // serde_json's own escaping keeps this unambiguous.
            out.push_str(&Value::String(s.clone()).to_string());
        }
        Value::Array(items) => {
            out.push('[');
            for (index, item) in items.iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                write_canonical(item, out);
            }
            out.push(']');
        }
        Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort();
            out.push('{');
            for (index, key) in keys.into_iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                out.push_str(&Value::String(key.clone()).to_string());
                out.push(':');
                if let Some(inner) = map.get(key) {
                    write_canonical(inner, out);
                }
            }
            out.push('}');
        }
    }
}

/// The canonical text of a JSON value: no whitespace, object keys in sorted order.
pub fn canonical_json(value: &Value) -> String {
    let mut out = String::new();
    write_canonical(value, &mut out);
    out
}

/// A stable 64-bit hash of a JSON value, independent of key order and formatting.
pub fn hash_value(value: &Value) -> u64 {
    fnv1a(canonical_json(value).as_bytes())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn key_order_does_not_change_the_hash() {
        assert_eq!(
            hash_value(&json!({"a": 1, "b": [1, 2]})),
            hash_value(&json!({"b": [1, 2], "a": 1}))
        );
    }

    #[test]
    fn different_values_hash_differently() {
        assert_ne!(hash_value(&json!({"a": 1})), hash_value(&json!({"a": 2})));
    }

    #[test]
    fn the_canonical_text_separates_every_item_and_field_once() {
        let value = json!({ "b": [1, 2, 3], "a": "x" });
        assert_eq!(canonical_json(&value), r#"{"a":"x","b":[1,2,3]}"#);
    }

    #[test]
    fn hash_is_pinned_so_replays_stay_valid() {
        // If this changes, every stored run log's repeated-call detection changes with it.
        assert_eq!(hash_value(&json!({"q": "x"})), 0xabce_d0b2_c17f_db8c);
    }
}
