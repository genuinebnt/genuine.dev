//! `:::memory`: where the fields of a struct sit, byte by byte (ADR 2026-12-22-data-blocks).
//!
//! The author gives the fields and their types, as in Rust; offsets, padding and size are worked out here.

mod draw;
mod types;

use std::cmp::Reverse;

use crate::directive::{Args, Block};
use crate::types::Diagnostic;
use types::{MAX_BYTES, Shape, shape_of};

const MAX_FIELDS: usize = 32;
const MAX_STRUCTS: usize = 4;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Repr {
    /// The compiler's choice of order.
    Rust,
    /// The fields in the order written.
    C,
    /// The fields in the order written, with no padding.
    Packed,
}

#[derive(Debug, Clone, PartialEq)]
struct Field {
    name: String,
    written_type: String,
    shape: Shape,
}

#[derive(Debug, Clone, PartialEq)]
struct Struct {
    name: String,
    repr: Repr,
    /// `repr(align(N))`.
    align: u64,
    fields: Vec<Field>,
}

/// A field where it sits.
#[derive(Debug, PartialEq)]
struct Placed<'a> {
    /// Its number among the fields as written, which picks its colour.
    index: usize,
    field: &'a Field,
    offset: u64,
}

#[derive(Debug, PartialEq)]
struct Layout<'a> {
    of: &'a Struct,
    fields: Vec<Placed<'a>>,
    size: u64,
}

impl Layout<'_> {
    fn padding(&self) -> u64 {
        self.size
            - self
                .fields
                .iter()
                .map(|placed| placed.field.shape.size)
                .sum::<u64>()
    }
}

/// Places the fields. For `repr(Rust)` the compiler may choose any order; the largest alignment first is what it usually
/// does, and the size that gives is the smallest the fields allow.
fn lay_out(of: &Struct) -> Layout<'_> {
    let mut order: Vec<(usize, &Field)> = of.fields.iter().enumerate().collect();
    if of.repr == Repr::Rust {
        order.sort_by_key(|(_, field)| Reverse(field.shape.align));
    }
    let mut offset = 0;
    let mut align = of.align;
    let fields = order
        .into_iter()
        .map(|(index, field)| {
            let field_align = if of.repr == Repr::Packed {
                1
            } else {
                field.shape.align
            };
            align = align.max(field_align);
            offset = u64::next_multiple_of(offset, field_align);
            let placed = Placed {
                index,
                field,
                offset,
            };
            offset += field.shape.size;
            placed
        })
        .collect();
    Layout {
        of,
        fields,
        size: offset.next_multiple_of(align),
    }
}

/// `repr=C`, `#[repr(C, align(64))]` and the like.
fn read_repr(written: &str, of: &mut Struct) -> Result<(), String> {
    for part in written
        .split(',')
        .map(str::trim)
        .filter(|part| !part.is_empty())
    {
        if let Some(bytes) = part
            .strip_prefix("align(")
            .and_then(|rest| rest.strip_suffix(')'))
        {
            of.align = bytes
                .trim()
                .parse()
                .ok()
                .filter(|bytes: &u64| bytes.is_power_of_two() && *bytes <= MAX_BYTES)
                .ok_or_else(|| format!("`align({bytes})` is not a power of two"))?;
        } else {
            of.repr = match part {
                "C" => Repr::C,
                "Rust" => Repr::Rust,
                "packed" => Repr::Packed,
                _ => {
                    return Err(format!(
                        "`repr({part})` is not one of C, Rust, packed or align(N)"
                    ));
                }
            };
        }
    }
    Ok(())
}

/// `name: Type`, or `name: Type (size 40, align 8)` for a type the block cannot know.
fn read_field(line: &str) -> Result<Field, String> {
    let line = line.trim().trim_end_matches(',').trim();
    let line = match line.strip_prefix("pub") {
        Some(rest) if rest.starts_with(' ') => rest.trim_start(),
        Some(rest) if rest.starts_with('(') => rest
            .split_once(')')
            .map_or(line, |(_, after)| after.trim_start()),
        _ => line,
    };
    let (name, rest) = line
        .split_once(':')
        .ok_or_else(|| format!("`{line}` is not `name: Type`"))?;
    let (written_type, given) = match rest.split_once(" (size ") {
        Some((ty, given)) => (ty.trim(), Some(given)),
        None => (rest.trim(), None),
    };
    let shape = match given {
        Some(given) => given_shape(given).ok_or_else(|| format!("`(size {given}` is not `(size N, align N)`"))?,
        None => shape_of(written_type).ok_or_else(|| {
            format!("the size of `{written_type}` is not known from its name; write `{}: {written_type} (size N, align N)`", name.trim())
        })?,
    };
    Ok(Field {
        name: name.trim().to_owned(),
        written_type: written_type.to_owned(),
        shape,
    })
}

fn given_shape(given: &str) -> Option<Shape> {
    let (size, align) = given.strip_suffix(')')?.split_once(", align ")?;
    let shape = Shape {
        size: size.trim().parse().ok()?,
        align: align.trim().parse().ok()?,
    };
    (shape.align.is_power_of_two()
        && shape.size <= MAX_BYTES
        && shape.size.is_multiple_of(shape.align))
    .then_some(shape)
}

fn fresh(name: &str) -> Struct {
    Struct {
        name: name.to_owned(),
        repr: Repr::Rust,
        align: 1,
        fields: Vec::new(),
    }
}

