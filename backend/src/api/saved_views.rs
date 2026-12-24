//! The Library's saved views: named filters the owner re-applies. Admin-only.

use axum::Json;
use axum::extract::{Query, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, Noted};
use crate::infra::saved_views::{PgSavedViewRepository, StoredSavedView};

const NAME_MAX_CHARS: usize = 24;
const QUERY_MAX_CHARS: usize = 200;
const STATUSES: [&str; 4] = ["all", "draft", "scheduled", "published"];
const SORTS: [&str; 4] = ["updated", "published", "views", "title"];

#[derive(Serialize, Deserialize)]
pub struct SavedViewBody {
    name: String,
    status: String,
    query: String,
    sort: String,
}

impl From<StoredSavedView> for SavedViewBody {
    fn from(view: StoredSavedView) -> Self {
        SavedViewBody {
            name: view.name,
            status: view.status,
            query: view.query,
            sort: view.sort,
        }
    }
}

impl TryFrom<SavedViewBody> for StoredSavedView {
    type Error = ApiError;

    fn try_from(body: SavedViewBody) -> Result<Self, ApiError> {
        let name = body.name.trim().to_owned();
        if name.is_empty() || name.chars().count() > NAME_MAX_CHARS {
            return Err(ApiError::BadRequest(format!(
                "a view name is 1 to {NAME_MAX_CHARS} characters"
            )));
        }
        if body.query.chars().count() > QUERY_MAX_CHARS {
            return Err(ApiError::BadRequest(
                "that search is too long to save".to_owned(),
            ));
        }
        if !STATUSES.contains(&body.status.as_str()) || !SORTS.contains(&body.sort.as_str()) {
            return Err(ApiError::BadRequest("unknown status or sort".to_owned()));
        }
        Ok(StoredSavedView {
            name,
            status: body.status,
            query: body.query,
            sort: body.sort,
        })
    }
}

#[derive(Deserialize)]
pub struct ListQuery {
    /// Also the views older than the ones the Library lists.
    #[serde(default)]
    all: bool,
}

pub async fn list(
    user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<ListQuery>,
) -> Result<Json<Vec<SavedViewBody>>, ApiError> {
    let views = PgSavedViewRepository::new(pool)
        .list(user.user_id, query.all)
        .await?;
    Ok(Json(views.into_iter().map(SavedViewBody::from).collect()))
}

pub async fn save(
    user: AuthUser,
    State(pool): State<PgPool>,
    headers: HeaderMap,
    Json(Noted { body, journal }): Json<Noted<SavedViewBody>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let view = StoredSavedView::try_from(body)?;
    PgSavedViewRepository::new(pool)
        .save(user.user_id, &view, note.as_ref())
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct RemoveBody {
    name: String,
}

/// `POST /api/admin/library/views/remove`: takes a saved view away by name. The Library has no button for it; Undo of an
/// assistant save calls it.
pub async fn remove(
    user: AuthUser,
    State(pool): State<PgPool>,
    headers: HeaderMap,
    Json(Noted { body, journal }): Json<Noted<RemoveBody>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    if PgSavedViewRepository::new(pool)
        .remove(user.user_id, body.name.trim(), note.as_ref())
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn body(name: &str, status: &str, sort: &str) -> SavedViewBody {
        SavedViewBody {
            name: name.into(),
            status: status.into(),
            query: String::new(),
            sort: sort.into(),
        }
    }

    #[test]
    fn trims_the_name() {
        let view = StoredSavedView::try_from(body("  Stale drafts ", "draft", "updated")).unwrap();
        assert_eq!(view.name, "Stale drafts");
    }

    #[test]
    fn rejects_a_blank_or_overlong_name() {
        assert!(StoredSavedView::try_from(body("  ", "all", "updated")).is_err());
        assert!(StoredSavedView::try_from(body(&"x".repeat(25), "all", "updated")).is_err());
    }

    #[test]
    fn rejects_an_unknown_status_or_sort() {
        assert!(StoredSavedView::try_from(body("a", "archived", "updated")).is_err());
        assert!(StoredSavedView::try_from(body("a", "all", "random")).is_err());
    }
}
