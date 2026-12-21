//! The guestbook (Community board): a short note a reader leaves for the owner.

use super::DomainError;

pub const MAX_NAME: usize = 80;
pub const MAX_NOTE: usize = 600;
const MAX_EMAIL: usize = 254;

/// The owner's public answer under a note: trimmed, and empty means "no reply".
pub fn parse_reply(text: &str) -> Result<Option<String>, DomainError> {
    let text = text.trim();
    if text.chars().count() > MAX_NOTE {
        return Err(DomainError::Validation(format!(
            "a reply is at most {MAX_NOTE} characters"
        )));
    }
    Ok((!text.is_empty()).then(|| text.to_owned()))
}

/// A note as a reader submitted it. The email is optional and only for the owner to reply.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GuestbookNote {
    name: String,
    email: Option<String>,
    body: String,
}

impl GuestbookNote {
    pub fn parse(name: &str, email: &str, body: &str) -> Result<Self, DomainError> {
        let name = name.trim();
        let body = body.trim();
        let email = email.trim();
        if name.is_empty() || name.chars().count() > MAX_NAME {
            return Err(DomainError::Validation(format!(
                "a name is 1-{MAX_NAME} characters"
            )));
        }
        if body.is_empty() || body.chars().count() > MAX_NOTE {
            return Err(DomainError::Validation(format!(
                "a note is 1-{MAX_NOTE} characters"
            )));
        }
        let email = match email {
            "" => None,
            address if is_plausible_email(address) => Some(address.to_owned()),
            _ => {
                return Err(DomainError::Validation(
                    "that email does not look right".into(),
                ));
            }
        };
        Ok(Self {
            name: name.to_owned(),
            email,
            body: body.to_owned(),
        })
    }

    pub fn name(&self) -> &str {
        &self.name
    }

    pub fn email(&self) -> Option<&str> {
        self.email.as_deref()
    }

    pub fn body(&self) -> &str {
        &self.body
    }
}

pub(crate) fn is_plausible_email(address: &str) -> bool {
    address.len() <= MAX_EMAIL
        && !address.contains(char::is_whitespace)
        && address
            .split_once('@')
            .is_some_and(|(local, domain)| !local.is_empty() && domain.contains('.'))
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_reply_is_trimmed_and_an_empty_one_clears_it() {
        assert_eq!(
            parse_reply("  Yes, next.  ").unwrap().as_deref(),
            Some("Yes, next.")
        );
        assert_eq!(parse_reply("   ").unwrap(), None);
        assert!(parse_reply(&"x".repeat(MAX_NOTE + 1)).is_err());
    }

    use super::*;

    #[test]
    fn trims_fields_and_treats_a_blank_email_as_none() {
        let note = GuestbookNote::parse("  Ada ", "  ", " Hello! ").unwrap();
        assert_eq!(note.name(), "Ada");
        assert_eq!(note.email(), None);
        assert_eq!(note.body(), "Hello!");
    }

    #[test]
    fn rejects_an_empty_or_overlong_name_and_note() {
        assert!(GuestbookNote::parse(" ", "", "hi").is_err());
        assert!(GuestbookNote::parse(&"n".repeat(MAX_NAME + 1), "", "hi").is_err());
        assert!(GuestbookNote::parse("Ada", "", "  ").is_err());
        assert!(GuestbookNote::parse("Ada", "", &"b".repeat(MAX_NOTE + 1)).is_err());
        assert!(GuestbookNote::parse(&"n".repeat(MAX_NAME), "", &"b".repeat(MAX_NOTE)).is_ok());
    }

    #[test]
    fn accepts_a_real_looking_email_and_rejects_the_rest() {
        assert!(GuestbookNote::parse("Ada", "ada@example.com", "hi").is_ok());
        for bad in ["ada", "@example.com", "ada@example", "a da@example.com"] {
            assert!(GuestbookNote::parse("Ada", bad, "hi").is_err(), "{bad}");
        }
    }
}
