//! WebAuthn verification for passkeys: registration (what the browser made) and sign-in
//! (a signature over a fresh challenge), checked against the W3C Level 2 steps this site needs.
//!
//! Scope on purpose: one relying party, ES256 (P-256) keys only, attestation `none`. The
//! owner registers their own devices, so there is no authenticator to vet; what matters is
//! that a sign-in proves possession of the registered private key, on this site's origin, for
//! this challenge, with the user verified (a passkey replaces the passphrase, so presence alone
//! is not enough). Pure functions over bytes, with no IO, so every refusal below is unit-tested.

use aws_lc_rs::digest::{SHA256, digest};
use aws_lc_rs::signature::{ECDSA_P256_SHA256_ASN1, UnparsedPublicKey};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use ciborium::value::Value;
use serde::Deserialize;

/// The site a passkey belongs to. A passkey made for another origin is refused, which is what
/// makes a look-alike page unable to use it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RelyingParty {
    /// The registrable host, e.g. `blog.example.com`: what the authenticator scopes the key to.
    pub id: String,
    /// `https://blog.example.com`, no trailing slash.
    pub origin: String,
}

impl RelyingParty {
    /// Reads the relying party from the site's public URL (`SITE_URL`).
    pub fn from_site_url(site_url: &str) -> Option<Self> {
        let origin = site_url.trim().trim_end_matches('/');
        let (scheme, rest) = origin.split_once("://")?;
        if scheme != "https" && scheme != "http" {
            return None;
        }
        let host = rest
            .split(['/', ':'])
            .next()
            .filter(|host| !host.is_empty())?;
        Some(Self {
            id: host.to_owned(),
            origin: origin.to_owned(),
        })
    }
}

/// Why a registration or sign-in was refused. Callers show one generic message; the variant is
/// for the log and the tests.
#[derive(Debug, PartialEq, Eq, thiserror::Error)]
pub enum WebauthnError {
    #[error("the client data is not what the browser sends")]
    ClientData,
    #[error("the ceremony type does not match")]
    WrongCeremony,
    #[error("the challenge was not issued, or was already used")]
    UnknownChallenge,
    #[error("the origin is not this site")]
    WrongOrigin,
    #[error("the authenticator data is malformed")]
    Malformed,
    #[error("the key is scoped to another site")]
    WrongRelyingParty,
    #[error("the authenticator did not confirm presence and the user")]
    NotUserVerified,
    #[error("only ES256 passkeys are supported")]
    UnsupportedKey,
    #[error("the signature does not match")]
    BadSignature,
    #[error("the signature counter went backwards, so the key may be cloned")]
    CounterWentBackwards,
}

/// A credential read out of a registration, ready to store.
#[derive(Debug, PartialEq, Eq)]
pub struct NewCredential {
    pub credential_id: Vec<u8>,
    /// SEC1 uncompressed point (`04 || x || y`), the form the verifier takes.
    pub public_key: Vec<u8>,
    pub sign_count: u32,
}

const FLAG_PRESENT: u8 = 0x01;
const FLAG_VERIFIED: u8 = 0x04;
const FLAG_ATTESTED: u8 = 0x40;

#[derive(Deserialize)]
struct ClientData {
    #[serde(rename = "type")]
    kind: String,
    challenge: String,
    origin: String,
    #[serde(rename = "crossOrigin", default)]
    cross_origin: bool,
}

/// Checks the part of `clientDataJSON` both ceremonies share and hands the challenge to
/// `take_challenge`, which must accept each issued challenge exactly once.
fn check_client_data(
    relying_party: &RelyingParty,
    client_data_json: &[u8],
    ceremony: &str,
    take_challenge: impl FnOnce(&[u8]) -> bool,
) -> Result<(), WebauthnError> {
    let data: ClientData =
        serde_json::from_slice(client_data_json).map_err(|_| WebauthnError::ClientData)?;
    if data.kind != ceremony {
        return Err(WebauthnError::WrongCeremony);
    }
    if data.cross_origin || data.origin != relying_party.origin {
        return Err(WebauthnError::WrongOrigin);
    }
    let challenge = URL_SAFE_NO_PAD
        .decode(data.challenge.as_bytes())
        .map_err(|_| WebauthnError::ClientData)?;
    if !take_challenge(&challenge) {
        return Err(WebauthnError::UnknownChallenge);
    }
    Ok(())
}

/// The fixed head of authenticator data: who it is for, what the user did, and the counter.
struct AuthData<'a> {
    flags: u8,
    sign_count: u32,
    /// Attested credential data and extensions, present only at registration.
    rest: &'a [u8],
}

