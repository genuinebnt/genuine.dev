//! The content drill: restores the GitHub content backup into a throwaway database and checks
//! the result against the live one.
//!
//! The throwaway database lives on the same Postgres server under a random name and is dropped
//! on every path out. Nothing here writes to the live database.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::time::Duration;

use serde_json::Value;
use sqlx::postgres::PgPoolOptions;
use sqlx::{Connection, PgConnection, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;
use crate::infra::content_backup::collections::{
    COLLECTIONS, CONVERSATIONS_FILE, MEMORIES_FILE, SKILLS_FILE, SPECS_FILE, WORKFLOWS_FILE,
};
use crate::infra::content_backup::format::CONTENT_DIR;
use crate::infra::content_backup::{self, import, pending};
use crate::infra::storage::upload_file_name;

use super::{DiffLine, DrillCheck, DrillResult};

/// Restoring a few hundred posts takes seconds; this only stops a stuck GitHub call from holding the drill open.
const DRILL_TIMEOUT: Duration = Duration::from_secs(600);
/// Names listed in a check's detail; the rest are counted.
const NAMES_SHOWN: usize = 5;
/// The backup files holding what the owner told and taught the assistant, with the word each is counted as.
const ASSISTANT_FILES: [(&str, &str); 4] = [
    (CONVERSATIONS_FILE, "conversations"),
    (MEMORIES_FILE, "memories"),
    (SKILLS_FILE, "skills"),
    (SPECS_FILE, "specs"),
];

pub(super) async fn run(pool: &PgPool, upload_dir: &Path) -> Result<DrillResult, AppError> {
    tokio::time::timeout(DRILL_TIMEOUT, restore_and_check(pool, upload_dir))
        .await
        .map_err(|_| {
            AppError::Validation("the restore drill timed out after 10 minutes".to_owned())
        })?
}

async fn restore_and_check(pool: &PgPool, upload_dir: &Path) -> Result<DrillResult, AppError> {
    let Some((commit_sha, backup_taken_at)) = content_backup::newest_good_run(pool).await? else {
        return Err(AppError::Validation(
            "no content backup has finished yet, so there is nothing to restore".to_owned(),
        ));
    };
    let files = content_backup::fetch_backup_files(pool).await?;
    let mut result = drill_files(pool, &files, backup_taken_at, upload_dir).await?;
    result.backup_ref = commit_sha;
    Ok(result)
}

/// Restores `files` into a throwaway database and checks it against `live`. Split from
/// [`run`] so tests can drill an export without GitHub.
pub async fn drill_files(
    live: &PgPool,
    files: &BTreeMap<String, Vec<u8>>,
    backup_taken_at: OffsetDateTime,
    upload_dir: &Path,
) -> Result<DrillResult, AppError> {
    let scratch = ScratchDatabase::create(live).await?;
    let restored = restore_into(&scratch.pool, files).await;
    let result = match restored {
        Ok(report) => {
            check(
                live,
                &scratch.pool,
                files,
                report,
                backup_taken_at,
                upload_dir,
            )
            .await
        }
        Err(err) => Err(err),
    };
    scratch.drop_database().await;

    let mut result = result?;
    result.backup_taken_at = Some(backup_taken_at);
    Ok(result)
}

async fn restore_into(
    scratch: &PgPool,
    files: &BTreeMap<String, Vec<u8>>,
) -> Result<import::ImportReport, AppError> {
    crate::infra::db::migrate(scratch).await?;
    import::import(scratch, files, true).await
}

async fn check(
    live: &PgPool,
    restored: &PgPool,
    files: &BTreeMap<String, Vec<u8>>,
    report: import::ImportReport,
    backup_taken_at: OffsetDateTime,
    upload_dir: &Path,
) -> Result<DrillResult, AppError> {
    let live_documents = owner_documents(live).await?;
    let restored_documents = owner_documents(restored).await?;
    let restored_slugs: BTreeSet<&str> = restored_documents
        .iter()
        .map(|doc| doc.slug.as_str())
        .collect();

    let mut checks = vec![imported_cleanly(&report, files.len())];
    checks.push(none_lost(files, restored_documents.len()));
    checks.push(nothing_written_before_the_backup_is_missing(
        &live_documents,
        &restored_slugs,
        backup_taken_at,
    ));
    checks.push(published_documents_render(restored).await?);
    checks.push(referenced_uploads_exist(restored, upload_dir).await?);
    checks.push(routines_restored(files, restored).await?);
    checks.push(pending_changes_restored(files, restored).await?);

    let assistant = assistant_data(live, restored, files).await?;
    checks.push(assistant.check);

    let mut diff = document_diff(&live_documents, &restored_documents);
    diff.push(DiffLine {
        label: "routines".to_owned(),
        live: routine_count(live).await?,
        restored: routine_count(restored).await?,
    });
    diff.extend(assistant.diff);

    Ok(DrillResult {
        backup_ref: None,
        backup_taken_at: None,
        checks,
        diff,
        error: None,
    })
}

struct AssistantData {
    check: DrillCheck,
    diff: Vec<DiffLine>,
}

/// Every conversation, memory, skill and spec in the backup is read back from the restored database exactly as it was written.
async fn assistant_data(
    live: &PgPool,
    restored: &PgPool,
    files: &BTreeMap<String, Vec<u8>>,
) -> Result<AssistantData, AppError> {
    let mut wrong: Vec<String> = Vec::new();
    let mut counted: Vec<String> = Vec::new();
    let mut diff = Vec::new();
    for (file, word) in ASSISTANT_FILES {
        let now = collection_rows(live, file).await?;
        let came_back = collection_rows(restored, file).await?;
        diff.push(DiffLine {
            label: word.to_owned(),
            live: now.len() as i64,
            restored: came_back.len() as i64,
        });
        let Some(bytes) = files.get(file) else {
            continue;
        };
        let Ok(Value::Array(saved)) = serde_json::from_slice::<Value>(bytes) else {
            wrong.push(format!("{file} is not a list"));
            continue;
        };
        let missing = saved.iter().filter(|row| !came_back.contains(row)).count();
        if missing > 0 {
            wrong.push(format!("{missing} {word}"));
        }
        counted.push(format!("{} {word}", saved.len()));
    }
    let ok = wrong.is_empty();
    let detail = match (ok, counted.is_empty()) {
        (false, _) => named(&wrong, "came back different or missing"),
        (true, true) => "this backup holds no assistant data".to_owned(),
        (true, false) => format!("{} restored", counted.join(", ")),
    };
    Ok(AssistantData {
        check: DrillCheck {
            name: "The assistant's conversations, memories, skills and specs were restored"
                .to_owned(),
            ok,
            detail,
        },
        diff,
    })
}

async fn collection_rows(pool: &PgPool, file: &str) -> Result<Vec<Value>, AppError> {
    let Some(collection) = COLLECTIONS
        .iter()
        .find(|collection| collection.file == file)
    else {
        return Ok(Vec::new());
    };
    let mut conn = pool.acquire().await?;
    match collection.export(&mut conn).await? {
        Value::Array(rows) => Ok(rows),
        _ => Ok(Vec::new()),
    }
}

/// Every unpublished change to a live post came back word for word. The version it was started from is the restored post's
/// own, so that is not compared.
async fn pending_changes_restored(
    files: &BTreeMap<String, Vec<u8>>,
    restored: &PgPool,
) -> Result<DrillCheck, AppError> {
    let check = |ok, detail: String| DrillCheck {
        name: "Unpublished changes to live posts were restored".to_owned(),
        ok,
        detail,
    };
    let Some(bytes) = files.get(pending::PENDING_FILE) else {
        return Ok(check(true, "this backup holds none".to_owned()));
    };
    let Ok(Value::Array(saved)) = serde_json::from_slice::<Value>(bytes) else {
        return Ok(check(
            false,
            format!("{} is not a list", pending::PENDING_FILE),
        ));
    };
    let mut conn = restored.acquire().await?;
    let came_back = pending::export(&mut conn).await?;
    let text = |row: &Value| {
        [
            "slug",
            "title",
            "summary",
            "body_markdown",
            "cover_image",
            "metadata",
        ]
        .map(|key| row[key].clone())
    };
    let came_back: Vec<_> = came_back
        .as_array()
        .into_iter()
        .flatten()
        .map(text)
        .collect();
    let missing: Vec<String> = saved
        .iter()
        .filter(|row| !came_back.contains(&text(row)))
        .filter_map(|row| row["slug"].as_str().map(str::to_owned))
        .collect();
    Ok(if missing.is_empty() {
        check(true, format!("{} restored", saved.len()))
    } else {
        check(false, named(&missing, "came back different or missing"))
    })
}

async fn routine_count(pool: &PgPool) -> Result<i64, AppError> {
    Ok(sqlx::query_scalar("select count(*) from agent_workflows")
        .fetch_one(pool)
        .await?)
}

/// Every routine in the backup came back with the same definition and all its saved versions, and came back switched off.
async fn routines_restored(
    files: &BTreeMap<String, Vec<u8>>,
    restored: &PgPool,
) -> Result<DrillCheck, AppError> {
    let name = "Every routine and its versions were restored".to_owned();
    let Some(bytes) = files.get(WORKFLOWS_FILE) else {
        return Ok(DrillCheck {
            name,
            ok: true,
            detail: "this backup holds no routines".to_owned(),
        });
    };
    let Ok(Value::Array(saved)) = serde_json::from_slice::<Value>(bytes) else {
        return Ok(DrillCheck {
            name,
            ok: false,
            detail: "content/workflows.json is not a list".to_owned(),
        });
    };
    let came_back: Vec<(String, String, i64, bool)> = sqlx::query_as(
        "select w.name, w.hash, (select count(*) from agent_workflow_versions v where v.workflow_id = w.id), w.enabled \
         from agent_workflows w order by w.name",
    )
    .fetch_all(restored)
    .await?;

    let mut wrong: Vec<String> = Vec::new();
    for routine in &saved {
        let routine_name = routine["name"].as_str().unwrap_or("?");
        let versions = routine["versions"].as_array().map_or(0, |list| list.len()) as i64;
        let matches = came_back
            .iter()
            .any(|(restored_name, hash, restored_versions, enabled)| {
                restored_name == routine_name
                    && routine["hash"].as_str() == Some(hash.as_str())
                    && *restored_versions == versions
                    && !enabled
            });
        if !matches {
            wrong.push(routine_name.to_owned());
        }
    }
    let ok = wrong.is_empty() && came_back.len() == saved.len();
    Ok(DrillCheck {
        name,
        ok,
        detail: if wrong.is_empty() {
            format!(
                "{} in the backup, {} restored",
                saved.len(),
                came_back.len()
            )
        } else {
            named(&wrong, "routines came back different or missing")
        },
    })
}

#[derive(sqlx::FromRow)]
struct OwnerDocument {
    slug: String,
    kind: String,
    created_at: OffsetDateTime,
}

/// Sample content is not backed up, so it is not compared.
async fn owner_documents(pool: &PgPool) -> Result<Vec<OwnerDocument>, AppError> {
    Ok(sqlx::query_as(
        "select slug, kind, created_at from documents where origin = 'owner' order by slug",
    )
    .fetch_all(pool)
    .await?)
}

fn imported_cleanly(report: &import::ImportReport, file_count: usize) -> DrillCheck {
    let ok = report.problems.is_empty();
    DrillCheck {
        name: "The backup imports cleanly".to_owned(),
        ok,
        detail: if ok {
            format!(
                "{file_count} files read, {} documents added",
                report.new_documents.len()
            )
        } else {
            named(&report.problems, "files could not be read")
        },
    }
}

/// A document file whose slug collides with another would be merged on import: fewer rows than files.
fn none_lost(files: &BTreeMap<String, Vec<u8>>, restored_documents: usize) -> DrillCheck {
    let in_backup = files
        .keys()
        .filter(|path| path.starts_with(CONTENT_DIR) && path.ends_with(".md"))
        .count();
    DrillCheck {
        name: "Every backed-up document was restored".to_owned(),
        ok: in_backup == restored_documents,
        detail: format!("{in_backup} in the backup, {restored_documents} restored"),
    }
}

/// Anything written after the backup ran is expected to be absent; anything older is a gap in the backup.
fn nothing_written_before_the_backup_is_missing(
    live: &[OwnerDocument],
    restored_slugs: &BTreeSet<&str>,
    backup_taken_at: OffsetDateTime,
) -> DrillCheck {
    let missing: Vec<String> = live
        .iter()
        .filter(|doc| {
            doc.created_at <= backup_taken_at && !restored_slugs.contains(doc.slug.as_str())
        })
        .map(|doc| doc.slug.clone())
        .collect();
    let newer = live
        .iter()
        .filter(|doc| doc.created_at > backup_taken_at)
        .count();
    DrillCheck {
        name: "No live document is missing from the backup".to_owned(),
        ok: missing.is_empty(),
        detail: if missing.is_empty() {
            format!("{newer} written since the backup ran")
        } else {
            named(&missing, "live documents are not in the backup")
        },
    }
}

fn document_diff(live: &[OwnerDocument], restored: &[OwnerDocument]) -> Vec<DiffLine> {
    let mut counts: BTreeMap<&str, (i64, i64)> = BTreeMap::new();
    for doc in live {
        counts.entry(doc.kind.as_str()).or_default().0 += 1;
    }
    for doc in restored {
        counts.entry(doc.kind.as_str()).or_default().1 += 1;
    }
    counts
        .into_iter()
        .map(|(kind, (live, restored))| DiffLine {
            label: kind.to_owned(),
            live,
            restored,
        })
        .collect()
}

/// Import renders each document, so a published page with Markdown but no HTML means rendering broke.
async fn published_documents_render(restored: &PgPool) -> Result<DrillCheck, AppError> {
    let blank: Vec<String> = sqlx::query_scalar(
        "select slug from documents where status = 'published' \
         and btrim(body_markdown) <> '' and btrim(body_html) = '' order by slug",
    )
    .fetch_all(restored)
    .await?;
    let published: i64 =
        sqlx::query_scalar("select count(*) from documents where status = 'published'")
            .fetch_one(restored)
            .await?;
    Ok(DrillCheck {
        name: "Every published document renders".to_owned(),
        ok: blank.is_empty(),
        detail: if blank.is_empty() {
            format!("{published} published documents rendered")
        } else {
            named(&blank, "published documents rendered empty")
        },
    })
}

/// The backup copies images only when the owner turned that on, so a lost uploads folder is the gap this finds.
async fn referenced_uploads_exist(
    restored: &PgPool,
    upload_dir: &Path,
) -> Result<DrillCheck, AppError> {
    let sources: Vec<(String, Option<String>)> = sqlx::query_as(
        "select body_markdown, cover_image from documents where status = 'published'",
    )
    .fetch_all(restored)
    .await?;
    let mut referenced = BTreeSet::new();
    for (markdown, cover) in &sources {
        referenced.extend(upload_names_in(markdown));
        referenced.extend(cover.iter().flat_map(|url| upload_names_in(url)));
    }
    let mut missing = Vec::new();
    for name in &referenced {
        if !tokio::fs::try_exists(upload_dir.join(name)).await? {
            missing.push(name.clone());
        }
    }
    Ok(DrillCheck {
        name: "Every image the posts use exists".to_owned(),
        ok: missing.is_empty(),
        detail: if missing.is_empty() {
            format!("{} referenced uploads found", referenced.len())
        } else {
            named(&missing, "referenced uploads are not in the uploads folder")
        },
    })
}

/// File names of every `/uploads/<name>` in the text.
fn upload_names_in(text: &str) -> Vec<String> {
    text.match_indices("/uploads/")
        .filter_map(|(start, _)| {
            let tail = &text[start..];
            let end = tail
                .find(|c: char| !(c.is_ascii_alphanumeric() || matches!(c, '/' | '.' | '-' | '_')))
                .unwrap_or(tail.len());
            upload_file_name(&tail[..end]).map(str::to_owned)
        })
        .collect()
}

/// "3 live documents are not in the backup: a, b, c" with the list cut after a few names.
fn named(items: &[String], what: &str) -> String {
    let shown: Vec<&str> = items.iter().take(NAMES_SHOWN).map(String::as_str).collect();
    let more = items.len().saturating_sub(NAMES_SHOWN);
    let tail = if more > 0 {
        format!(" and {more} more")
    } else {
        String::new()
    };
    format!("{} {what}: {}{tail}", items.len(), shown.join(", "))
}

/// A database made for one drill, on the live server, under a name nothing else uses.
struct ScratchDatabase {
    name: String,
    pool: PgPool,
    live: PgPool,
}

impl ScratchDatabase {
    async fn create(live: &PgPool) -> Result<Self, AppError> {
        let name = format!("restore_drill_{}", Uuid::now_v7().simple());
        let options = (*live.connect_options()).clone();
        let mut admin = PgConnection::connect_with(&options.clone().database("postgres")).await?;
        sqlx::query(sqlx::AssertSqlSafe(format!("create database {name}")))
            .execute(&mut admin)
            .await
            .map_err(|err| {
                AppError::Validation(format!(
                    "the database user cannot create a throwaway database for the drill: {err}"
                ))
            })?;
        admin.close().await?;
        let pool = PgPoolOptions::new()
            .max_connections(4)
            .connect_with(options.database(&name))
            .await?;
        Ok(Self {
            name,
            pool,
            live: live.clone(),
        })
    }

    /// Best effort: a leftover `restore_drill_*` database is harmless and a later drill does not need it.
    async fn drop_database(self) {
        self.pool.close().await;
        let dropped = async {
            let options = (*self.live.connect_options()).clone().database("postgres");
            let mut admin = PgConnection::connect_with(&options).await?;
            sqlx::query(sqlx::AssertSqlSafe(format!(
                "drop database if exists {} with (force)",
                self.name
            )))
            .execute(&mut admin)
            .await?;
            admin.close().await
        }
        .await;
        if let Err(err) = dropped {
            tracing::warn!("could not drop the drill database {}: {err}", self.name);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    fn doc(slug: &str, kind: &str, created_at: OffsetDateTime) -> OwnerDocument {
        OwnerDocument {
            slug: slug.to_owned(),
            kind: kind.to_owned(),
            created_at,
        }
    }

    #[test]
    fn finds_every_upload_in_markdown_and_ignores_other_paths() {
        let text = "![a](/uploads/one.png) text <img src=\"/uploads/two-w640.webp\"> [x](/img/no.png) /uploads/../etc";
        assert_eq!(upload_names_in(text), ["one.png", "two-w640.webp"]);
    }

    #[test]
    fn a_live_document_older_than_the_backup_but_absent_from_it_is_a_gap() {
        let taken = datetime!(2026-11-02 03:00 UTC);
        let live = [
            doc("kept", "post", taken - time::Duration::days(2)),
            doc("lost", "post", taken - time::Duration::days(1)),
            doc("newer", "post", taken + time::Duration::hours(2)),
        ];
        let restored: BTreeSet<&str> = ["kept"].into();
        let check = nothing_written_before_the_backup_is_missing(&live, &restored, taken);
        assert!(!check.ok);
        assert!(check.detail.contains("lost") && !check.detail.contains("newer"));
    }

    #[test]
    fn documents_written_after_the_backup_are_not_a_gap() {
        let taken = datetime!(2026-11-02 03:00 UTC);
        let live = [doc("newer", "post", taken + time::Duration::hours(2))];
        let check = nothing_written_before_the_backup_is_missing(&live, &BTreeSet::new(), taken);
        assert!(check.ok);
    }

    #[test]
    fn long_lists_of_names_are_cut_and_counted() {
        let items: Vec<String> = (1..=8).map(|n| format!("p{n}")).collect();
        assert_eq!(
            named(&items, "missing"),
            "8 missing: p1, p2, p3, p4, p5 and 3 more"
        );
    }
}
