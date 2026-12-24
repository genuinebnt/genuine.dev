//! What the gateway has to know when this server may be gone: small files in a folder both can see (`GATEWAY_NOTES_DIR`, read by
//! `gateway/Caddyfile` and `gateway/unavailable.html`). `closed.json` is there only while the site is closed for maintenance.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use tokio::fs;
use tokio::sync::Mutex;

use crate::domain::festivals::FestivalSettings;
use crate::domain::maintenance::ClosedSign;
use crate::error::AppError;

const CLOSED: &str = "closed.json";
const FESTIVALS: &str = "festivals.json";

/// Where the notes go. Without a gateway there is no folder, and nothing is written.
#[derive(Clone, Default)]
pub struct GatewayNotes(Option<Arc<Folder>>);

struct Folder {
    path: PathBuf,
    /// One write at a time: a save and the clock may both have something to say.
    writing: Mutex<()>,
}

impl GatewayNotes {
    pub fn in_folder(path: Option<PathBuf>) -> Self {
        Self(path.map(|path| {
            Arc::new(Folder {
                path,
                writing: Mutex::default(),
            })
        }))
    }

    pub fn has_gateway(&self) -> bool {
        self.0.is_some()
    }

    /// Leaves both notes as they should be now. Says whether the site was closed or opened by it.
    pub async fn leave(
        &self,
        sign: Option<&ClosedSign>,
        festivals: &FestivalSettings,
    ) -> Result<bool, AppError> {
        let Some(folder) = &self.0 else {
            return Ok(false);
        };
        let _writing = folder.writing.lock().await;
        put(&folder.path.join(FESTIVALS), &encode(festivals)?).await?;
        let closed = folder.path.join(CLOSED);
        let was_closed = fs::try_exists(&closed).await?;
        match sign {
            Some(sign) => put(&closed, &encode(sign)?).await?,
            None if was_closed => fs::remove_file(&closed).await?,
            None => {}
        }
        Ok(was_closed != sign.is_some())
    }
}

fn encode(note: &impl serde::Serialize) -> Result<Vec<u8>, AppError> {
    serde_json::to_vec(note).map_err(|error| AppError::Io(error.into()))
}

/// The gateway may read at any moment, so a note gets its name only once it is whole.
async fn put(path: &Path, content: &[u8]) -> std::io::Result<()> {
    if fs::read(path).await.is_ok_and(|kept| kept == content) {
        return Ok(());
    }
    let unfinished = path.with_extension("unfinished");
    fs::write(&unfinished, content).await?;
    fs::rename(&unfinished, path).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn the_closed_note_is_there_only_while_the_site_is_closed() {
        let path = std::env::temp_dir().join(format!("gateway-notes-{}", uuid::Uuid::now_v7()));
        fs::create_dir(&path).await.unwrap();
        let notes = GatewayNotes::in_folder(Some(path.clone()));
        let festivals = FestivalSettings::default();
        let sign = ClosedSign {
            message: "Moving servers".to_owned(),
            opens_at: None,
        };

        assert!(!notes.leave(None, &festivals).await.unwrap());
        assert!(notes.leave(Some(&sign), &festivals).await.unwrap());
        let written = fs::read_to_string(path.join(CLOSED)).await.unwrap();
        assert_eq!(written, r#"{"message":"Moving servers","opens_at":null}"#);
        assert!(!notes.leave(Some(&sign), &festivals).await.unwrap());
        assert!(notes.leave(None, &festivals).await.unwrap());
        assert!(!path.join(CLOSED).exists());
        assert!(path.join(FESTIVALS).exists());

        fs::remove_dir_all(&path).await.unwrap();
    }
}