fn parse_auth_data<'a>(
    relying_party: &RelyingParty,
    bytes: &'a [u8],
) -> Result<AuthData<'a>, WebauthnError> {
    if bytes.len() < 37 {
        return Err(WebauthnError::Malformed);
    }
    let expected = digest(&SHA256, relying_party.id.as_bytes());
    if bytes[..32] != *expected.as_ref() {
        return Err(WebauthnError::WrongRelyingParty);
    }
    let flags = bytes[32];
    if flags & FLAG_PRESENT == 0 || flags & FLAG_VERIFIED == 0 {
        return Err(WebauthnError::NotUserVerified);
    }
    let sign_count = u32::from_be_bytes([bytes[33], bytes[34], bytes[35], bytes[36]]);
    Ok(AuthData {
        flags,
        sign_count,
        rest: &bytes[37..],
    })
}

/// Reads a COSE_Key and returns the P-256 point as SEC1, refusing any other key type.
fn sec1_from_cose(key: &Value) -> Result<Vec<u8>, WebauthnError> {
    let Value::Map(entries) = key else {
        return Err(WebauthnError::UnsupportedKey);
    };
    let field = |label: i128| {
        entries
            .iter()
            .find(|(k, _)| matches!(k, Value::Integer(i) if i128::from(*i) == label))
            .map(|(_, v)| v)
    };
    let integer = |label| match field(label) {
        Some(Value::Integer(i)) => Some(i128::from(*i)),
        _ => None,
    };
    let coordinate = |label| match field(label) {
        Some(Value::Bytes(bytes)) if bytes.len() == 32 => Some(bytes.as_slice()),
        _ => None,
    };
    // kty 2 = EC2, alg -7 = ES256, crv 1 = P-256.
    if integer(1) != Some(2) || integer(3) != Some(-7) || integer(-1) != Some(1) {
        return Err(WebauthnError::UnsupportedKey);
    }
    let (Some(x), Some(y)) = (coordinate(-2), coordinate(-3)) else {
        return Err(WebauthnError::UnsupportedKey);
    };
    let mut point = Vec::with_capacity(65);
    point.push(0x04);
    point.extend_from_slice(x);
    point.extend_from_slice(y);
    Ok(point)
}

/// Verifies what `navigator.credentials.create` returned and reads the new credential out of it.
pub fn verify_registration(
    relying_party: &RelyingParty,
    client_data_json: &[u8],
    attestation_object: &[u8],
    take_challenge: impl FnOnce(&[u8]) -> bool,
) -> Result<NewCredential, WebauthnError> {
    check_client_data(
        relying_party,
        client_data_json,
        "webauthn.create",
        take_challenge,
    )?;
    let attestation: Value =
        ciborium::from_reader(attestation_object).map_err(|_| WebauthnError::Malformed)?;
    let auth_data = match &attestation {
        Value::Map(entries) => entries
            .iter()
            .find(|(k, _)| matches!(k, Value::Text(name) if name == "authData"))
            .and_then(|(_, v)| match v {
                Value::Bytes(bytes) => Some(bytes.as_slice()),
                _ => None,
            }),
        _ => None,
    }
    .ok_or(WebauthnError::Malformed)?;
    let head = parse_auth_data(relying_party, auth_data)?;
    if head.flags & FLAG_ATTESTED == 0 {
        return Err(WebauthnError::Malformed);
    }
    // aaguid (16), credential id length (2), the id, then the COSE key.
    let rest = head.rest;
    if rest.len() < 18 {
        return Err(WebauthnError::Malformed);
    }
    let id_len = usize::from(u16::from_be_bytes([rest[16], rest[17]]));
    let id_end = 18 + id_len;
    if id_len == 0 || id_len > 1023 || rest.len() < id_end {
        return Err(WebauthnError::Malformed);
    }
    let key: Value =
        ciborium::from_reader(&rest[id_end..]).map_err(|_| WebauthnError::Malformed)?;
    Ok(NewCredential {
        credential_id: rest[18..id_end].to_vec(),
        public_key: sec1_from_cose(&key)?,
        sign_count: head.sign_count,
    })
}

