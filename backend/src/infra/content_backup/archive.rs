//! An export as one zip, for the owner who wants a copy on their own disk instead of (or as well as) the GitHub
//! repository. It is written as it is sent, so its size does not matter to the server's memory.

use std::collections::BTreeMap;
use std::fs::File;
use std::io::{self, BufWriter, Write};
use std::path::PathBuf;

use axum::body::Bytes;
use futures_util::Stream;
use tokio::sync::mpsc;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

const CHUNK: usize = 64 * 1024;

/// The zip of `files` (path → bytes, deflated) and `on_disk` (path → a file to read, stored as it is because images do
/// not shrink), in pieces. Paths are unchanged, so it unpacks to the tree the repository holds. A file that has gone from
/// the disk since is left out.
pub fn stream(
    files: BTreeMap<String, Vec<u8>>,
    on_disk: Vec<(String, PathBuf)>,
) -> impl Stream<Item = io::Result<Bytes>> {
    let (sender, receiver) = mpsc::channel(4);
    tokio::task::spawn_blocking(move || {
        let pieces = Pieces(sender);
        if let Err(error) = write_zip(BufWriter::with_capacity(CHUNK, &pieces), &files, &on_disk) {
            // A reader who went away is not worth a line in the log; anything else also ends the download early.
            if error.kind() != io::ErrorKind::BrokenPipe {
                tracing::warn!("an export stopped early: {error}");
            }
            let _ = pieces.0.blocking_send(Err(error));
        }
    });
    futures_util::stream::unfold(receiver, |mut receiver| async move {
        receiver.recv().await.map(|piece| (piece, receiver))
    })
}

fn write_zip(
    out: impl Write,
    files: &BTreeMap<String, Vec<u8>>,
    on_disk: &[(String, PathBuf)],
) -> io::Result<()> {
    let mut zip = ZipWriter::new_stream(out);
    let deflated = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    for (path, bytes) in files {
        zip.start_file(path, deflated)?;
        zip.write_all(bytes)?;
    }
    let stored = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
    for (path, file) in on_disk {
        let mut file = match File::open(file) {
            Ok(file) => file,
            Err(error) if error.kind() == io::ErrorKind::NotFound => continue,
            Err(error) => return Err(error),
        };
        zip.start_file(path, stored)?;
        io::copy(&mut file, &mut zip)?;
    }
    zip.finish()?.into_inner().flush()
}

/// Sends what is written to it on to the response, waiting while the reader is behind.
struct Pieces(mpsc::Sender<io::Result<Bytes>>);

impl Write for &Pieces {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.0
            .blocking_send(Ok(Bytes::copy_from_slice(bytes)))
            .map_err(|_| io::Error::from(io::ErrorKind::BrokenPipe))?;
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use std::io::{Cursor, Read};

    use futures_util::StreamExt;
    use zip::ZipArchive;

    use super::*;

    #[tokio::test]
    async fn every_file_unpacks_to_the_path_and_bytes_it_went_in_with() {
        let picture = std::env::temp_dir().join(format!("{}.png", uuid::Uuid::now_v7()));
        let pixels = vec![7_u8; 3 * CHUNK + 1];
        std::fs::write(&picture, &pixels).unwrap();
        let files = BTreeMap::from([("content/posts/a.md".to_owned(), b"# A".to_vec())]);
        let on_disk = vec![
            ("images/a.png".to_owned(), picture.clone()),
            ("images/gone.png".to_owned(), picture.with_extension("gone")),
        ];

        let mut zip = Vec::new();
        let mut pieces = std::pin::pin!(stream(files, on_disk));
        while let Some(piece) = pieces.next().await {
            zip.extend_from_slice(&piece.unwrap());
        }
        std::fs::remove_file(picture).unwrap();

        let mut archive = ZipArchive::new(Cursor::new(zip)).unwrap();
        let mut unpack = |path: &str| {
            let mut bytes = Vec::new();
            archive
                .by_name(path)
                .unwrap()
                .read_to_end(&mut bytes)
                .unwrap();
            bytes
        };
        assert_eq!(unpack("content/posts/a.md"), b"# A");
        assert_eq!(unpack("images/a.png"), pixels);
        assert_eq!(archive.len(), 2);
    }
}
