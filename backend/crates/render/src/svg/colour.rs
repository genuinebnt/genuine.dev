//! Colours in a pasted SVG, and the site's theme token each one is closest to.

use crate::access::themes::THEMES;

/// How far (redmean distance, 0 to about 765) a colour may be from a token and still be called that token. Exact matches are 0;
/// the same hue a shade away is under 60. Beyond it the colour is the designer's own and stays as it is.
const MAX_DISTANCE: f64 = 60.0;

/// The themes a paste is matched against: the default family, light and dark, which the site's pages are drawn in.
const MATCHED_THEMES: usize = 2;

const NAMED: [(&str, u32); 8] = [
    ("white", 0xffffff),
    ("black", 0x000000),
    ("red", 0xff0000),
    ("green", 0x008000),
    ("blue", 0x0000ff),
    ("gray", 0x808080),
    ("grey", 0x808080),
    ("yellow", 0xffff00),
];

/// A colour value as RGB. Anything that is not an opaque literal (`none`, `currentColor`, `var(...)`, `url(...)`, an alpha
/// colour) is `None`, because there is nothing to map.
pub(super) fn parse(value: &str) -> Option<u32> {
    let value = value.trim().to_ascii_lowercase();
    if let Some(hex) = value.strip_prefix('#') {
        if !hex.chars().all(|c| c.is_ascii_hexdigit()) {
            return None;
        }
        return match hex.len() {
            3 => {
                let digits: Vec<u32> = hex.chars().filter_map(|c| c.to_digit(16)).collect();
                Some(digits.iter().fold(0, |acc, d| (acc << 8) | (d << 4) | d))
            }
            6 => u32::from_str_radix(hex, 16).ok(),
            _ => None,
        };
    }
    if let Some(inside) = value
        .strip_prefix("rgb(")
        .and_then(|rest| rest.strip_suffix(')'))
    {
        let parts: Vec<&str> = inside
            .split([',', ' '])
            .filter(|part| !part.is_empty())
            .collect();
        if parts.len() != 3 {
            return None;
        }
        let mut rgb = 0u32;
        for part in parts {
            let channel = match part.strip_suffix('%') {
                Some(percent) => (percent.parse::<f64>().ok()? * 2.55).round(),
                None => part.parse::<f64>().ok()?,
            };
            if !(0.0..=255.0).contains(&channel) {
                return None;
            }
            rgb = (rgb << 8) | channel as u32;
        }
        return Some(rgb);
    }
    NAMED
        .iter()
        .find(|(name, _)| *name == value)
        .map(|(_, rgb)| *rgb)
}

fn distance(a: u32, b: u32) -> f64 {
    let channel = |rgb: u32, shift: u32| f64::from((rgb >> shift) & 0xff);
    let red_mean = (channel(a, 16) + channel(b, 16)) / 2.0;
    let (dr, dg, db) = (
        channel(a, 16) - channel(b, 16),
        channel(a, 8) - channel(b, 8),
        channel(a, 0) - channel(b, 0),
    );
    ((2.0 + red_mean / 256.0) * dr * dr
        + 4.0 * dg * dg
        + (2.0 + (255.0 - red_mean) / 256.0) * db * db)
        .sqrt()
}

/// The token a colour is close enough to, as `var(--name)`.
pub(super) fn nearest_token(rgb: u32) -> Option<String> {
    let mut best: Option<(f64, &str)> = None;
    for theme in THEMES.iter().take(MATCHED_THEMES) {
        let candidates = theme
            .tokens
            .iter()
            .copied()
            .chain([("bg", theme.bg), ("panel", theme.panel)]);
        for (name, value) in candidates {
            let gap = distance(rgb, value);
            if gap <= MAX_DISTANCE && best.is_none_or(|(current, _)| gap < current) {
                best = Some((gap, name));
            }
        }
    }
    best.map(|(_, name)| format!("var(--{name})"))
}

/// `#rrggbb`, the form the report shows.
pub(super) fn hex(rgb: u32) -> String {
    format!("#{rgb:06x}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_hex_short_hex_rgb_and_names_and_ignores_what_is_not_a_plain_colour() {
        assert_eq!(parse("#E79E6B"), Some(0xe79e6b));
        assert_eq!(parse("#fff"), Some(0xffffff));
        assert_eq!(parse("rgb(231, 158, 107)"), Some(0xe79e6b));
        assert_eq!(parse("White"), Some(0xffffff));
        for plain in [
            "none",
            "currentColor",
            "var(--acc)",
            "url(#a)",
            "#12345678",
            "transparent",
        ] {
            assert_eq!(parse(plain), None, "{plain}");
        }
    }

    #[test]
    fn maps_a_theme_colour_and_a_near_miss_to_its_token_and_leaves_a_distant_colour() {
        assert_eq!(nearest_token(0xe79e6b).as_deref(), Some("var(--acc)"));
        assert_eq!(nearest_token(0xe49c6a).as_deref(), Some("var(--acc)"));
        assert_eq!(nearest_token(0x9b4805).as_deref(), Some("var(--acc)"));
        assert_eq!(nearest_token(0x00ffff), None);
    }
}