/// Verifies a sign-in assertion against the stored key and returns the counter to store.
/// A counter that does not move forward is refused unless the authenticator never counts
/// (both zero, as synced passkeys do).
pub fn verify_assertion(
    relying_party: &RelyingParty,
    public_key: &[u8],
    stored_sign_count: u32,
    client_data_json: &[u8],
    authenticator_data: &[u8],
    signature: &[u8],
    take_challenge: impl FnOnce(&[u8]) -> bool,
) -> Result<u32, WebauthnError> {
    check_client_data(
        relying_party,
        client_data_json,
        "webauthn.get",
        take_challenge,
    )?;
    let head = parse_auth_data(relying_party, authenticator_data)?;
    let mut signed = authenticator_data.to_vec();
    signed.extend_from_slice(digest(&SHA256, client_data_json).as_ref());
    UnparsedPublicKey::new(&ECDSA_P256_SHA256_ASN1, public_key)
        .verify(&signed, signature)
        .map_err(|_| WebauthnError::BadSignature)?;
    let counts = head.sign_count != 0 || stored_sign_count != 0;
    if counts && head.sign_count <= stored_sign_count {
        return Err(WebauthnError::CounterWentBackwards);
    }
    Ok(head.sign_count)
}

#[cfg(test)]
mod tests {
    use super::*;
    use aws_lc_rs::rand::SystemRandom;
    use aws_lc_rs::signature::{ECDSA_P256_SHA256_ASN1_SIGNING, EcdsaKeyPair, KeyPair};

    const CHALLENGE: &[u8] = b"a-challenge-of-some-length-32-bytes";

    fn site() -> RelyingParty {
        RelyingParty::from_site_url("https://blog.example.com/").unwrap()
    }

    fn key_pair() -> EcdsaKeyPair {
        let rng = SystemRandom::new();
        let pkcs8 = EcdsaKeyPair::generate_pkcs8(&ECDSA_P256_SHA256_ASN1_SIGNING, &rng).unwrap();
        EcdsaKeyPair::from_pkcs8(&ECDSA_P256_SHA256_ASN1_SIGNING, pkcs8.as_ref()).unwrap()
    }

    fn client_data(kind: &str, origin: &str) -> Vec<u8> {
        serde_json::json!({
            "type": kind,
            "challenge": URL_SAFE_NO_PAD.encode(CHALLENGE),
            "origin": origin,
        })
        .to_string()
        .into_bytes()
    }

    fn auth_data(rp_id: &str, flags: u8, count: u32, attested: Option<&EcdsaKeyPair>) -> Vec<u8> {
        let mut bytes = digest(&SHA256, rp_id.as_bytes()).as_ref().to_vec();
        bytes.push(flags);
        bytes.extend_from_slice(&count.to_be_bytes());
        if let Some(pair) = attested {
            bytes.extend_from_slice(&[0; 16]);
            bytes.extend_from_slice(&4u16.to_be_bytes());
            bytes.extend_from_slice(b"cred");
            let point = pair.public_key().as_ref();
            let cose = Value::Map(vec![
                (Value::Integer(1.into()), Value::Integer(2.into())),
                (Value::Integer(3.into()), Value::Integer((-7).into())),
                (Value::Integer((-1).into()), Value::Integer(1.into())),
                (
                    Value::Integer((-2).into()),
                    Value::Bytes(point[1..33].to_vec()),
                ),
                (
                    Value::Integer((-3).into()),
                    Value::Bytes(point[33..65].to_vec()),
                ),
            ]);
            ciborium::into_writer(&cose, &mut bytes).unwrap();
        }
        bytes
    }

    fn attestation(auth_data: Vec<u8>) -> Vec<u8> {
        let object = Value::Map(vec![
            (Value::Text("fmt".into()), Value::Text("none".into())),
            (Value::Text("attStmt".into()), Value::Map(vec![])),
            (Value::Text("authData".into()), Value::Bytes(auth_data)),
        ]);
        let mut bytes = Vec::new();
        ciborium::into_writer(&object, &mut bytes).unwrap();
        bytes
    }

    fn issued(challenge: &[u8]) -> bool {
        challenge == CHALLENGE
    }

    fn sign(pair: &EcdsaKeyPair, auth_data: &[u8], client_data_json: &[u8]) -> Vec<u8> {
        let mut signed = auth_data.to_vec();
        signed.extend_from_slice(digest(&SHA256, client_data_json).as_ref());
        pair.sign(&SystemRandom::new(), &signed)
            .unwrap()
            .as_ref()
            .to_vec()
    }

    #[test]
    fn registration_returns_the_credential_id_key_and_counter() {
        let pair = key_pair();
        let credential = verify_registration(
            &site(),
            &client_data("webauthn.create", "https://blog.example.com"),
            &attestation(auth_data("blog.example.com", 0x45, 0, Some(&pair))),
            issued,
        )
        .unwrap();
        assert_eq!(credential.credential_id, b"cred");
        assert_eq!(credential.public_key, pair.public_key().as_ref());
        assert_eq!(credential.sign_count, 0);
    }

