//! Loop and stagnation detection (plan §17). Deterministic and pure, so no model decides whether it is
//! stuck and a replayed run reaches the same verdict.

use std::collections::{BTreeMap, BTreeSet, VecDeque};

use serde::{Deserialize, Serialize};

use crate::ids::ToolName;

/// What the detectors saw repeating.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "pattern", rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Pattern {
    /// The same tool with identical arguments, called several times in a row.
    RepeatedCall {
        /// The tool.
        tool: String,
        /// How many times in a row.
        count: u32,
    },
    /// Two different calls alternating (A, B, A, B).
    Alternation {
        /// The first tool of the pair.
        first: String,
        /// The second tool of the pair.
        second: String,
    },
    /// Several steps with no new artifact, proposal or tool result.
    NoProgress {
        /// How many steps.
        steps: u32,
    },
    /// The same range of text proposed again and again.
    SameRange {
        /// How many times.
        count: u32,
    },
    /// Much written with nothing new to show for it.
    TokenGrowth {
        /// Tokens the model wrote since anything new appeared.
        tokens: u64,
    },
    /// The answer says a change was made that no tool was called for.
    UnmadeChange,
}

/// Thresholds. Defaults are chosen from replay evals later (plan §17); they are settings.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct DetectorConfig {
    /// Identical consecutive calls that count as a loop.
    pub repeat_threshold: u32,
    /// Model steps without progress that count as stuck.
    pub no_progress_steps: u32,
    /// Tokens the model wrote without progress that count as stuck. What it reads does not count: every step reads the whole
    /// conversation again, so one step over a long draft would look like a stuck run.
    pub no_progress_tokens: u64,
    /// Proposals on the same range that count as a loop.
    pub same_range_threshold: u32,
}

impl Default for DetectorConfig {
    fn default() -> Self {
        Self {
            repeat_threshold: 3,
            no_progress_steps: 6,
            no_progress_tokens: 40_000,
            same_range_threshold: 3,
        }
    }
}

const WINDOW: usize = 8;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
struct CallKey {
    tool: String,
    args_hash: u64,
}

/// The detectors' memory for one run.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Detector {
    recent: VecDeque<CallKey>,
    seen_results: BTreeSet<u64>,
    steps_since_progress: u32,
    tokens_since_progress: u64,
    ranges: BTreeMap<u64, u32>,
}

impl Detector {
    /// A fresh detector.
    pub fn new() -> Self {
        Self::default()
    }

    /// Records a call about to be made and reports a repeated or alternating pattern.
    pub fn observe_call(
        &mut self,
        config: &DetectorConfig,
        tool: &ToolName,
        args_hash: u64,
    ) -> Option<Pattern> {
        self.recent.push_back(CallKey {
            tool: tool.as_str().to_owned(),
            args_hash,
        });
        while self.recent.len() > WINDOW {
            self.recent.pop_front();
        }
        let threshold = config.repeat_threshold.max(2) as usize;
        let last = self.recent.back()?;
        let run = self
            .recent
            .iter()
            .rev()
            .take_while(|key| *key == last)
            .count();
        if run >= threshold {
            return Some(Pattern::RepeatedCall {
                tool: last.tool.clone(),
                count: run as u32,
            });
        }
        if self.recent.len() >= 4 {
            let tail: Vec<&CallKey> = self.recent.iter().rev().take(4).collect();
            let (d, c, b, a) = (tail[0], tail[1], tail[2], tail[3]);
            if a == c && b == d && a != b {
                return Some(Pattern::Alternation {
                    first: a.tool.clone(),
                    second: b.tool.clone(),
                });
            }
        }
        None
    }

    /// Records a tool result. A new artifact, a new proposal or a result never seen before counts as
    /// progress. `proposal_range` identifies the text range a proposal targeted, to catch the same range
    /// being proposed repeatedly.
    pub fn observe_result(
        &mut self,
        config: &DetectorConfig,
        result_hash: u64,
        new_artifact: bool,
        proposal_range: Option<u64>,
    ) -> Option<Pattern> {
        let new_result = self.seen_results.insert(result_hash);
        if new_result || new_artifact || proposal_range.is_some() {
            self.steps_since_progress = 0;
            self.tokens_since_progress = 0;
        }
        let range = proposal_range?;
        let count = self.ranges.entry(range).or_insert(0);
        *count += 1;
        let count = *count;
        (count >= config.same_range_threshold).then_some(Pattern::SameRange { count })
    }

