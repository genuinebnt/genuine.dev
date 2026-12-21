//! Who a save is from, for the revision it writes (docs/AGENT-PLAN.md §39): the assistant (named by the run header it sends),
//! or the owner, as autosave, as a version put back, or as a plain save.

use axum::http::HeaderMap;
use uuid::Uuid;

use crate::domain::{RevisionAuthor, RevisionSource};

/// What the revision of one save says about where it came from.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Origin {
    pub source: RevisionSource,
    pub run: Option<Uuid>,
}

impl Origin {
    /// The server decides `agent`: a request that names the assistant's run, or says it is the assistant's edit, is. Anything
    /// else may say `autosave` or `restore` about itself and is the owner's otherwise.
    pub fn of_request(
        headers: &HeaderMap,
        claimed_source: Option<&str>,
        author: RevisionAuthor,
    ) -> Self {
        let run = headers
            .get(crate::infra::agent::ASSISTANT_RUN_HEADER)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| Uuid::parse_str(value.trim()).ok());
        if run.is_some() || author == RevisionAuthor::Assistant {
            return Self {
                source: RevisionSource::Agent,
                run,
            };
        }
        Self {
            source: RevisionSource::from_client(claimed_source),
            run: None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    fn with_run(run: &str) -> HeaderMap {
        let mut headers = HeaderMap::new();
        headers.insert(
            crate::infra::agent::ASSISTANT_RUN_HEADER,
            HeaderValue::from_str(run).expect("header"),
        );
        headers
    }

    #[test]
    fn the_assistants_run_header_makes_a_save_the_agents_whatever_the_body_claims() {
        let run = Uuid::now_v7();

        let origin = Origin::of_request(
            &with_run(&run.to_string()),
            Some("autosave"),
            RevisionAuthor::You,
        );

        assert_eq!(
            origin,
            Origin {
                source: RevisionSource::Agent,
                run: Some(run)
            }
        );
    }

    #[test]
    fn a_browser_save_is_the_owners_and_may_call_itself_autosave_or_restore_but_not_agent() {
        let headers = HeaderMap::new();

        assert_eq!(
            Origin::of_request(&headers, Some("autosave"), RevisionAuthor::You).source,
            RevisionSource::Autosave
        );
        assert_eq!(
            Origin::of_request(&headers, Some("restore"), RevisionAuthor::You).source,
            RevisionSource::Restore
        );
        assert_eq!(
            Origin::of_request(&headers, Some("agent"), RevisionAuthor::You).source,
            RevisionSource::Owner
        );
    }
}