    #[test]
    fn registration_from_another_origin_or_site_is_refused() {
        let pair = key_pair();
        let phishing = verify_registration(
            &site(),
            &client_data("webauthn.create", "https://blog-example.com"),
            &attestation(auth_data("blog.example.com", 0x45, 0, Some(&pair))),
            issued,
        );
        assert_eq!(phishing, Err(WebauthnError::WrongOrigin));
        let other_rp = verify_registration(
            &site(),
            &client_data("webauthn.create", "https://blog.example.com"),
            &attestation(auth_data("evil.example.com", 0x45, 0, Some(&pair))),
            issued,
        );
        assert_eq!(other_rp, Err(WebauthnError::WrongRelyingParty));
    }

    #[test]
    fn registration_with_a_challenge_nobody_issued_is_refused() {
        let pair = key_pair();
        let result = verify_registration(
            &site(),
            &client_data("webauthn.create", "https://blog.example.com"),
            &attestation(auth_data("blog.example.com", 0x45, 0, Some(&pair))),
            |_| false,
        );
        assert_eq!(result, Err(WebauthnError::UnknownChallenge));
    }

    #[test]
    fn a_sign_in_is_accepted_and_returns_the_new_counter() {
        let pair = key_pair();
        let data = client_data("webauthn.get", "https://blog.example.com");
        let auth = auth_data("blog.example.com", 0x05, 7, None);
        let signature = sign(&pair, &auth, &data);
        let count = verify_assertion(
            &site(),
            pair.public_key().as_ref(),
            3,
            &data,
            &auth,
            &signature,
            issued,
        );
        assert_eq!(count, Ok(7));
    }

    #[test]
    fn a_sign_in_without_user_verification_is_refused() {
        let pair = key_pair();
        let data = client_data("webauthn.get", "https://blog.example.com");
        let auth = auth_data("blog.example.com", 0x01, 7, None);
        let signature = sign(&pair, &auth, &data);
        let result = verify_assertion(
            &site(),
            pair.public_key().as_ref(),
            3,
            &data,
            &auth,
            &signature,
            issued,
        );
        assert_eq!(result, Err(WebauthnError::NotUserVerified));
    }

    #[test]
    fn a_signature_from_another_key_is_refused() {
        let (stored, intruder) = (key_pair(), key_pair());
        let data = client_data("webauthn.get", "https://blog.example.com");
        let auth = auth_data("blog.example.com", 0x05, 7, None);
        let signature = sign(&intruder, &auth, &data);
        let result = verify_assertion(
            &site(),
            stored.public_key().as_ref(),
            3,
            &data,
            &auth,
            &signature,
            issued,
        );
        assert_eq!(result, Err(WebauthnError::BadSignature));
    }

    #[test]
    fn a_counter_that_does_not_advance_is_refused_unless_it_never_counts() {
        let pair = key_pair();
        let data = client_data("webauthn.get", "https://blog.example.com");
        let replayed = auth_data("blog.example.com", 0x05, 3, None);
        let signature = sign(&pair, &replayed, &data);
        let result = verify_assertion(
            &site(),
            pair.public_key().as_ref(),
            3,
            &data,
            &replayed,
            &signature,
            issued,
        );
        assert_eq!(result, Err(WebauthnError::CounterWentBackwards));

        let never_counts = auth_data("blog.example.com", 0x05, 0, None);
        let signature = sign(&pair, &never_counts, &data);
        let result = verify_assertion(
            &site(),
            pair.public_key().as_ref(),
            0,
            &data,
            &never_counts,
            &signature,
            issued,
        );
        assert_eq!(result, Ok(0));
    }

    #[test]
    fn a_registration_ceremony_cannot_be_replayed_as_a_sign_in() {
        let pair = key_pair();
        let data = client_data("webauthn.create", "https://blog.example.com");
        let auth = auth_data("blog.example.com", 0x05, 7, None);
        let signature = sign(&pair, &auth, &data);
        let result = verify_assertion(
            &site(),
            pair.public_key().as_ref(),
            3,
            &data,
            &auth,
            &signature,
            issued,
        );
        assert_eq!(result, Err(WebauthnError::WrongCeremony));
    }

    #[test]
    fn the_relying_party_is_the_host_of_the_site_url() {
        let local = RelyingParty::from_site_url("http://localhost:3000").unwrap();
        assert_eq!(local.id, "localhost");
        assert_eq!(local.origin, "http://localhost:3000");
        assert_eq!(RelyingParty::from_site_url("not a url"), None);
    }
}
