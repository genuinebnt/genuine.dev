//! How big the types a struct can name are on a 64-bit target, and how they must be aligned. Only what the language or the
//! standard library fixes in practice: anything else is refused, so an author gives its size and nothing is guessed.

/// A type's place in memory.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Shape {
    pub size: u64,
    pub align: u64,
}

const fn shape(size: u64, align: u64) -> Shape {
    Shape { size, align }
}

/// The largest array or field drawn; a layout is a picture of a struct, not of a buffer.
pub(super) const MAX_BYTES: u64 = 4096;
const MAX_NESTING: usize = 8;

/// The shape of a type as written in a field, or `None` when it cannot be known from its name.
pub(crate) fn shape_of(written: &str) -> Option<Shape> {
    let written = written.trim();
    // Each array inside another is a step of recursion, so a line of brackets must not be able to use up the stack.
    if written.matches('[').count() > MAX_NESTING {
        return None;
    }
    if let Some(pointee) = pointee(written) {
        return Some(pointer_to(pointee));
    }
    if let Some(inner) = written
        .strip_prefix('[')
        .and_then(|rest| rest.strip_suffix(']'))
    {
        let (element, count) = inner.rsplit_once(';')?;
        let element = shape_of(element)?;
        let count: u64 = count.trim().replace('_', "").parse().ok()?;
        let size = element
            .size
            .checked_mul(count)
            .filter(|size| *size <= MAX_BYTES)?;
        return Some(shape(size, element.align));
    }
    if written == "()" {
        return Some(shape(0, 1));
    }
    let (path, generic) = match written.split_once('<') {
        Some((path, rest)) => (path, Some(rest.strip_suffix('>')?)),
        None => (written, None),
    };
    let name = path.rsplit("::").next()?.trim();
    match (name, generic) {
        ("bool" | "u8" | "i8" | "AtomicBool" | "AtomicU8" | "AtomicI8", None) => Some(shape(1, 1)),
        ("u16" | "i16" | "AtomicU16" | "AtomicI16", None) => Some(shape(2, 2)),
        ("u32" | "i32" | "f32" | "char" | "AtomicU32" | "AtomicI32", None) => Some(shape(4, 4)),
        (
            "u64" | "i64" | "f64" | "usize" | "isize" | "AtomicU64" | "AtomicI64" | "AtomicUsize"
            | "AtomicIsize",
            None,
        ) => Some(shape(8, 8)),
        ("u128" | "i128", None) => Some(shape(16, 16)),
        ("AtomicPtr" | "NonNull", Some(_)) => Some(shape(8, 8)),
        ("String" | "PathBuf" | "OsString", None) | ("Vec", Some(_)) => Some(shape(24, 8)),
        ("VecDeque", Some(_)) => Some(shape(32, 8)),
        ("Box" | "Arc" | "Rc" | "Weak", Some(inner)) => Some(pointer_to(inner)),
        // A reference or a box is never zero, so `None` takes that value and costs nothing.
        ("Option", Some(inner)) => {
            let inner = inner.trim();
            let never_zero = inner.starts_with('&')
                || ["Box<", "Arc<", "Rc<", "NonNull<"]
                    .iter()
                    .any(|kind| inner.starts_with(kind));
            never_zero.then(|| shape_of(inner))?
        }
        ("PhantomData", Some(_)) => Some(shape(0, 1)),
        _ => None,
    }
}

/// What a `&`, `&mut`, `*const` or `*mut` points at.
fn pointee(written: &str) -> Option<&str> {
    if let Some(rest) = written.strip_prefix('&') {
        let rest = rest.trim_start();
        // A lifetime sits between the `&` and what it points at.
        let rest = match rest.strip_prefix('\'') {
            Some(named) => named
                .split_once(' ')
                .map_or(named, |(_, after)| after)
                .trim_start(),
            None => rest,
        };
        return Some(rest.strip_prefix("mut ").unwrap_or(rest));
    }
    written
        .strip_prefix("*const ")
        .or_else(|| written.strip_prefix("*mut "))
}

/// A pointer to a slice, a `str` or a trait object carries its length or its method table beside the address.
fn pointer_to(pointee: &str) -> Shape {
    let pointee = pointee.trim();
    let unsized_slice = pointee.starts_with('[') && !pointee.contains(';');
    let wide = unsized_slice || pointee == "str" || pointee.starts_with("dyn ");
    shape(if wide { 16 } else { 8 }, 8)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The sizes the block prints are the ones this machine's compiler gives (a 64-bit target).
    #[test]
    fn known_types_have_the_size_and_alignment_the_compiler_gives_them() {
        use std::mem::{align_of, size_of};
        macro_rules! check {
            ($($ty:ty),*) => {$(
                assert_eq!(
                    shape_of(stringify!($ty).replace(" <", "<").replace("< ", "<").replace(" >", ">").replace("& ", "&").as_str()),
                    Some(shape(size_of::<$ty>() as u64, align_of::<$ty>() as u64)),
                    "{}",
                    stringify!($ty)
                );
            )*};
        }
        check!(
            bool,
            u8,
            u16,
            u32,
            u64,
            usize,
            u128,
            f32,
            f64,
            char,
            String,
            Vec<u8>,
            Box<u64>,
            Option<Box<u64>>,
            [u32; 5],
            &'static u8,
            &'static str
        );
        assert_eq!(shape_of("Box<dyn Fn()>"), Some(shape(16, 8)));
        assert_eq!(shape_of("std::sync::atomic::AtomicU64"), Some(shape(8, 8)));
        assert_eq!(shape_of("&[u8]"), Some(shape(16, 8)));
    }

    #[test]
    fn a_type_whose_size_the_name_does_not_say_is_not_guessed() {
        for written in [
            "Node",
            "Option<u32>",
            "HashMap<u8, u8>",
            "[u8; 100000]",
            "[[[[[[[[[u8;1];1];1];1];1];1];1];1];1]",
            "Mutex<u8>",
        ] {
            assert_eq!(shape_of(written), None, "{written}");
        }
    }
}
