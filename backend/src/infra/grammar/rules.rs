//! Harper's rules that are left out: on correct technical English they only misfire.
//!
//! Measured on 1.3 MB of the project's own prose and the sample posts (ADR 2026-12-22-grammar-reads-blocks). A rule is
//! here when what it said there was wrong, and right only about taste where it was not wrong. They are not offered in the
//! Checks list either: a switch that only adds noise is no choice.

/// Beside every `Expand…` rule: units and short forms are how the subject is written ("10 ms", "4 KiB", "config").
const LEFT_OUT: &[&str] = &[
    // Guess at how two words join or split, and take a term for the wrong one: "hash map", "row lock", "cron job".
    "CompoundNouns",
    "DisjointPrefixes",
    "MergeWords",
    "PhrasalVerbAsCompoundNoun",
    "RoadMap",
    "SplitWords",
    "ToDoHyphen",
    "AWhile",
    "Everyone",
    "Overall",
    "OutOfDate",
    "BuiltIn",
    "InDemandInDepth",
    "LeftRightHand",
    "Nowhere",
    // Read a sentence's grammar from the likely part of speech of each word, which a technical noun is not.
    "MassNouns",
    "MissingDeterminer",
    "MissingPreposition",
    "MissingTo",
    "InflectedVerbAfterTo",
    "OneOfTheSingular",
    "PronounContraction",
    "QuantifierNumeralConflict",
    "ThatThan",
    "ToTwoToo",
    "TheHowWhy",
    "WrongNegative",
    // Capitals by one spelling per word: "NS" for "ns", "Stack Overflow" for a stack overflow, "Day One" for day one.
    "CompaniesProductsAndTrademarks",
    "DayOneNames",
    "Months",
    "OrthographicConsistency",
    "UseTitleCase",
    // Taste. Long sentences are the style layer's (`frontend/lib/editor/styleChecks.ts`).
    "AdjectiveDoubleDegree",
    "AvoidAndAlso",
    "CallThem",
    "CondenseAllThe",
    "Dashes",
    "DiscourseMarkers",
    "EllipsisLength",
    "Excellent",
    "HelloGreeting",
    "HopHope",
    "LetsConfusion",
    "LongSentences",
    "MoreBetter",
    "NumericRangeEnDash",
    "OkToOkay",
    "UseEllipsisCharacter",
];

pub fn is_left_out(rule: &str) -> bool {
    rule.starts_with("Expand") || LEFT_OUT.contains(&rule)
}
