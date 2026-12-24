//! The accessibility and motion audit (docs/AGENT-PLAN.md §34 W21).
//!
//! Static rules over the Markdown a person or the assistant wrote: an image has alt text, a figure says what it shows,
//! nothing moves without a `prefers-reduced-motion` path, nothing loops without a way to stop it, nothing flashes more
//! than three times a second, colour comes from the theme's tokens, a text colour clears 4.5:1 on the page in both
//! themes, and nothing is held wider than a phone. It reads the source, not the rendered page, so computed styles are out of
//! reach. Vague link text stays with the editor's Checks, which read the document; so does heading order there, while a
//! change made on the server is held to the same rule by [`added_problems`].
//!
//! The same function runs natively (the review route, the assistant's tool) and in the editor as WASM, so a proposal
//! is held to what the Checks tab shows.

use std::sync::LazyLock;

use serde::Serialize;

use crate::catalogue::{self, ToldBy};

pub mod calm;
pub(crate) mod themes;

/// Longest a moving figure may play on its own before a reader needs a way to stop it (WCAG 2.2.2).
const AUTOPLAY_LIMIT_SECONDS: f64 = 5.0;
/// Shortest period of a repeating animation before it counts as flashing: more than three a second (WCAG 2.3.1).
const FLASH_PERIOD_SECONDS: f64 = 1.0 / 3.0;
/// WCAG AA for body text.
const TEXT_CONTRAST_MIN: f64 = 4.5;
/// Narrowest screen a page must fit without scrolling sideways (WCAG 1.4.10).
const PHONE_WIDTH_PX: f64 = 320.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Rule {
    ImageAlt,
    FigureText,
    Motion,
    Autoplay,
    Flashing,
    Colour,
    Contrast,
    Reflow,
    HeadingOrder,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Error,
    Warn,
    Note,
}

/// One problem a reader who cannot see, cannot bear motion, or reads in another theme would meet.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct AccessIssue {
    /// 1-based line of the block the problem is in.
    pub line: usize,
    pub rule: Rule,
    pub severity: Severity,
    pub title: String,
    pub detail: String,
    /// Inside a `:::` block, which the Checks tab's own image rule never looks into.
    pub nested: bool,
}

/// A run of source: one top-level directive with everything inside it, or the plain text between directives.
struct Region {
    line: usize,
    name: Option<String>,
    opening: String,
    text: String,
    /// The line after the last one in `text`.
    next_line: usize,
}

/// Every accessibility and motion problem in `markdown`, in line order.
pub fn audit(markdown: &str) -> Vec<AccessIssue> {
    let mut issues = Vec::new();
    let mut before: Option<Region> = None;
    for region in regions(markdown) {
        audit_region(&region, before.as_ref(), &mut issues);
        before = Some(region);
    }
    issues
}

/// The issues in `after` that `before` did not already have (by rule and title, counting repeats), so a proposal is
/// not blamed for a problem that was already in the text it replaces.
pub fn new_issues(before: &str, after: &str) -> Vec<AccessIssue> {
    let mut had: Vec<(Rule, String)> = audit(before)
        .into_iter()
        .map(|issue| (issue.rule, issue.title))
        .collect();
    audit(after)
        .into_iter()
        .filter(|issue| {
            match had
                .iter()
                .position(|(rule, title)| *rule == issue.rule && *title == issue.title)
            {
                Some(index) => {
                    had.swap_remove(index);
                    false
                }
                None => true,
            }
        })
        .collect()
}

/// What a change from `before` to `after` would add for a reader to trip on: every new finding of the audit worth acting on,
/// and every heading that skips a level where none did. A proposal is held to this over the whole document, because a
/// heading or a figure is only wrong next to what is around it.
pub fn added_problems(before: &str, after: &str) -> Vec<AccessIssue> {
    let mut added: Vec<AccessIssue> = new_issues(before, after)
        .into_iter()
        .filter(|issue| issue.severity != Severity::Note)
        .collect();
    let already = skipped_levels(before);
    added.extend(skipped_levels(after).into_iter().filter(|skip| {
        !already
            .iter()
            .any(|old| old.title == skip.title && old.detail == skip.detail)
    }));
    added.sort_by_key(|issue| issue.line);
    added
}

/// Headings that go down more than one level at once. The page title is the H1, so the first may start at H2.
pub fn skipped_levels(markdown: &str) -> Vec<AccessIssue> {
    let mut found = Vec::new();
    let mut previous = 1;
    for region in regions(markdown)
        .iter()
        .filter(|region| region.name.is_none())
    {
        for (offset, line) in region.text.lines().enumerate() {
            let Some((level, words)) = heading(line) else {
                continue;
            };
            if level > previous + 1 {
                found.push(AccessIssue {
                    line: region.line + offset,
                    rule: Rule::HeadingOrder,
                    severity: Severity::Warn,
                    title: format!("H{previous} is followed by H{level}"),
                    detail: format!("“{words}” skips a level; make it an H{}.", previous + 1),
                    nested: false,
                });
            }
            previous = level;
        }
    }
    found
}

