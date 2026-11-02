//! Turns a byte stream read in arbitrary chunks into text without splitting a character.

/// Holds back the end of a chunk that stops in the middle of a multi-byte character.
#[derive(Default)]
pub(crate) struct Utf8Chunker {
    pending: Vec<u8>,
}

impl Utf8Chunker {
    /// The text completed by `bytes`; an unfinished trailing character waits for the next call.
    /// Invalid sequences become U+FFFD, like `String::from_utf8_lossy`.
    pub(crate) fn push(&mut self, bytes: &[u8]) -> String {
        self.pending.extend_from_slice(bytes);
        let keep = incomplete_tail_len(&self.pending);
        let ready = self.pending.len() - keep;
        let text = String::from_utf8_lossy(&self.pending[..ready]).into_owned();
        self.pending.drain(..ready);
        text
    }

    /// Whatever is left once the stream ends, decoded lossily.
    pub(crate) fn finish(&mut self) -> String {
        let text = String::from_utf8_lossy(&self.pending).into_owned();
        self.pending.clear();
        text
    }
}

/// How many bytes at the end of `bytes` are the start of a character that has not finished.
fn incomplete_tail_len(bytes: &[u8]) -> usize {
    // A character is at most four bytes, so only the last three can be an unfinished start.
    for back in 1..=bytes.len().min(3) {
        let byte = bytes[bytes.len() - back];
        if byte & 0b1100_0000 == 0b1000_0000 {
            continue;
        }
        let needed = match byte {
            b if b >= 0b1111_0000 => 4,
            b if b >= 0b1110_0000 => 3,
            b if b >= 0b1100_0000 => 2,
            _ => 1,
        };
        return if needed > back { back } else { 0 };
    }
    0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_character_split_across_chunks_arrives_whole() {
        let bytes = "é→".as_bytes();
        let mut chunker = Utf8Chunker::default();
        let mut text = String::new();
        for byte in bytes {
            text.push_str(&chunker.push(&[*byte]));
        }
        assert_eq!(text, "é→");
    }

    #[test]
    fn a_dangling_start_byte_is_flushed_lossily_at_the_end() {
        let mut chunker = Utf8Chunker::default();
        assert_eq!(chunker.push(&[b'a', 0xE2]), "a");
        assert_eq!(chunker.finish(), "\u{FFFD}");
    }
}
