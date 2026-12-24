//! Motion made calm enough for every reader (docs/AGENT-PLAN.md §34 W21): the one-press fix for a drawing that can flash or that
//! plays on with no way to stop it. Only times and repeat counts in the block's own CSS and SMIL change, and the result is read
//! by the audit again, so a drawing is either settled or left as it was.

use std::ops::Range;

use super::{
    AUTOPLAY_LIMIT_SECONDS, FLASH_PERIOD_SECONDS, Rule, attribute, audit, declarations, listed,
    motions, seconds, tags, words,
};

/// The period a flashing animation is slowed to: two a second, clear of the three WCAG allows.
const CALM_PERIOD_SECONDS: f64 = 0.5;
const SMIL_TAGS: [&str; 4] = ["animate", "animateTransform", "animateMotion", "set"];
/// The CSS declarations that hold times of an animation, all of which move together so the parts of a drawing stay in step.
const TIMED: [&str; 3] = ["animation", "animation-duration", "animation-delay"];

/// `block` with its animations slowed until none can flash, and ending within five seconds where nothing in it pauses them.
/// `None` when there is neither problem, or when times and counts alone do not settle it.
pub fn calmed(block: &str) -> Option<String> {
    if !(has(block, Rule::Flashing) || has(block, Rule::Autoplay)) {
        return None;
    }
    let mut text = block.to_owned();
    if let Some(shortest) = shortest_repeat(&text).filter(|period| *period < FLASH_PERIOD_SECONDS) {
        text = paced(&text, CALM_PERIOD_SECONDS / shortest);
    }
    if has(&text, Rule::Autoplay) {
        text = counted(&text);
    }
    // What still runs too long is a single slow pass, which only a quicker pace can shorten.
    if has(&text, Rule::Autoplay)
        && let Some(longest) = longest_play(&text)
    {
        text = paced(&text, AUTOPLAY_LIMIT_SECONDS / longest);
    }
    let settled = !has(&text, Rule::Flashing) && !has(&text, Rule::Autoplay);
    settled.then_some(text)
}

fn has(block: &str, rule: Rule) -> bool {
    audit(block).iter().any(|issue| issue.rule == rule)
}

fn shortest_repeat(text: &str) -> Option<f64> {
    motions(text)
        .iter()
        .filter(|motion| motion.repeats)
        .filter_map(|motion| motion.period)
        .filter(|period| *period > 0.0)
        .min_by(f64::total_cmp)
}

fn longest_play(text: &str) -> Option<f64> {
    motions(text)
        .iter()
        .filter_map(|motion| motion.total)
        .max_by(f64::total_cmp)
}

/// Every time of every animation multiplied by `factor`.
fn paced(text: &str, factor: f64) -> String {
    let css = TIMED
        .iter()
        .flat_map(|property| declarations(text, property));
    let smil = SMIL_TAGS
        .iter()
        .flat_map(|name| tags(text, name))
        .flat_map(|tag| ["dur", "begin", "end", "repeatDur"].map(|name| attribute(tag, name)))
        .flatten();
    let edits = css
        .chain(smil)
        .map(|value| (place_of(text, value), scaled(value, factor)))
        .collect();
    edited(text, edits)
}

/// Every animation that would play for longer than the limit given a number of repeats that ends in time.
fn counted(text: &str) -> String {
    let mut edits = Vec::new();
    let mut limit = |written: &str, period: Option<f64>, returns: bool| {
        let Some(period) = period.filter(|period| *period > 0.0) else {
            return;
        };
        let too_many = match written.parse::<f64>() {
            Ok(count) => count > 1.0 && count * period > AUTOPLAY_LIMIT_SECONDS,
            Err(_) => written == "infinite" || written == "indefinite",
        };
        if too_many {
            edits.push((
                place_of(text, written),
                repeats(period, returns).to_string(),
            ));
        }
    };
    for animation in declarations(text, "animation").flat_map(listed) {
        let period = words(animation).find_map(seconds);
        let returns = words(animation).any(|word| word.starts_with("alternate"));
        for word in words(animation) {
            limit(word, period, returns);
        }
    }
    let period =
        declarations(text, "animation-duration").find_map(|value| listed(value).find_map(seconds));
    let returns =
        declarations(text, "animation-direction").any(|value| value.contains("alternate"));
    for count in declarations(text, "animation-iteration-count").flat_map(listed) {
        limit(count.trim(), period, returns);
    }
    for tag in SMIL_TAGS.iter().flat_map(|name| tags(text, name)) {
        if let Some(count) = attribute(tag, "repeatCount") {
            limit(count, attribute(tag, "dur").and_then(seconds), false);
        }
    }
    edited(text, edits)
}

/// How often a cycle of `period` seconds fits in the limit. One that goes there and back gets an even number, so it rests where
/// it started.
fn repeats(period: f64, returns: bool) -> u32 {
    let fits = (AUTOPLAY_LIMIT_SECONDS / period).floor().max(1.0) as u32;
    if returns && fits > 1 {
        fits - fits % 2
    } else {
        fits
    }
}

