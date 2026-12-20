//! How uploaded images are stored (Settings → Media, docs/redesign board 27, M212), and whether
//! the editor insists on alt text. Closed choices only, so nothing needs validating.

use serde::{Deserialize, Serialize};

/// How hard the resized copies are compressed.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Quality {
    Compact,
    #[default]
    Balanced,
    Sharp,
}

impl Quality {
    pub fn webp(self) -> f32 {
        match self {
            Quality::Compact => 65.0,
            Quality::Balanced => 80.0,
            Quality::Sharp => 90.0,
        }
    }

    pub fn avif(self) -> u8 {
        match self {
            Quality::Compact => 45,
            Quality::Balanced => 60,
            Quality::Sharp => 75,
        }
    }
}

/// The widest an uploaded original is kept at; a wider one is scaled down when it arrives.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum MaxWidth {
    #[serde(rename = "1600")]
    W1600,
    #[serde(rename = "2400")]
    W2400,
    #[serde(rename = "3200")]
    W3200,
    /// Keeps the upload as it came.
    #[default]
    #[serde(rename = "original")]
    Original,
}

impl MaxWidth {
    pub fn pixels(self) -> Option<u32> {
        match self {
            MaxWidth::W1600 => Some(1600),
            MaxWidth::W2400 => Some(2400),
            MaxWidth::W3200 => Some(3200),
            MaxWidth::Original => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct MediaSettings {
    pub quality: Quality,
    pub max_width: MaxWidth,
    /// A JPEG is stored without its camera data, GPS position included.
    pub strip_location: bool,
    /// The editor's checks treat an image without alt text as an error, not a warning.
    pub alt_required: bool,
}

impl MediaSettings {
    pub const SETTINGS_KEY: &'static str = "media_settings";
}

impl Default for MediaSettings {
    /// What the pipeline did before the owner could choose: balanced copies, the original untouched.
    fn default() -> Self {
        Self {
            quality: Quality::Balanced,
            max_width: MaxWidth::Original,
            strip_location: false,
            alt_required: false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_empty_saved_blob_keeps_what_the_pipeline_always_did() {
        let saved: MediaSettings = serde_json::from_value(serde_json::json!({})).unwrap();
        assert_eq!(saved, MediaSettings::default());
        assert_eq!(saved.quality.webp(), 80.0);
        assert_eq!(saved.max_width.pixels(), None);
    }

    #[test]
    fn the_width_is_saved_as_the_number_the_owner_picked() {
        let saved: MediaSettings =
            serde_json::from_value(serde_json::json!({ "max_width": "2400" })).unwrap();
        assert_eq!(saved.max_width.pixels(), Some(2400));
    }
}
