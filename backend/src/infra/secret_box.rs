//! Encrypts credentials the owner types into Settings before they are stored.
//!
//! `site_settings` is a plain JSON table that backups and database dumps copy
//! around, so a token kept there in the clear travels with every copy. A sealed
//! value is useless without the server's key. Sealed strings are only ever read
//! back by the server and are never returned to a client or written to a log.

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use chacha20poly1305::aead::{Aead, Generate, KeyInit};
use chacha20poly1305::{ChaCha20Poly1305, Key, Nonce};
use sha2::{Digest, Sha256};

use crate::error::AppError;

const NONCE_BYTES: usize = 12;
/// Prefix that marks a sealed value and names the scheme, so a later change of
/// cipher can tell old values from new ones.
const PREFIX: &str = "sealed:v1:";

/// Encrypts `plaintext` under the server's secret key.
pub fn seal(plaintext: &str) -> Result<String, AppError> {
    seal_with(&server_key(), plaintext)
}

/// Decrypts a value produced by [`seal`]. Fails when the server key has changed.
pub fn open(sealed: &str) -> Result<String, AppError> {
    open_with(&server_key(), sealed)
}

/// The last four characters of a credential, which Settings shows so the owner can tell
/// which one is saved.
pub fn hint(plaintext: &str) -> String {
    let skip = plaintext.chars().count().saturating_sub(4);
    plaintext.chars().skip(skip).collect()
}

/// `SETTINGS_SECRET_KEY` when set, otherwise the JWT secret, so existing
/// installs encrypt without any new configuration. Rotating the key makes
/// stored credentials unreadable; the owner then types them again.
fn server_key() -> Key {
    let secret = std::env::var("SETTINGS_SECRET_KEY")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(crate::config::jwt_secret);
    let digest = Sha256::digest(format!("genuine.dev settings secret box v1:{secret}"));
    Key::from(digest)
}

fn seal_with(key: &Key, plaintext: &str) -> Result<String, AppError> {
    let cipher = ChaCha20Poly1305::new(key);
    let nonce = Nonce::generate();
    let ciphertext = cipher
        .encrypt(&nonce, plaintext.as_bytes())
        .map_err(|_| AppError::Config("could not encrypt the credential".to_owned()))?;
    let mut bytes = nonce.to_vec();
    bytes.extend(ciphertext);
    Ok(format!("{PREFIX}{}", STANDARD.encode(bytes)))
}

fn open_with(key: &Key, sealed: &str) -> Result<String, AppError> {
    let unreadable = || {
        AppError::Config(
            "the stored credential cannot be decrypted; enter it again in Settings".to_owned(),
        )
    };
    let encoded = sealed.strip_prefix(PREFIX).ok_or_else(unreadable)?;
    let bytes = STANDARD.decode(encoded).map_err(|_| unreadable())?;
    if bytes.len() <= NONCE_BYTES {
        return Err(unreadable());
    }
    let (nonce, ciphertext) = bytes.split_at(NONCE_BYTES);
    let nonce = Nonce::try_from(nonce).map_err(|_| unreadable())?;
    let plaintext = ChaCha20Poly1305::new(key)
        .decrypt(&nonce, ciphertext)
        .map_err(|_| unreadable())?;
    String::from_utf8(plaintext).map_err(|_| unreadable())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn key(seed: u8) -> Key {
        Key::from([seed; 32])
    }

    #[test]
    fn hint_shows_only_the_last_four_characters() {
        assert_eq!(hint("github_pat_secret"), "cret");
        assert_eq!(hint("ab"), "ab");
    }

    #[test]
    fn opens_what_it_sealed() {
        let sealed = seal_with(&key(1), "github_pat_secret").unwrap();
        assert_eq!(open_with(&key(1), &sealed).unwrap(), "github_pat_secret");
    }

    #[test]
    fn sealed_value_does_not_contain_the_plaintext() {
        let sealed = seal_with(&key(1), "github_pat_secret").unwrap();
        assert!(!sealed.contains("github_pat_secret"));
    }

    #[test]
    fn refuses_a_value_sealed_under_another_key() {
        let sealed = seal_with(&key(1), "token").unwrap();
        assert!(open_with(&key(2), &sealed).is_err());
    }

    #[test]
    fn refuses_a_tampered_or_unsealed_value() {
        let mut sealed = seal_with(&key(1), "token").unwrap();
        sealed.push('A');
        assert!(open_with(&key(1), &sealed).is_err());
        assert!(open_with(&key(1), "plain-token").is_err());
    }
}