    /// Records the end of a model step and reports steps or written tokens spent without progress.
    pub fn observe_step(
        &mut self,
        config: &DetectorConfig,
        written_tokens: u64,
    ) -> Option<Pattern> {
        self.steps_since_progress += 1;
        self.tokens_since_progress = self.tokens_since_progress.saturating_add(written_tokens);
        if self.steps_since_progress >= config.no_progress_steps {
            return Some(Pattern::NoProgress {
                steps: self.steps_since_progress,
            });
        }
        if self.tokens_since_progress >= config.no_progress_tokens {
            return Some(Pattern::TokenGrowth {
                tokens: self.tokens_since_progress,
            });
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tool(name: &str) -> ToolName {
        ToolName::new(name).expect("valid tool name")
    }

    fn calls(detector: &mut Detector, sequence: &[(&str, u64)]) -> Option<Pattern> {
        let config = DetectorConfig::default();
        let mut last = None;
        for (name, hash) in sequence {
            last = detector.observe_call(&config, &tool(name), *hash);
        }
        last
    }

    #[test]
    fn three_identical_calls_in_a_row_are_a_loop() {
        let found = calls(
            &mut Detector::new(),
            &[("search", 1), ("search", 1), ("search", 1)],
        );
        assert_eq!(
            found,
            Some(Pattern::RepeatedCall {
                tool: "search".into(),
                count: 3
            })
        );
    }

    #[test]
    fn two_identical_calls_are_not_a_loop() {
        assert_eq!(
            calls(&mut Detector::new(), &[("search", 1), ("search", 1)]),
            None
        );
    }

    #[test]
    fn same_tool_with_different_arguments_is_not_a_loop() {
        assert_eq!(
            calls(
                &mut Detector::new(),
                &[("search", 1), ("search", 2), ("search", 3)]
            ),
            None
        );
    }

    #[test]
    fn an_interrupted_repeat_does_not_count() {
        assert_eq!(
            calls(
                &mut Detector::new(),
                &[
                    ("search", 1),
                    ("search", 1),
                    ("read", 9),
                    ("search", 1),
                    ("search", 1)
                ]
            ),
            None
        );
    }

    #[test]
    fn a_b_a_b_is_an_alternation() {
        let found = calls(
            &mut Detector::new(),
            &[("search", 1), ("read", 2), ("search", 1), ("read", 2)],
        );
        assert_eq!(
            found,
            Some(Pattern::Alternation {
                first: "search".into(),
                second: "read".into()
            })
        );
    }

    #[test]
    fn a_b_a_c_is_not_an_alternation() {
        assert_eq!(
            calls(
                &mut Detector::new(),
                &[("search", 1), ("read", 2), ("search", 1), ("list", 3)]
            ),
            None
        );
    }

    #[test]
    fn steps_without_progress_trip_after_the_threshold() {
        let config = DetectorConfig {
            no_progress_steps: 3,
            ..DetectorConfig::default()
        };
        let mut detector = Detector::new();
        assert_eq!(detector.observe_step(&config, 10), None);
        assert_eq!(detector.observe_step(&config, 10), None);
        assert_eq!(
            detector.observe_step(&config, 10),
            Some(Pattern::NoProgress { steps: 3 })
        );
    }

    #[test]
    fn a_new_result_resets_the_no_progress_count() {
        let config = DetectorConfig {
            no_progress_steps: 3,
            ..DetectorConfig::default()
        };
        let mut detector = Detector::new();
        detector.observe_step(&config, 10);
        detector.observe_step(&config, 10);
        assert_eq!(detector.observe_result(&config, 77, false, None), None);
        assert_eq!(detector.observe_step(&config, 10), None);
    }

    #[test]
    fn the_same_result_twice_is_not_progress() {
        let config = DetectorConfig {
            no_progress_steps: 3,
            ..DetectorConfig::default()
        };
        let mut detector = Detector::new();
        detector.observe_result(&config, 5, false, None);
        detector.observe_step(&config, 1);
        detector.observe_step(&config, 1);
        detector.observe_result(&config, 5, false, None);
        assert_eq!(
            detector.observe_step(&config, 1),
            Some(Pattern::NoProgress { steps: 3 })
        );
    }

    #[test]
    fn many_tokens_without_progress_trip_token_growth() {
        let config = DetectorConfig {
            no_progress_tokens: 100,
            ..DetectorConfig::default()
        };
        let mut detector = Detector::new();
        assert_eq!(detector.observe_step(&config, 60), None);
        assert_eq!(
            detector.observe_step(&config, 60),
            Some(Pattern::TokenGrowth { tokens: 120 })
        );
    }

    #[test]
    fn the_same_range_proposed_three_times_is_a_loop() {
        let config = DetectorConfig::default();
        let mut detector = Detector::new();
        assert_eq!(detector.observe_result(&config, 1, false, Some(42)), None);
        assert_eq!(detector.observe_result(&config, 2, false, Some(42)), None);
        assert_eq!(
            detector.observe_result(&config, 3, false, Some(42)),
            Some(Pattern::SameRange { count: 3 })
        );
    }

    #[test]
    fn different_ranges_do_not_add_up() {
        let config = DetectorConfig::default();
        let mut detector = Detector::new();
        for range in [1, 2, 3, 4] {
            assert_eq!(
                detector.observe_result(&config, range, false, Some(range)),
                None
            );
        }
    }
}
