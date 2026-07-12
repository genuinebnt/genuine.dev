//! A `#rrggbb` colour literal, shared by theme and topic validation.

/// `true` when `value` is a bare `#` followed by exactly six hex digits.
pub(crate) fn valid_hex(value: &str) -> bool {
    value
        .strip_prefix('#')
        .is_some_and(|hex| hex.len() == 6 && hex.chars().all(|c| c.is_ascii_hexdigit()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_a_six_digit_hex_literal() {
        assert!(valid_hex("#00d4a4"));
        assert!(valid_hex("#FFFFFF"));
    }

    #[test]
    fn rejects_anything_else() {
        assert!(!valid_hex("00d4a4"), "missing #");
        assert!(!valid_hex("#00d4a"), "too short");
        assert!(!valid_hex("#gggggg"), "not hex digits");
        assert!(!valid_hex("red"), "named colour");
    }
}
