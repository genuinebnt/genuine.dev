//! Raster image generation for posts (AGENT-PLAN §68 N15, board A5): off until the owner switches it on, with its own
//! provider key and a daily cap. Vector options (the SVG tool, the cover catalogue) stay the default and need none of this.
//!
//! The key is stored sealed (see `infra::secret_box`) and a client only ever sees its last four characters.

use serde::{Deserialize, Serialize};

use super::DomainError;

/// `site_settings` key the settings live under.
pub const SETTINGS_KEY: &str = "image_generation";

const DEFAULT_DAILY_CAP: u32 = 10;
const MAX_DAILY_CAP: u32 = 100;
const DEFAULT_COST_CENTS: f64 = 4.0;
const MAX_COST_CENTS: f64 = 100.0;
/// A request asks for at most this many pictures, the board's "one to three cards".
pub const MAX_PER_REQUEST: u32 = 3;
const DEFAULT_MODEL: &str = "gpt-image-1";

/// What a picture is for; the provider is asked for a size that crops to it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ImageKind {
    /// The post's cover.
    Header,
    /// A picture inside the text.
    Inline,
}

impl ImageKind {
    /// The `WIDTHxHEIGHT` the provider is asked for.
    pub fn size(self) -> &'static str {
        match self {
            Self::Header => "1536x1024",
            Self::Inline => "1024x1024",
        }
    }
}

/// The owner's image settings as stored.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct ImageSettings {
    /// The switch. Off, the editor offers only the vector options.
    pub on: bool,
    /// Pictures allowed per UTC day.
    pub daily_cap: u32,
    /// An OpenAI-compatible images endpoint; the default is OpenAI's.
    pub base_url: Option<String>,
    /// The provider's model name.
    pub model: String,
    /// What the provider charges per picture, in cents, for the cost shown on a card and the usage log.
    pub cost_cents_each: f64,
    /// The provider key, sealed.
    pub sealed_key: Option<String>,
    /// The last four characters of the key, so the owner can tell which one is stored.
    pub key_hint: Option<String>,
}

impl Default for ImageSettings {
    fn default() -> Self {
        Self {
            on: false,
            daily_cap: DEFAULT_DAILY_CAP,
            base_url: None,
            model: DEFAULT_MODEL.to_owned(),
            cost_cents_each: DEFAULT_COST_CENTS,
            sealed_key: None,
            key_hint: None,
        }
    }
}

/// Why a generation request is refused before any provider is called.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ImageRefusal {
    /// The switch is off.
    Off,
    /// No provider key is stored.
    NoKey,
    /// The request would pass today's cap.
    CapReached {
        /// Pictures made today.
        used: u32,
        /// Pictures allowed today.
        cap: u32,
    },
    /// The request asks for none, or more than one request may.
    BadCount,
}

impl ImageSettings {
    /// Whether `count` more pictures may be made when `used_today` already were.
    pub fn admit(&self, used_today: u32, count: u32) -> Result<(), ImageRefusal> {
        if !self.on {
            return Err(ImageRefusal::Off);
        }
        if self.sealed_key.is_none() {
            return Err(ImageRefusal::NoKey);
        }
        if count == 0 || count > MAX_PER_REQUEST {
            return Err(ImageRefusal::BadCount);
        }
        if used_today.saturating_add(count) > self.daily_cap {
            return Err(ImageRefusal::CapReached {
                used: used_today,
                cap: self.daily_cap,
            });
        }
        Ok(())
    }

    /// Rules a saved value must keep.
    pub fn validate(&self) -> Result<(), DomainError> {
        if !(1..=MAX_DAILY_CAP).contains(&self.daily_cap) {
            return Err(DomainError::Validation(format!(
                "the daily cap is 1 to {MAX_DAILY_CAP} pictures"
            )));
        }
        if !(0.0..=MAX_COST_CENTS).contains(&self.cost_cents_each) {
            return Err(DomainError::Validation(format!(
                "the cost per picture is 0 to {MAX_COST_CENTS} cents"
            )));
        }
        if self.model.trim().is_empty() {
            return Err(DomainError::Validation("name the image model".into()));
        }
        if let Some(url) = &self.base_url
            && !url.starts_with("https://")
        {
            return Err(DomainError::Validation(
                "the image endpoint must start with https://".into(),
            ));
        }
        if self.on && self.sealed_key.is_none() {
            return Err(DomainError::Validation(
                "image generation needs its provider key before it can be switched on".into(),
            ));
        }
        Ok(())
    }
}

/// What a client sees: everything but the key.
#[derive(Debug, Clone, Serialize)]
pub struct ImageSettingsView {
    pub on: bool,
    pub daily_cap: u32,
    pub base_url: Option<String>,
    pub model: String,
    pub cost_cents_each: f64,
    pub key_hint: Option<String>,
}

impl From<&ImageSettings> for ImageSettingsView {
    fn from(settings: &ImageSettings) -> Self {
        Self {
            on: settings.on,
            daily_cap: settings.daily_cap,
            base_url: settings.base_url.clone(),
            model: settings.model.clone(),
            cost_cents_each: settings.cost_cents_each,
            key_hint: settings.key_hint.clone(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ready() -> ImageSettings {
        ImageSettings {
            on: true,
            sealed_key: Some("sealed".into()),
            ..ImageSettings::default()
        }
    }

    #[test]
    fn it_is_off_by_default() {
        assert_eq!(ImageSettings::default().admit(0, 1), Err(ImageRefusal::Off));
    }

    #[test]
    fn it_refuses_without_a_key_even_when_switched_on() {
        let settings = ImageSettings {
            on: true,
            ..ImageSettings::default()
        };
        assert_eq!(settings.admit(0, 1), Err(ImageRefusal::NoKey));
        assert!(settings.validate().is_err());
    }

    #[test]
    fn the_cap_counts_pictures_not_requests() {
        let settings = ready();
        assert_eq!(settings.admit(7, 3), Ok(()));
        assert_eq!(
            settings.admit(8, 3),
            Err(ImageRefusal::CapReached { used: 8, cap: 10 })
        );
    }

    #[test]
    fn a_request_asks_for_one_to_three() {
        assert_eq!(ready().admit(0, 0), Err(ImageRefusal::BadCount));
        assert_eq!(ready().admit(0, 4), Err(ImageRefusal::BadCount));
    }

    #[test]
    fn an_endpoint_must_be_https() {
        let settings = ImageSettings {
            base_url: Some("http://example.com".into()),
            ..ready()
        };
        assert!(settings.validate().is_err());
    }
}