/// The level and words of an ATX heading line.
fn heading(line: &str) -> Option<(usize, &str)> {
    let indent = line.len() - line.trim_start_matches(' ').len();
    let text = line.trim();
    let level = text.bytes().take_while(|byte| *byte == b'#').count();
    let words = &text[level..];
    ((1..=6).contains(&level) && indent < 4 && words.starts_with(char::is_whitespace))
        .then(|| (level, words.trim().trim_end_matches('#').trim_end()))
}

fn audit_region(region: &Region, before: Option<&Region>, issues: &mut Vec<AccessIssue>) {
    let nested = region.name.is_some();
    let text = region.text.as_str();
    let mut report = |rule, severity, title: &str, detail: String| {
        issues.push(AccessIssue {
            line: region.line,
            rule,
            severity,
            title: title.to_owned(),
            detail,
            nested,
        });
    };

    if has_image_without_alt(text) {
        report(
            Rule::ImageAlt,
            Severity::Warn,
            "An image has no alt text",
            "Screen readers skip it, and search cannot read it.".into(),
        );
    }
    let spec = region.name.as_deref().and_then(catalogue::find);
    let told_by = spec.map_or(ToldBy::Words, |spec| spec.told_by);
    if let Some((spec, (severity, missing))) = spec.zip(untold(told_by, region, before)) {
        report(
            Rule::FigureText,
            severity,
            "A figure has no text alternative",
            format!("`:::{}` {missing}", spec.name),
        );
    }

    let motions = motions(text);
    if !motions.is_empty() {
        // The site itself holds SVG elements that move (`activateRenderedDoc`); only CSS needs a path of its own.
        if moves_by_css(text) && !text.contains("prefers-reduced-motion") {
            report(Rule::Motion, Severity::Warn, "It moves with no reduced-motion path", "Add `@media (prefers-reduced-motion: reduce)` that stops or shortens the animation.".into());
        }
        let looping = motions.iter().any(|motion| motion.infinite);
        let long = motions.iter().any(|motion| {
            motion
                .total
                .is_some_and(|total| total > AUTOPLAY_LIMIT_SECONDS)
        });
        let stoppable = told_by == ToldBy::Steps
            || text.contains("animation-play-state")
            || text.contains("<button");
        let flashing = motions.iter().find(|motion| {
            motion.repeats
                && motion
                    .period
                    .is_some_and(|period| period < FLASH_PERIOD_SECONDS)
        });
        if let Some(period) = flashing.and_then(|motion| motion.period) {
            report(
                Rule::Flashing,
                Severity::Error,
                "It can flash more than three times a second",
                format!(
                    "An animation repeats about {:.0} times a second; keep it under three (WCAG 2.3.1).",
                    1.0 / period
                ),
            );
        } else if (looping || long) && !stoppable {
            report(Rule::Autoplay, Severity::Warn, "It plays on its own with no way to stop it", "Moving content that starts by itself and lasts over 5 seconds needs a pause control (WCAG 2.2.2).".into());
        }
    }

    if has_colour_literal(text) {
        report(
            Rule::Colour,
            Severity::Warn,
            "It uses a colour literal",
            "Use a theme token such as var(--acc), so the colour follows the theme.".into(),
        );
    }
    if let Some(problem) = wider_than_a_phone(text) {
        report(
            Rule::Reflow,
            Severity::Warn,
            "It is wider than a phone screen",
            problem,
        );
    }
    for label in weak_labels(text) {
        let named: Vec<&str> = label.themes.iter().take(3).copied().collect();
        let more = label.themes.len().saturating_sub(named.len());
        let list = if more > 0 {
            format!("{} and {more} more", named.join(", "))
        } else {
            named.join(", ")
        };
        let severity = if label.in_default_family {
            Severity::Warn
        } else {
            Severity::Note
        };
        report(
            Rule::Contrast,
            severity,
            "Text is hard to read in some themes",
            format!(
                "A label in var(--{}) is under 4.5:1 on the page in {list}.",
                label.token
            ),
        );
    }
}

// ── regions ──

fn regions(markdown: &str) -> Vec<Region> {
    // A fence that never closes swallows the rest, as the renderer does.
    let mut found: Vec<Region> = Vec::new();
    let mut current: Option<usize> = None;
    let mut depth = 0usize;
    let mut fence: Option<String> = None;
    for (index, raw) in markdown.lines().enumerate() {
        let line = raw.trim();
        let mark = fence_mark(line);
        if let Some(open) = &fence {
            if mark.as_deref().is_some_and(|mark| {
                mark.starts_with(open.chars().next().unwrap_or('`'))
                    && mark.len() >= open.len()
                    && line == mark
            }) {
                fence = None;
            }
            continue;
        }
        if let Some(mark) = mark {
            fence = Some(mark);
            continue;
        }
        if let Some(name) = fence_name(line) {
            if depth == 0 {
                found.push(Region {
                    line: index + 1,
                    name: Some(name),
                    opening: line.to_owned(),
                    text: line.to_owned(),
                    next_line: index + 2,
                });
                current = Some(found.len() - 1);
            } else if let Some(open) = current {
                found[open].text.push('\n');
                found[open].text.push_str(line);
            }
            depth += 1;
            continue;
        }
        if line == ":::" && depth > 0 {
            if let Some(open) = current {
                found[open].text.push('\n');
                found[open].text.push_str(line);
            }
            depth -= 1;
            if depth == 0 {
                current = None;
            }
            continue;
        }
        if depth > 0 {
            if let Some(open) = current {
                found[open].text.push('\n');
                found[open].text.push_str(raw);
            }
            continue;
        }
        if line.is_empty() {
            continue;
        }
        match found.last_mut() {
            Some(last) if last.name.is_none() && last.next_line == index + 1 => {
                last.next_line += 1;
                last.text.push('\n');
                last.text.push_str(raw);
            }
            _ => found.push(Region {
                line: index + 1,
                name: None,
                opening: line.to_owned(),
                text: raw.to_owned(),
                next_line: index + 2,
            }),
        }
    }
    found
}

