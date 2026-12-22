//! One change to the details of many posts at once (Library, with posts selected).

use serde::Deserialize;
use serde_json::{Value, json};

use super::{Document, DomainError, Status, metadata_tags, metadata_topic, parse_tag};

/// What the owner asked to change on every selected document. A place in a series is not here: the series holds the order
/// of its parts, so that change is one write of the series (`PUT /admin/series/{slug}/parts`).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BulkChange {
    Topic(String),
    Tags {
        add: Vec<String>,
        remove: Vec<String>,
    },
    /// Whether going live emails the subscribers; only for what is not live yet.
    Email(bool),
}

impl BulkChange {
    /// The change with its tags in the stored spelling; refused when it says nothing or a tag cannot be one.
    pub fn parsed(self) -> Result<Self, DomainError> {
        let tags = |tags: Vec<String>| {
            tags.iter()
                .map(|tag| parse_tag(tag))
                .collect::<Result<Vec<_>, _>>()
        };
        match self {
            Self::Topic(topic) => Ok(Self::Topic(parse_tag(&topic)?)),
            Self::Tags { add, remove } => Ok(Self::Tags {
                add: tags(add)?,
                remove: tags(remove)?,
            }),
            Self::Email(_) => Ok(self),
        }
    }

    /// `doc`'s metadata after the change, or none when it already is that way.
    pub fn on(&self, doc: &Document) -> Option<Value> {
        let (key, value) = match self {
            Self::Topic(topic) => {
                (metadata_topic(&doc.metadata) != *topic).then(|| ("topic", json!(topic)))
            }
            Self::Tags { add, remove } => {
                let had = metadata_tags(&doc.metadata);
                let mut tags = had.clone();
                tags.retain(|tag| !remove.contains(tag));
                for tag in add {
                    if !tags.contains(tag) {
                        tags.push(tag.clone());
                    }
                }
                (tags != had).then(|| ("tags", json!(tags)))
            }
            Self::Email(send) => (doc.status() != Status::Published
                && doc.emails_subscribers() != *send)
                .then(|| ("notify", json!(send))),
        }?;
        let mut metadata = doc.metadata.clone();
        match metadata.as_object_mut() {
            Some(fields) => {
                fields.insert(key.to_owned(), value);
            }
            None => metadata = json!({ key: value }),
        }
        Some(metadata)
    }
}

#[cfg(test)]
mod tests {
    use time::OffsetDateTime;
    use uuid::Uuid;

    use super::*;
    use crate::domain::{Kind, Lifecycle};

    fn doc(metadata: Value, lifecycle: Lifecycle) -> Document {
        Document {
            id: Uuid::nil(),
            slug: "a-post".to_owned(),
            kind: Kind::Post,
            title: "A post".to_owned(),
            summary: None,
            body_markdown: String::new(),
            body_html: String::new(),
            reading_min: 1,
            lifecycle,
            cover_image: None,
            series: None,
            metadata,
            updated_at: OffsetDateTime::UNIX_EPOCH,
        }
    }

    #[test]
    fn tags_are_added_and_removed_and_the_rest_of_the_metadata_stays() {
        let change = BulkChange::Tags {
            add: vec![" Rust ".to_owned()],
            remove: vec!["draft-idea".to_owned()],
        }
        .parsed()
        .unwrap();
        let post = doc(
            json!({ "tags": ["draft-idea", "storage"], "due": "2027-01-04" }),
            Lifecycle::Draft,
        );
        assert_eq!(
            change.on(&post),
            Some(json!({ "tags": ["storage", "rust"], "due": "2027-01-04" }))
        );
        let already = doc(json!({ "tags": ["rust"] }), Lifecycle::Draft);
        assert_eq!(change.on(&already), None);
    }

    #[test]
    fn a_live_post_keeps_its_email_switch_because_its_email_is_out() {
        let quiet = BulkChange::Email(false);
        let live = Lifecycle::Published {
            at: OffsetDateTime::UNIX_EPOCH,
        };
        assert_eq!(quiet.on(&doc(json!({}), live)), None);
        assert_eq!(
            quiet.on(&doc(json!({}), Lifecycle::Draft)),
            Some(json!({ "notify": false }))
        );
        assert_eq!(
            BulkChange::Email(true).on(&doc(json!({}), Lifecycle::Draft)),
            None
        );
    }

    #[test]
    fn a_topic_already_set_is_no_change() {
        let change = BulkChange::Topic("systems".to_owned());
        assert_eq!(
            change.on(&doc(json!({ "topic": "systems" }), Lifecycle::Draft)),
            None
        );
        assert_eq!(
            change.on(&doc(json!({ "topic": "web" }), Lifecycle::Draft)),
            Some(json!({ "topic": "systems" }))
        );
    }
}
