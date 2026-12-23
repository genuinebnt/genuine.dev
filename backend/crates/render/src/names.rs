//! Quick lookups for short names and numbers that this crate chose itself.

#[cfg(feature = "highlight")]
use std::collections::HashMap;
use std::collections::HashSet;
use std::hash::{BuildHasherDefault, Hasher};

/// Mixes eight bytes at a time with one multiplication each. The standard hasher is several times slower because nobody can
/// make two keys of its table collide on purpose; these tables only hold keys from the source code and the grammars.
#[derive(Default)]
pub(crate) struct QuickHasher(u64);

const MIX: u64 = 0x9e37_79b9_7f4a_7c15;

impl Hasher for QuickHasher {
    fn write(&mut self, bytes: &[u8]) {
        for part in bytes.chunks(8) {
            let mut word = [0; 8];
            word[..part.len()].copy_from_slice(part);
            self.write_u64(u64::from_le_bytes(word));
        }
    }

    fn write_u8(&mut self, byte: u8) {
        self.write_u64(byte.into());
    }

    fn write_u64(&mut self, word: u64) {
        self.0 = (self.0.rotate_left(5) ^ word).wrapping_mul(MIX);
    }

    fn finish(&self) -> u64 {
        // A table takes a slot from the low bits, and a multiplication mixes the high ones best.
        self.0 ^ (self.0 >> 32)
    }
}

#[cfg(feature = "highlight")]
pub(crate) type QuickMap<K, V> = HashMap<K, V, BuildHasherDefault<QuickHasher>>;
pub(crate) type QuickSet<K> = HashSet<K, BuildHasherDefault<QuickHasher>>;