/// The run of backticks or tildes that opens or closes a code fence on this (trimmed) line.
fn fence_mark(line: &str) -> Option<String> {
    let first = line.chars().next().filter(|c| *c == '`' || *c == '~')?;
    let run: String = line.chars().take_while(|c| *c == first).collect();
    (run.len() >= 3).then_some(run)
}

/// The name of a `:::name` opener on this (trimmed) line.
fn fence_name(line: &str) -> Option<String> {
    let rest = line.strip_prefix(":::")?;
    let name: String = rest
        .chars()
        .take_while(|c| c.is_ascii_lowercase() || *c == '-')
        .collect();
    let after = &rest[name.len()..];
    (!name.is_empty() && (after.is_empty() || after.starts_with(char::is_whitespace)))
        .then_some(name)
}

// ── images and figures ──

fn has_image_without_alt(text: &str) -> bool {
    markdown_empty_alt(text) || html_images(text).any(|tag| !has_nonempty_attribute(tag, "alt"))
}

fn markdown_empty_alt(text: &str) -> bool {
    let mut rest = text;
    while let Some(start) = rest.find("![") {
        let after = &rest[start + 2..];
        let Some(close) = after.find(']') else {
            return false;
        };
        if after[..close].trim().is_empty() && after[close + 1..].starts_with('(') {
            return true;
        }
        rest = &after[close..];
    }
    false
}

fn html_images(text: &str) -> impl Iterator<Item = &str> {
    tags(text, "img")
}

// These run over every line of a draft on each keystroke, so they look for the one character a tag, an attribute or a
// declaration cannot do without and read what is beside it. Searching for each name instead costs a search per name.

/// The opening tags named `name` (`<img src="…">`), without the angle brackets.
fn tags<'a>(text: &'a str, name: &'a str) -> impl Iterator<Item = &'a str> {
    tags_with_any(text).filter(move |tag| {
        tag.strip_prefix(name).is_some_and(|after| {
            after.is_empty() || after.starts_with(|c: char| c.is_whitespace() || c == '/')
        })
    })
}

/// The value of `attribute="…"` (or single-quoted) in an opening tag, when it is there.
fn attribute<'a>(tag: &'a str, attribute: &str) -> Option<&'a str> {
    for (equals, _) in tag.match_indices('=') {
        let Some(before) = tag[..equals].trim_end().strip_suffix(attribute) else {
            continue;
        };
        let rest = tag[equals + 1..].trim_start();
        let quote = rest.chars().next().filter(|c| *c == '"' || *c == '\'')?;
        if !(before.is_empty() || before.ends_with(char::is_whitespace)) {
            continue;
        }
        let value = &rest[1..];
        return value.find(quote).map(|end| &value[..end]);
    }
    None
}

fn has_nonempty_attribute(tag: &str, name: &str) -> bool {
    attribute(tag, name).is_some_and(|value| !value.trim().is_empty())
}

/// What is missing for a reader who cannot see the block, by the rule its registry entry names, and how much it matters.
fn untold(
    told_by: ToldBy,
    region: &Region,
    before: Option<&Region>,
) -> Option<(Severity, &'static str)> {
    let captioned = is_captioned(&region.opening);
    let text = region.text.as_str();
    let (told, severity, missing) = match told_by {
        ToldBy::Words | ToldBy::Checked => return None,
        ToldBy::Caption => (
            captioned,
            Severity::Warn,
            "needs a quoted caption that says what it shows.",
        ),
        ToldBy::Drawing => (
            captioned || !text.contains("<svg") || is_titled(text),
            Severity::Warn,
            "needs a quoted caption or a <title> that says what it shows.",
        ),
        ToldBy::Steps => (
            steps(text).all(|step| {
                !step.contains("<svg")
                    || is_captioned(step.lines().next().unwrap_or_default())
                    || is_titled(step)
            }),
            Severity::Warn,
            "needs a quoted caption on every step that says what it shows.",
        ),
        // Whether the text before it speaks of the drawing is a guess, so this one only advises.
        ToldBy::SentenceBefore => (
            before.is_some_and(|region| {
                region.name.is_none()
                    && region
                        .text
                        .lines()
                        .last()
                        .is_some_and(|line| heading(line).is_none())
            }),
            Severity::Note,
            "needs a sentence before it that says what it shows.",
        ),
    };
    (!told).then_some((severity, missing))
}

