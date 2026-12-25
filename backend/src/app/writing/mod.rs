//! The one way a model's words get into a post (docs/ARCHITECTURE.md, "Writing with a model").
//!
//! Five parts of the site ask a model to write: the assistant's tools, the editor's block composer, "Start a post", "Make it
//! visual" and the job that writes a piece from an idea. Each decides what to ask for. What a model is told about writing for this
//! blog ([`rules`]), how much of a draft it is shown ([`shown`]), what is wrong with an answer ([`judge`]) and how it is asked
//! again ([`rounds()`]) is here once, so what is learned from one of them holds for all.

mod job;
mod json;
mod judge;
mod rounds;
pub mod rules;
mod shown;
mod tidy;

pub use job::{holds_program, is_program, small_job};
pub use json::{array_in, object_in};
pub use judge::{Fault, Faults, Judged, faults, judge, unwrapped, without_broken_blocks};
pub use rounds::{ANSWER_TOKENS, Refused, TRIES, asked, rounds};
pub use shown::{
    SHOWN, SHOWN_FOR_A_SECTION, blocks_in, end_of, fit_draft, headings, start_of, told_in_words,
};
pub use tidy::tidied;
