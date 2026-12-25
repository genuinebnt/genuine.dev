//! Data in a model's answer.

use serde::de::DeserializeOwned;

/// The JSON object in `answer`, whatever the model put around it, or what is wrong in words it can act on.
pub fn object_in<T: DeserializeOwned>(answer: &str) -> Result<T, String> {
    between(answer, '{', '}', "a JSON object")
}

/// The JSON array in `answer`, in the same way.
pub fn array_in<T: DeserializeOwned>(answer: &str) -> Result<Vec<T>, String> {
    between(answer, '[', ']', "a JSON array")
}

fn between<T: DeserializeOwned>(
    answer: &str,
    open: char,
    close: char,
    what: &str,
) -> Result<T, String> {
    let json = answer
        .find(open)
        .zip(answer.rfind(close))
        .and_then(|(start, end)| answer.get(start..=end))
        .ok_or_else(|| format!("there is not {what} in the answer."))?;
    serde_json::from_str(json).map_err(|error| format!("the JSON does not fit: {error}."))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    #[test]
    fn data_is_found_inside_whatever_the_model_wrote_around_it() {
        let answer = "Here it is:\n```json\n[{\"title\":\"T\"}]\n```";

        assert_eq!(object_in::<Value>(answer).expect("read")["title"], "T");
        assert_eq!(array_in::<Value>(answer).expect("read").len(), 1);
        assert!(array_in::<Value>("] no [").is_err());
        assert!(object_in::<Value>("no plan").is_err());
    }
}