fn is_captioned(opening: &str) -> bool {
    opening
        .split('"')
        .nth(1)
        .is_some_and(|caption| !caption.trim().is_empty())
}

fn is_titled(svg: &str) -> bool {
    ["<title", "aria-label=", "aria-labelledby="]
        .iter()
        .any(|name| svg.contains(name))
}

/// The `:::step` blocks in the text of a sequence, each from its opening line on.
fn steps(text: &str) -> impl Iterator<Item = &str> {
    text.split("\n:::step").skip(1)
}

// ── motion ──

/// One animation the text starts: how long a cycle is, whether it repeats and how long it plays in all.
#[derive(Debug, Clone, Copy)]
struct Motion {
    period: Option<f64>,
    repeats: bool,
    infinite: bool,
    total: Option<f64>,
}

fn motions(text: &str) -> Vec<Motion> {
    let mut found = Vec::new();
    for tag in ["animate", "animateTransform", "animateMotion", "set"] {
        for opening in tags(text, tag) {
            let period = attribute(opening, "dur").and_then(seconds);
            let repeat = attribute(opening, "repeatCount");
            let infinite = repeat == Some("indefinite");
            let count = repeat
                .and_then(|count| count.parse::<f64>().ok())
                .unwrap_or(1.0);
            found.push(Motion {
                period,
                repeats: infinite || count > 1.0,
                infinite,
                total: if infinite {
                    None
                } else {
                    period.map(|p| p * count)
                },
            });
        }
    }
    for declaration in css_animations(text) {
        found.push(declaration);
    }
    if text.contains("@keyframes") && found.is_empty() {
        found.push(Motion {
            period: None,
            repeats: false,
            infinite: false,
            total: None,
        });
    }
    if text.contains("transition:") && found.is_empty() {
        found.push(Motion {
            period: None,
            repeats: false,
            infinite: false,
            total: None,
        });
    }
    found
}

fn moves_by_css(text: &str) -> bool {
    text.contains("@keyframes")
        || text.contains("transition:")
        || ["animation", "animation-duration"]
            .iter()
            .any(|property| declarations(text, property).next().is_some())
}

/// The CSS `animation` shorthands and `animation-duration`/`-iteration-count` pairs in the text.
fn css_animations(text: &str) -> Vec<Motion> {
    let mut found = Vec::new();
    for animation in declarations(text, "animation").flat_map(listed) {
        let mut period = None;
        let mut infinite = false;
        let mut count = 1.0;
        for token in words(animation) {
            if token == "infinite" {
                infinite = true;
            } else if let Some(time) = seconds(token) {
                // The first time in the shorthand is the duration; the second is the delay.
                period.get_or_insert(time);
            } else if let Ok(number) = token.parse::<f64>() {
                count = number;
            }
        }
        found.push(Motion {
            period,
            repeats: infinite || count > 1.0,
            infinite,
            total: if infinite {
                None
            } else {
                period.map(|p| p * count)
            },
        });
    }
    let duration = declarations(text, "animation-duration").find_map(seconds_of_first);
    let iterations = declarations(text, "animation-iteration-count").next();
    if let Some(period) = duration {
        let infinite = iterations.is_some_and(|value| value.trim() == "infinite");
        let count = iterations
            .and_then(|value| value.trim().parse::<f64>().ok())
            .unwrap_or(1.0);
        found.push(Motion {
            period: Some(period),
            repeats: infinite || count > 1.0,
            infinite,
            total: if infinite { None } else { Some(period * count) },
        });
    }
    found
}

/// The parts of a CSS value between separators at its top level; what is inside `cubic-bezier(…)` stays whole.
fn split_outside_brackets(
    value: &str,
    separates: impl Fn(char) -> bool,
) -> impl Iterator<Item = &str> {
    let mut depth = 0usize;
    value
        .split(move |c| {
            match c {
                '(' => depth += 1,
                ')' => depth = depth.saturating_sub(1),
                _ => {}
            }
            depth == 0 && separates(c)
        })
        .filter(|part| !part.is_empty())
}

/// The items of a comma-separated CSS value.
fn listed(value: &str) -> impl Iterator<Item = &str> {
    split_outside_brackets(value, |c| c == ',')
}

/// The words of one item of a CSS value.
fn words(value: &str) -> impl Iterator<Item = &str> {
    split_outside_brackets(value, char::is_whitespace)
}

fn seconds_of_first(value: &str) -> Option<f64> {
    value.split_whitespace().find_map(seconds)
}

/// Every `name: value` in the text: all that is written before the colon, and the value.
fn declared(text: &str) -> impl Iterator<Item = (&str, &str)> {
    text.match_indices(':').map(|(colon, _)| {
        let value = &text[colon + 1..];
        let end = value.find([';', '}', '"', '\n']).unwrap_or(value.len());
        (text[..colon].trim_end(), value[..end].trim())
    })
}