/// Reads the body: one or more structs, written as Rust or as `struct Name repr=C` and its fields, and `compare repr=…`
/// lines that draw the struct above once more under another representation.
fn parse(body: &str) -> Result<Vec<Struct>, String> {
    let mut structs: Vec<Struct> = Vec::new();
    let mut attribute: Option<String> = None;
    for line in body.lines() {
        let line = line.split("//").next().unwrap_or_default().trim();
        if line.is_empty() || matches!(line, "{" | "}" | "},") {
            continue;
        }
        if let Some(repr) = line
            .strip_prefix("#[repr(")
            .and_then(|rest| rest.strip_suffix(")]"))
        {
            attribute = Some(repr.to_owned());
        } else if line.starts_with("#[") {
            continue;
        } else if let Some(rest) = line.strip_prefix("compare ") {
            let mut again = structs
                .last()
                .cloned()
                .ok_or("`compare` comes after a struct")?;
            (again.repr, again.align) = (Repr::Rust, 1);
            read_repr(rest.trim().trim_start_matches("repr="), &mut again)?;
            structs.push(again);
        } else if let Some(rest) = line
            .strip_prefix("struct ")
            .or_else(|| line.split_once(" struct ").map(|(_, rest)| rest))
        {
            let mut words = rest.trim_end_matches('{').split_whitespace();
            let mut of = fresh(words.next().ok_or("a struct needs a name")?);
            if let Some(repr) = attribute.take() {
                read_repr(&repr, &mut of)?;
            }
            for word in words {
                let repr = word
                    .strip_prefix("repr=")
                    .ok_or_else(|| format!("`{word}` after the struct's name is not `repr=…`"))?;
                read_repr(repr, &mut of)?;
            }
            structs.push(of);
        } else {
            let of = structs
                .last_mut()
                .ok_or("the first line names the struct, such as `struct Node`")?;
            of.fields.push(read_field(line)?);
        }
    }
    if structs.is_empty() {
        return Err("it has no struct".to_owned());
    }
    if structs.len() > MAX_STRUCTS {
        return Err(format!(
            "it draws {} layouts; {MAX_STRUCTS} can be compared",
            structs.len()
        ));
    }
    for of in &structs {
        let name = &of.name;
        if of.fields.is_empty() || of.fields.len() > MAX_FIELDS {
            return Err(format!("`{name}` needs between 1 and {MAX_FIELDS} fields"));
        }
        if lay_out(of).size > MAX_BYTES {
            return Err(format!("`{name}` is larger than {MAX_BYTES} bytes"));
        }
    }
    Ok(structs)
}

/// The same numbers as a Markdown table per layout, for a reader without the drawing.
pub(crate) fn to_markdown(body: &str) -> Option<String> {
    let structs = parse(body).ok()?;
    let tables: Vec<String> = structs
        .iter()
        .map(|of| draw::markdown(&lay_out(of)))
        .collect();
    Some(tables.join("\n\n"))
}

/// The figure, or nothing and a diagnostic: a layout with a guessed or dropped field would teach the wrong thing.
pub(crate) fn render(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let args = Args::parse(&block.arg, block.line, diagnostics);
    match parse(&block.body) {
        Ok(structs) => {
            let layouts: Vec<Layout<'_>> = structs.iter().map(lay_out).collect();
            draw::figure(args.quoted(0), &layouts)
        }
        Err(message) => {
            diagnostics.push(Diagnostic {
                line: block.line,
                message: format!("`:::memory`: {message}"),
            });
            String::new()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NODE: &str =
        "struct Node repr=C\n  flag: bool\n  count: u64\n  id: u16\ncompare repr=Rust";

    fn offsets<'a>(layout: &Layout<'a>) -> Vec<(&'a str, u64)> {
        layout
            .fields
            .iter()
            .map(|placed| (placed.field.name.as_str(), placed.offset))
            .collect()
    }

    #[test]
    fn repr_c_keeps_the_written_order_and_repr_rust_puts_the_widest_alignment_first() {
        let structs = parse(NODE).expect("two layouts");

        let c = lay_out(&structs[0]);
        let rust = lay_out(&structs[1]);

        assert_eq!(
            (offsets(&c), c.size, c.padding()),
            (vec![("flag", 0), ("count", 8), ("id", 16)], 24, 13)
        );
        assert_eq!(
            (offsets(&rust), rust.size, rust.padding()),
            (vec![("count", 0), ("id", 8), ("flag", 10)], 16, 5)
        );
    }

    #[test]
    fn the_sizes_are_the_compilers() {
        #[repr(C)]
        struct C {
            _a: u8,
            _b: u32,
            _c: [u16; 3],
        }
        #[repr(C, align(64))]
        struct Lined {
            _a: u64,
        }
        #[repr(C, packed)]
        struct Packed {
            _a: u8,
            _b: u64,
        }
        let size = |body: &str| lay_out(&parse(body).expect("a struct")[0]).size;

        assert_eq!(
            size("#[repr(C)]\nstruct C {\n a: u8,\n b: u32,\n c: [u16; 3],\n}"),
            size_of::<C>() as u64
        );
        assert_eq!(
            size(
                "#[repr(C, align(64))]\npub struct Lined {\n pub(crate) a: u64, // the counter\n}"
            ),
            size_of::<Lined>() as u64
        );
        assert_eq!(
            size("struct P repr=packed\na: u8\nb: u64"),
            size_of::<Packed>() as u64
        );
    }

    #[test]
    fn what_cannot_be_laid_out_is_named() {
        for (body, named) in [
            ("flag: bool", "names the struct"),
            ("struct A\nx: Widget", "size of `Widget` is not known"),
            ("struct A\nx Widget", "not `name: Type`"),
            ("struct A repr=Fast\nx: u8", "not one of C"),
            ("struct A\n", "between 1 and"),
            ("compare repr=C", "comes after a struct"),
        ] {
            let error = parse(body).expect_err(body);

            assert!(error.contains(named), "{body}: {error}");
        }
        assert!(parse("struct A\nx: Widget (size 24, align 8)").is_ok());
    }
}