/// `value` with each time in it (`1.5s`, `300ms`) multiplied by `factor`; names and numbers without a unit stay.
fn scaled(value: &str, factor: f64) -> String {
    let mut out = String::with_capacity(value.len());
    let mut rest = value;
    let mut follows_name = false;
    while let Some(first) = rest.chars().next() {
        let digits = rest
            .find(|c: char| !(c.is_ascii_digit() || c == '.'))
            .unwrap_or(rest.len());
        let unit = &rest[digits..];
        let unit = ["ms", "s"].into_iter().find(|name| {
            unit.strip_prefix(name)
                .is_some_and(|after| !after.starts_with(|c: char| c.is_alphanumeric() || c == '-'))
        });
        let time = (digits > 0 && !follows_name)
            .then(|| rest[..digits].parse::<f64>().ok())
            .flatten()
            .zip(unit);
        let taken = match time {
            Some((number, unit)) => {
                let places = if unit == "ms" { 1.0 } else { 1000.0 };
                out.push_str(&format!(
                    "{}{unit}",
                    (number * factor * places).round() / places
                ));
                digits + unit.len()
            }
            None => {
                let whole = digits.max(first.len_utf8());
                out.push_str(&rest[..whole]);
                whole
            }
        };
        follows_name = rest[..taken]
            .chars()
            .next_back()
            .is_some_and(|c| c.is_alphanumeric() || c == '_' || c == '-' && follows_name);
        rest = &rest[taken..];
    }
    out
}

/// Where `part`, a slice of `text`, sits in it.
fn place_of(text: &str, part: &str) -> Range<usize> {
    let start = part.as_ptr() as usize - text.as_ptr() as usize;
    start..start + part.len()
}

fn edited(text: &str, mut edits: Vec<(Range<usize>, String)>) -> String {
    edits.sort_by_key(|(place, _)| place.start);
    let mut out = String::with_capacity(text.len());
    let mut at = 0;
    for (place, with) in edits {
        out.push_str(&text[at..place.start]);
        out.push_str(&with);
        at = place.end;
    }
    out.push_str(&text[at..]);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const STILL: &str = "@media (prefers-reduced-motion: reduce){*{animation:none}}";

    fn css(rules: &str) -> String {
        format!(
            ":::diagram \"Pulse\"\n<svg viewBox=\"0 0 9 9\"><style>{rules} {STILL}</style><rect class=\"x\"/></svg>\n:::"
        )
    }

    #[test]
    fn a_loop_ends_within_five_seconds_and_one_that_goes_back_and_forth_rests_where_it_started() {
        assert_eq!(
            calmed(&css(".x{animation:spin 2s linear infinite}")).unwrap(),
            css(".x{animation:spin 2s linear 2}")
        );
        assert_eq!(
            calmed(&css(
                ".x{animation:beat 1s cubic-bezier(.4, 0, 1, 1) infinite alternate, fade 1s 2s}"
            ))
            .unwrap(),
            css(".x{animation:beat 1s cubic-bezier(.4, 0, 1, 1) 4 alternate, fade 1s 2s}")
        );
        assert_eq!(
            calmed(&css(
                ".x{animation-duration:2s;animation-iteration-count:infinite}"
            ))
            .unwrap(),
            css(".x{animation-duration:2s;animation-iteration-count:2}")
        );
    }

    #[test]
    fn a_flashing_drawing_is_slowed_as_a_whole_so_its_parts_stay_in_step() {
        assert_eq!(
            calmed(&css(
                ".x{animation:p2s 100ms infinite} .y{animation:slide 1s .2s} .z{animation-play-state:paused}"
            ))
            .unwrap(),
            css(".x{animation:p2s 500ms infinite} .y{animation:slide 5s 1s} .z{animation-play-state:paused}")
        );
    }

    #[test]
    fn a_slow_pass_that_outlasts_the_limit_is_shortened() {
        assert_eq!(
            calmed(&css(".x{animation:slide 10s 1s ease}")).unwrap(),
            css(".x{animation:slide 5s 0.5s ease}")
        );
    }

    #[test]
    fn motion_written_as_svg_elements_is_settled_too() {
        let drawing = |timing: &str| {
            format!(
                ":::diagram \"Pulse\"\n<svg viewBox=\"0 0 9 9\"><circle><animate attributeName=\"r\" {timing}/></circle></svg>\n:::"
            )
        };
        assert_eq!(
            calmed(&drawing(
                "dur=\"0.1s\" begin=\"a.end+0.2s\" repeatCount=\"indefinite\""
            ))
            .unwrap(),
            drawing("dur=\"0.5s\" begin=\"a.end+1s\" repeatCount=\"10\"")
        );
    }

    #[test]
    fn what_has_no_problem_or_cannot_be_settled_by_times_alone_is_left_alone() {
        assert_eq!(calmed(&css(".x{animation:fade 1s}")), None);
        // Slowed until the fast part is calm, the slow one runs on; quickened until it ends in time, the fast one flashes.
        assert_eq!(
            calmed(&css(".x{animation:blink 100ms 2} .y{animation:slide 20s}")),
            None
        );
        assert_eq!(
            calmed(&css(".x{animation:spin var(--slow) infinite}")),
            None
        );
    }
}