/// Whether what is written before a colon ends in exactly this property name.
fn ends_in_property(before: &str, property: &str) -> bool {
    before
        .strip_suffix(property)
        .is_some_and(|rest| !rest.ends_with(|c: char| c.is_alphanumeric() || c == '-'))
}

/// The values of every `property: value` declaration with exactly this property name.
fn declarations<'a>(text: &'a str, property: &str) -> impl Iterator<Item = &'a str> {
    declared(text)
        .filter(move |(before, _)| ends_in_property(before, property))
        .map(|(_, value)| value)
}

/// `"1.5s"` or `"300ms"` as seconds.
fn seconds(token: &str) -> Option<f64> {
    let token = token.trim();
    if let Some(milliseconds) = token.strip_suffix("ms") {
        return milliseconds.parse::<f64>().ok().map(|value| value / 1000.0);
    }
    token.strip_suffix('s')?.parse::<f64>().ok()
}

// ── width ──

/// Why the text would push a phone's page sideways: a drawing that cannot scale, or a width held in pixels.
fn wider_than_a_phone(text: &str) -> Option<String> {
    let stiff_drawing = tags(text, "svg").any(|tag| {
        attribute(tag, "viewBox").is_none()
            && attribute(tag, "width")
                .and_then(pixels)
                .is_some_and(|width| width > PHONE_WIDTH_PX)
    });
    if stiff_drawing {
        return Some(
            "A drawing has a fixed width and no viewBox, so it cannot shrink; give it a viewBox."
                .to_owned(),
        );
    }
    if !text.contains("style") {
        return None;
    }
    tags_with_any(text)
        .filter_map(|tag| attribute(tag, "style"))
        .find_map(|style| {
            let widest = |property| {
                declarations(style, property)
                    .filter_map(pixels)
                    .find(|width| *width > PHONE_WIDTH_PX)
            };
            // A width with a max-width beside it gives way on a small screen; a min-width never does.
            let gives_way = declarations(style, "max-width").next().is_some();
            widest("min-width").or_else(|| widest("width").filter(|_| !gives_way))
        })
        .map(|width| {
            format!("Something is held {width:.0}px wide; use max-width so it can shrink.")
        })
}

/// `"600"` or `"600px"` as a number of pixels; other units follow the screen or the text.
fn pixels(value: &str) -> Option<f64> {
    let value = value.trim();
    value
        .strip_suffix("px")
        .unwrap_or(value)
        .trim()
        .parse()
        .ok()
}

// ── colour ──

const COLOUR_PROPERTIES: [&str; 7] = [
    "fill",
    "stroke",
    "stop-color",
    "flood-color",
    "color",
    "background",
    "background-color",
];

fn has_colour_literal(text: &str) -> bool {
    // Most drawings only name colours of the theme, and then there is nothing to look for in their tags.
    if !["#", "rgb", "hsl"].iter().any(|start| text.contains(start)) {
        return false;
    }
    declared(text).any(|(before, value)| {
        is_colour_literal(value)
            && COLOUR_PROPERTIES
                .iter()
                .any(|property| ends_in_property(before, property))
    }) || tags_with_any(text)
        // Every literal has one of these, and most tags have neither.
        .filter(|tag| tag.contains(['#', '(']))
        .any(|tag| {
            COLOUR_PROPERTIES
                .iter()
                .any(|property| attribute(tag, property).is_some_and(is_colour_literal))
        })
}

/// Every opening tag, without the angle brackets.
fn tags_with_any(text: &str) -> impl Iterator<Item = &str> {
    let mut offset = 0;
    std::iter::from_fn(move || {
        let found = text[offset..].find('<')? + offset;
        let end = text[found..]
            .find('>')
            .map_or(text.len(), |close| found + close);
        offset = found + 1;
        Some(&text[found + 1..end])
    })
}

fn is_colour_literal(value: &str) -> bool {
    let value = value.trim().trim_matches(['"', '\'']).trim();
    let hex = value.strip_prefix('#').is_some_and(|digits| {
        (3..=8).contains(&digits.len()) && digits.chars().all(|c| c.is_ascii_hexdigit())
    });
    hex || value.starts_with("rgb(")
        || value.starts_with("rgba(")
        || value.starts_with("hsl(")
        || value.starts_with("hsla(")
}

/// How much light each of the 256 levels of a colour channel gives. Every label is held against every theme, and `powf` each
/// time was the slowest arithmetic in the renderer.
static CHANNEL_LIGHT: LazyLock<[f64; 256]> = LazyLock::new(|| {
    std::array::from_fn(|level| {
        let value = level as f64 / 255.0;
        if value <= 0.03928 {
            value / 12.92
        } else {
            ((value + 0.055) / 1.055).powf(2.4)
        }
    })
});

