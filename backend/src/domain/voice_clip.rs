//! A recording of the owner speaking to the assistant: 16 kHz mono 16-bit WAV, the one format the browser sends whatever
//! device it runs on, and one every speech model reads.

use crate::domain::DomainError;

const SAMPLE_RATE: u32 = 16_000;
const BYTES_PER_SECOND: usize = SAMPLE_RATE as usize * 2;
/// The longest recording taken.
pub const MAX_SECONDS: usize = 180;
/// The size of the largest valid request, header included.
pub const MAX_BYTES: usize = MAX_SECONDS * BYTES_PER_SECOND + HEADER_BYTES;
const HEADER_BYTES: usize = 44;

/// A checked recording.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VoiceClip(Vec<u8>);

impl VoiceClip {
    /// Accepts the plain 44-byte-header WAV the browser writes and nothing else.
    pub fn parse(wav: Vec<u8>) -> Result<Self, DomainError> {
        let refuse = |why: &str| DomainError::Validation(why.to_owned());
        let short = |at: usize| {
            wav.get(at..at + 2)
                .map(|b| u16::from_le_bytes([b[0], b[1]]))
        };
        let long = |at: usize| {
            wav.get(at..at + 4)
                .map(|b| u32::from_le_bytes([b[0], b[1], b[2], b[3]]))
        };
        let is_wav = wav.starts_with(b"RIFF")
            && wav.get(8..16) == Some(b"WAVEfmt ")
            && wav.get(36..40) == Some(b"data");
        let is_plain_speech = short(20) == Some(1)
            && short(22) == Some(1)
            && long(24) == Some(SAMPLE_RATE)
            && short(34) == Some(16);
        if !is_wav || !is_plain_speech {
            return Err(refuse("the recording is not in the expected format"));
        }
        if wav.len() > MAX_BYTES {
            return Err(refuse("the recording is longer than three minutes"));
        }
        // A tenth of a second holds no word; it is a button pressed twice.
        if wav.len() - HEADER_BYTES < BYTES_PER_SECOND / 10 {
            return Err(refuse("the recording is empty"));
        }
        Ok(Self(wav))
    }

    pub fn into_bytes(self) -> Vec<u8> {
        self.0
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// `seconds` of silence as the browser writes it.
    pub(crate) fn silence(seconds: usize, rate: u32) -> Vec<u8> {
        let data = seconds * rate as usize * 2;
        let mut wav = Vec::with_capacity(HEADER_BYTES + data);
        wav.extend(b"RIFF");
        wav.extend((data as u32 + 36).to_le_bytes());
        wav.extend(b"WAVEfmt ");
        wav.extend(16u32.to_le_bytes());
        wav.extend(1u16.to_le_bytes());
        wav.extend(1u16.to_le_bytes());
        wav.extend(rate.to_le_bytes());
        wav.extend((rate * 2).to_le_bytes());
        wav.extend(2u16.to_le_bytes());
        wav.extend(16u16.to_le_bytes());
        wav.extend(b"data");
        wav.extend((data as u32).to_le_bytes());
        wav.resize(HEADER_BYTES + data, 0);
        wav
    }

    #[test]
    fn a_recording_is_taken_up_to_three_minutes() {
        assert!(VoiceClip::parse(silence(1, SAMPLE_RATE)).is_ok());
        assert!(VoiceClip::parse(silence(MAX_SECONDS, SAMPLE_RATE)).is_ok());
        assert!(VoiceClip::parse(silence(MAX_SECONDS + 1, SAMPLE_RATE)).is_err());
    }

    #[test]
    fn anything_but_the_browsers_own_format_is_refused() {
        assert!(VoiceClip::parse(silence(1, 44_100)).is_err());
        assert!(VoiceClip::parse(b"RIFF".to_vec()).is_err());
        assert!(VoiceClip::parse(silence(0, SAMPLE_RATE)).is_err());
    }
}