fn luminance(rgb: u32) -> f64 {
    let [_, red, green, blue] = rgb.to_be_bytes().map(|level| CHANNEL_LIGHT[level as usize]);
    0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/// WCAG contrast ratio between two colours, 1 to 21.
pub fn contrast_ratio(a: u32, b: u32) -> f64 {
    let (high, low) = if luminance(a) >= luminance(b) {
        (luminance(a), luminance(b))
    } else {
        (luminance(b), luminance(a))
    };
    (high + 0.05) / (low + 0.05)
}

/// What a label in one token reads like: the themes it falls under 4.5:1 in, the default family first.
struct WeakLabel<'a> {
    token: &'a str,
    themes: Vec<&'static str>,
    in_default_family: bool,
}

/// Each `<text>` whose fill is a theme token that reads under 4.5:1 on the page in some theme, once per token.
fn weak_labels(text: &str) -> Vec<WeakLabel<'_>> {
    let mut found: Vec<WeakLabel> = Vec::new();
    for tag in tags(text, "text") {
        let fill = attribute(tag, "fill").or_else(|| declarations(tag, "fill").next());
        let Some(name) = fill.and_then(token_name) else {
            continue;
        };
        if found.iter().any(|label| label.token == name) {
            continue;
        }
        let mut themes = Vec::new();
        let mut in_default_family = false;
        for theme in &themes::THEMES {
            let Some((_, value)) = theme.tokens.iter().find(|(token, _)| *token == name) else {
                continue;
            };
            if contrast_ratio(*value, theme.bg).min(contrast_ratio(*value, theme.panel))
                < TEXT_CONTRAST_MIN
            {
                themes.push(theme.name);
                in_default_family |= theme.name.starts_with("genuine");
            }
        }
        if !themes.is_empty() {
            found.push(WeakLabel {
                token: name,
                themes,
                in_default_family,
            });
        }
    }
    found
}

/// `var(--acc)` or `var(--acc, #fff)` → `acc`.
fn token_name(value: &str) -> Option<&str> {
    let inner = value.trim().strip_prefix("var(--")?;
    let end = inner.find([')', ','])?;
    Some(inner[..end].trim())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn svg(inner: &str) -> String {
        format!("<svg viewBox=\"0 0 10 10\" xmlns=\"http://www.w3.org/2000/svg\">{inner}</svg>")
    }

    #[test]
    fn a_width_that_cannot_give_way_on_a_phone_is_found() {
        let reflow = |markdown: &str| {
            audit(markdown)
                .iter()
                .any(|issue| issue.rule == Rule::Reflow)
        };

        assert!(reflow("<div style=\"width: 640px\">wide</div>"));
        assert!(reflow(
            "<div style=\"max-width: 100%; min-width:640px\">wide</div>"
        ));
        assert!(reflow(
            "<svg width=\"900\" height=\"200\"><title>t</title></svg>"
        ));
        assert!(!reflow(
            "<div style=\"width: 640px; max-width: 100%\">fits</div>"
        ));
        assert!(!reflow(
            "<svg width=\"900\" viewBox=\"0 0 900 200\"><title>t</title></svg>"
        ));
        assert!(!reflow("<div style=\"width: 50%\">fits</div>"));
        assert!(!reflow("```html\n<div style=\"width: 640px\">\n```"));
    }

    #[test]
    fn a_heading_that_skips_a_level_is_blamed_on_the_change_that_adds_it() {
        let draft = "## Setup\n\nWords.\n\n#### Old skip\n";
        let more = format!("{draft}\n## Next\n\n#### New skip\n");

        assert_eq!(skipped_levels(draft).len(), 1);
        let added = added_problems(draft, &more);
        assert_eq!(added.len(), 1);
        assert_eq!(added[0].line, 9);
        assert!(added[0].detail.contains("New skip"));
    }

    #[test]
    fn removing_a_heading_blames_the_one_it_leaves_stranded() {
        let before = "## A\n\n### B\n\n#### C\n";

        let added = added_problems(before, "## A\n\n#### C\n");

        assert_eq!(added[0].title, "H2 is followed by H4");
    }

    #[test]
    fn a_comment_in_a_shell_block_is_not_a_heading() {
        assert!(skipped_levels("## A\n\n```sh\n#### note\n```\n").is_empty());
    }

    fn rules(markdown: &str) -> Vec<Rule> {
        audit(markdown)
            .into_iter()
            .map(|issue| issue.rule)
            .collect()
    }

    #[test]
    fn passes_a_callout_and_a_captioned_figure_that_use_theme_tokens() {
        let markdown = format!(
            ":::callout tip \"Cache\"\nWarm it first.\n:::\n\n:::diagram \"A box\"\n{}\n:::",
            svg("<rect fill=\"var(--acc-bg)\" stroke=\"var(--acc)\"/>")
        );
        assert!(audit(&markdown).is_empty());
    }

    #[test]
    fn flags_an_image_with_no_alt_text_in_a_paragraph_or_a_block() {
        assert_eq!(rules("![](/u/a.png)"), vec![Rule::ImageAlt]);
        assert!(!audit("![](/u/a.png)")[0].nested);
        let inside = audit(":::cards\n<img src=\"/a.png\">\n:::");
        assert_eq!(inside.len(), 1);
        assert!(inside[0].nested);
        assert!(audit("![A queue](/u/a.png)").is_empty());
        assert!(audit("<img src=\"/a.png\" alt=\"A queue\">").is_empty());
    }

    #[test]
    fn asks_a_figure_for_a_caption_or_a_title_and_takes_a_steps_caption_as_one() {
        assert_eq!(
            rules(&format!(":::diagram\n{}\n:::", svg("<rect/>"))),
            vec![Rule::FigureText]
        );
        assert!(
            audit(&format!(
                ":::diagram\n{}\n:::",
                svg("<title>A box</title><rect/>")
            ))
            .is_empty()
        );
        assert!(
            audit(&format!(
                ":::diagram-sequence\n:::step \"First\"\n{}\n:::\n:::",
                svg("<rect/>")
            ))
            .is_empty()
        );
    }

    #[test]
    fn a_block_is_held_to_the_text_its_registry_entry_says_it_needs() {
        let figure = |markdown: &str| {
            audit(markdown)
                .into_iter()
                .filter(|issue| issue.rule == Rule::FigureText)
                .map(|issue| issue.severity)
                .collect::<Vec<_>>()
        };
        assert_eq!(figure(":::explore\nx = 1\n:::"), vec![Severity::Warn]);
        assert!(figure(":::explore \"Cost of a retry\"\nx = 1\n:::").is_empty());
        let half = format!(
            ":::diagram-sequence\n:::step \"First\"\n{0}\n:::\n:::step\n{0}\n:::\n:::",
            svg("<rect/>")
        );
        assert_eq!(figure(&half), vec![Severity::Warn]);
        let mermaid = ":::mermaid\ngraph TD\nA-->B\n:::";
        assert_eq!(figure(mermaid), vec![Severity::Note]);
        assert_eq!(
            figure(&format!("## The path\n\n{mermaid}")),
            vec![Severity::Note]
        );
        assert!(figure(&format!("A request goes from A to B.\n\n{mermaid}")).is_empty());
    }

    #[test]
    fn a_title_an_entry_leaves_to_the_renderer_or_the_linter_is_asked_for_by_one_of_them() {
        for spec in catalogue::DIRECTIVES {
            if spec.told_by != ToldBy::Checked {
                continue;
            }
            let untitled = spec
                .example
                .split('"')
                .enumerate()
                .filter(|(at, _)| *at != 1)
                .map(|(_, part)| part)
                .collect::<String>();
            assert!(
                !crate::lint::lint_directives(&untitled).is_empty(),
                "nothing asks for the title of `:::{}`",
                spec.name
            );
        }
    }

    #[test]
    fn flags_motion_with_no_reduced_motion_path_and_accepts_it_with_one() {
        let moving = svg("<style>@keyframes p{to{opacity:0}} .x{animation:p 1s 2}</style>");
        assert_eq!(
            rules(&format!(":::diagram \"Pulse\"\n{moving}\n:::")),
            vec![Rule::Motion]
        );
        let held_by_the_site = svg(
            "<circle><animate attributeName=\"r\" values=\"1;2\" dur=\"1s\" repeatCount=\"3\"/></circle>",
        );
        assert!(audit(&format!(":::diagram \"Pulse\"\n{held_by_the_site}\n:::")).is_empty());
        let guarded = svg(
            "<style>@keyframes p{to{opacity:0}} .x{animation:p 1s 2} @media (prefers-reduced-motion: reduce){.x{animation:none}}</style>",
        );
        assert!(audit(&format!(":::diagram \"Pulse\"\n{guarded}\n:::")).is_empty());
    }

    #[test]
    fn asks_a_loop_that_never_ends_for_a_pause_control() {
        let looping = svg(
            "<style>.x{animation:spin 2s linear infinite} @media (prefers-reduced-motion: reduce){.x{animation:none}}</style>",
        );
        assert_eq!(
            rules(&format!(":::diagram \"Spinner\"\n{looping}\n:::")),
            vec![Rule::Autoplay]
        );
        let with_pause = svg(
            "<style>.x{animation:spin 2s linear infinite} .paused .x{animation-play-state:paused} @media (prefers-reduced-motion: reduce){.x{animation:none}}</style>",
        );
        assert!(audit(&format!(":::diagram \"Spinner\"\n{with_pause}\n:::")).is_empty());
        let stepper = format!(
            ":::diagram-sequence\n:::step \"One\"\n{}\n:::\n:::",
            svg(
                "<style>.x{animation:spin 2s infinite} @media (prefers-reduced-motion: reduce){.x{animation:none}}</style>"
            )
        );
        assert!(
            audit(&stepper).is_empty(),
            "a stepper has its own Play and Pause"
        );
    }

    #[test]
    fn an_animation_longer_than_five_seconds_needs_a_pause_even_if_it_ends() {
        let long = svg(
            "<style>.x{animation:slide 6s ease} @media (prefers-reduced-motion: reduce){.x{animation:none}}</style>",
        );
        assert_eq!(
            rules(&format!(":::diagram \"Slide\"\n{long}\n:::")),
            vec![Rule::Autoplay]
        );
        let short = svg(
            "<style>.x{animation:slide 4s ease} @media (prefers-reduced-motion: reduce){.x{animation:none}}</style>",
        );
        assert!(audit(&format!(":::diagram \"Slide\"\n{short}\n:::")).is_empty());
    }

    #[test]
    fn flags_a_repeat_faster_than_three_a_second_as_flashing_and_not_as_a_loop_without_pause() {
        let fast = svg(
            "<style>.x{animation:blink 200ms infinite} .p{animation-play-state:paused} @media (prefers-reduced-motion: reduce){.x{animation:none}}</style>",
        );
        let found = audit(&format!(":::diagram \"Blink\"\n{fast}\n:::"));
        assert_eq!(
            found.iter().map(|issue| issue.rule).collect::<Vec<_>>(),
            vec![Rule::Flashing]
        );
        assert_eq!(found[0].severity, Severity::Error);
        let smil = svg(
            "<circle><animate attributeName=\"opacity\" dur=\"0.25s\" repeatCount=\"indefinite\"/></circle><style>@media (prefers-reduced-motion: reduce){}</style>",
        );
        assert!(rules(&format!(":::diagram \"Blink\"\n{smil}\n:::")).contains(&Rule::Flashing));
    }

    #[test]
    fn a_single_fast_fade_is_not_flashing() {
        let fade = svg(
            "<style>.x{animation:fade 200ms} @media (prefers-reduced-motion: reduce){.x{animation:none}}</style>",
        );
        assert!(audit(&format!(":::diagram \"Fade\"\n{fade}\n:::")).is_empty());
    }

    #[test]
    fn flags_a_colour_literal_but_not_a_theme_variable_and_ignores_code_fences() {
        assert_eq!(
            rules(&format!(
                ":::diagram \"Box\"\n{}\n:::",
                svg("<rect fill=\"#ff0000\"/>")
            )),
            vec![Rule::Colour]
        );
        assert_eq!(
            rules(&format!(
                ":::diagram \"Box\"\n{}\n:::",
                svg("<rect style=\"color: rgb(1,2,3)\"/>")
            )),
            vec![Rule::Colour]
        );
        assert!(audit("```html\n<rect fill=\"#ff0000\"/>\n```").is_empty());
    }

    #[test]
    fn flags_a_label_in_a_token_that_is_under_four_and_a_half_to_one_in_some_theme() {
        // The faint grey passes in the default family and fails in One light (#a0a1a7 on #fafafa), so it is a note, not a warning.
        let found = audit(&format!(
            ":::diagram \"Box\"\n{}\n:::",
            svg("<text fill=\"var(--dim)\">x</text><text fill=\"var(--dim)\">y</text>")
        ));
        assert_eq!(
            found.len(),
            1,
            "one report per token, however many labels use it"
        );
        assert_eq!(found[0].rule, Rule::Contrast);
        assert_eq!(found[0].severity, Severity::Note);
        assert!(found[0].detail.contains("var(--dim)") && !found[0].detail.contains("genuine"));
        assert!(
            audit(&format!(
                ":::diagram \"Box\"\n{}\n:::",
                svg("<text fill=\"var(--fg)\">x</text>")
            ))
            .iter()
            .all(|issue| issue.rule != Rule::Contrast)
        );
    }

    #[test]
    fn a_proposal_is_not_blamed_for_a_problem_the_text_already_had() {
        let before = format!(":::diagram\n{}\n:::", svg("<rect/>"));
        assert!(new_issues(&before, &before).is_empty());
        let after = format!("{before}\n\n![](/a.png)");
        assert_eq!(new_issues(&before, &after).len(), 1);
    }

    #[test]
    fn reports_the_line_of_the_block_not_of_the_text_before_it() {
        assert_eq!(audit("Intro.\n\n![](/a.png)")[0].line, 3);
    }

    #[test]
    fn the_theme_table_matches_the_stylesheet() {
        let Ok(scss) = std::fs::read_to_string(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../frontend/styles/_tokens.scss"
        )) else {
            return;
        };
        for theme in &themes::THEMES {
            let key = format!("  {}: (bg:", theme.name);
            let line = scss
                .lines()
                .find(|line| line.starts_with(&key))
                .unwrap_or_else(|| panic!("{} is in the stylesheet", theme.name));
            let hex = |field: &str| -> u32 {
                let at = line.find(&format!("{field}:#")).expect("field") + field.len() + 2;
                u32::from_str_radix(&line[at..at + 6], 16).expect("hex")
            };
            assert_eq!(theme.bg, hex("bg"), "{} bg", theme.name);
            assert_eq!(theme.panel, hex("surface"), "{} surface", theme.name);
            for (name, value) in theme.tokens {
                let field = match name {
                    "fg" => "text",
                    "mut" => "muted",
                    "dim" => "faint",
                    "fnc" => "blue",
                    "vio" => "purple",
                    "grn" => "green",
                    "bad" => continue,
                    other => other,
                };
                assert_eq!(value, hex(field), "{} --{name}", theme.name);
            }
        }
    }
}
