//! `:::link-card`: a link given a line of its own. A YouTube video plays in it once the reader asks for it.

use crate::claims;
use crate::directive::{Args, Block};
use crate::escape::escape_html;
use crate::html::inline_label;
use crate::types::Diagnostic;

/// The arrow leaving a box: the link opens another site.
const LEAVES: &str = r#"<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3H3v10h10V9M10 2.5h3.5V6M13 3 7.5 8.5"/></svg>"#;

/// The address and title the block opens with. An address that is not a web address is reported and never linked.
struct Linked<'a> {
    address: &'a str,
    title: &'a str,
}

impl<'a> Linked<'a> {
    fn read(block: &Block, args: &'a Args, diagnostics: &mut Vec<Diagnostic>) -> Option<Self> {
        let address = args.text(0).trim();
        let title = args.text(1).trim();
        if host(address).is_none() {
            diagnostics.push(Diagnostic {
                line: block.line,
                message:
                    "`:::link-card` needs a web address first, like \"https://example.com/page\""
                        .to_owned(),
            });
            return None;
        }
        Some(Self {
            address,
            title: if title.is_empty() { address } else { title },
        })
    }
}

/// The site an address is on, without `www.`; `None` for anything but http and https.
pub(crate) fn host(address: &str) -> Option<&str> {
    let rest = address
        .strip_prefix("https://")
        .or_else(|| address.strip_prefix("http://"))?;
    let authority = rest.split(['/', '?', '#', '\\']).next()?;
    let host = authority.rsplit('@').next()?;
    let host = host.strip_prefix("www.").unwrap_or(host);
    (!host.is_empty() && !address.contains(char::is_whitespace)).then_some(host)
}

/// A YouTube video and the second it starts at.
#[derive(Debug, PartialEq, Eq)]
struct Video<'a> {
    id: &'a str,
    start: Option<u32>,
}

impl<'a> Video<'a> {
    /// The video an address opens, in the forms YouTube's share button and address bar give.
    fn at(address: &'a str) -> Option<Self> {
        let site = host(address)?;
        let path = &address[address.find(site)? + site.len()..];
        let path = path.split('#').next()?;
        let (path, query) = path.split_once('?').unwrap_or((path, ""));
        let given = |key: &str| {
            query
                .split('&')
                .filter_map(|pair| pair.split_once('='))
                .find_map(|(name, value)| (name == key).then_some(value))
        };
        let id = match site {
            "youtu.be" => path.strip_prefix('/')?,
            "youtube.com" | "m.youtube.com" | "youtube-nocookie.com" if path == "/watch" => {
                given("v")?
            }
            "youtube.com" | "m.youtube.com" | "youtube-nocookie.com" => {
                ["/shorts/", "/embed/", "/live/"]
                    .iter()
                    .find_map(|form| path.strip_prefix(form))?
            }
            _ => return None,
        };
        let id = id.split('/').next()?;
        let valid = id.len() == 11
            && id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'));
        valid.then(|| Self {
            id,
            start: given("t")
                .or_else(|| given("start"))
                .and_then(seconds)
                .filter(|start| *start > 0),
        })
    }
}

/// `90`, `90s` or `1h2m3s` as seconds.
fn seconds(written: &str) -> Option<u32> {
    if let Ok(plain) = written.parse() {
        return Some(plain);
    }
    let mut total = 0_u32;
    let mut rest = written;
    while !rest.is_empty() {
        let digits = rest.find(|c: char| !c.is_ascii_digit())?;
        let count: u32 = rest[..digits].parse().ok()?;
        let unit = match rest.as_bytes()[digits] {
            b'h' => 3600,
            b'm' => 60,
            b's' => 1,
            _ => return None,
        };
        total = total.checked_add(count.checked_mul(unit)?)?;
        rest = &rest[digits + 1..];
    }
    Some(total)
}

/// `1:02:03`, or `2:03` under an hour.
fn clock(start: u32) -> String {
    let (hours, minutes, seconds) = (start / 3600, start / 60 % 60, start % 60);
    if hours > 0 {
        format!("{hours}:{minutes:02}:{seconds:02}")
    } else {
        format!("{minutes}:{seconds:02}")
    }
}

/// `:::link-card "address" "Title"`, its body a line on what is there.
pub(crate) fn render(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let Some(linked) = Linked::read(block, &args, diagnostics) else {
        return String::new();
    };
    let about = block.body.trim();
    match Video::at(linked.address) {
        Some(video) => player(&video, linked.title, about),
        None => card(&linked, about),
    }
}

fn card(linked: &Linked<'_>, about: &str) -> String {
    let about = if about.is_empty() {
        String::new()
    } else {
        // The whole card is one link, so what is in it is words only.
        format!(
            r#"<span class="lc-d">{}</span>"#,
            escape_html(claims::plain_text(about).trim())
        )
    };
    format!(
        r#"<a class="link-card" href="{href}" target="_blank" rel="noopener noreferrer"><b>{title}</b>{about}<small>{host}</small>{LEAVES}</a>"#,
        href = escape_html(linked.address),
        title = escape_html(claims::plain_text(linked.title).trim()),
        host = escape_html(host(linked.address).unwrap_or_default()),
    )
}

/// The page asks YouTube for nothing: the play button is a link to the video, which `lib/videoBlocks.ts` turns into
/// the player when it is pressed.
fn player(video: &Video<'_>, title: &str, by: &str) -> String {
    let id = video.id;
    let (from, start, at) = match video.start {
        Some(start) => (
            format!(" · from {}", clock(start)),
            format!(r#" data-start="{start}""#),
            format!("&amp;t={start}s"),
        ),
        None => Default::default(),
    };
    let by = claims::plain_text(by);
    let credit = match by.trim() {
        "" => format!("YouTube{from}"),
        by => format!("{by} · YouTube{from}"),
    };
    format!(
        r#"<figure class="video" data-video="{id}"{start}><a class="vid-play" href="https://www.youtube.com/watch?v={id}{at}" target="_blank" rel="noopener noreferrer" aria-label="Play {spoken}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></a><figcaption><b>{title}</b><small>{credit}</small></figcaption></figure>"#,
        spoken = escape_html(claims::plain_text(title).trim()),
        title = inline_label(title),
        credit = escape_html(&credit),
    )
}

/// The block without its looks: the title as a link, then what the author said about it.
pub(crate) fn to_markdown(block: &Block) -> String {
    let args = Args::parse(&block.arg, block.line, &mut Vec::new());
    let mut problems = Vec::new();
    let Some(linked) = Linked::read(block, &args, &mut problems) else {
        return block.body.trim().to_owned();
    };
    let link = format!("[{}]({})", linked.title, linked.address);
    match block.body.trim() {
        "" => link,
        about => format!("{link}: {about}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::html::MarkdownRenderer;
    use crate::types::{NoLinkTargets, Renderer};

    fn render(markdown: &str) -> (String, usize) {
        let out = MarkdownRenderer::new().render(markdown, &NoLinkTargets);
        (out.html, out.diagnostics.len())
    }

    #[test]
    fn a_youtube_address_gives_its_video_and_start_in_every_form_it_is_shared_in() {
        for (address, start) in [
            ("https://www.youtube.com/watch?v=dQw4w9WgXcQ", None),
            (
                "https://youtube.com/watch?list=PL1&v=dQw4w9WgXcQ&t=10",
                Some(10),
            ),
            ("https://youtu.be/dQw4w9WgXcQ?si=abc&t=1m30s", Some(90)),
            ("https://m.youtube.com/shorts/dQw4w9WgXcQ", None),
            ("https://www.youtube.com/live/dQw4w9WgXcQ/?t=soon", None),
            (
                "https://www.youtube.com/embed/dQw4w9WgXcQ?start=3723",
                Some(3723),
            ),
        ] {
            let video = Video {
                id: "dQw4w9WgXcQ",
                start,
            };
            assert_eq!(Video::at(address), Some(video), "{address}");
        }
        for address in [
            "https://www.youtube.com/@channel",
            "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
            "https://youtu.be/short",
            "https://vimeo.com/12345678901",
        ] {
            assert_eq!(Video::at(address), None, "{address}");
        }
    }

    #[test]
    fn a_video_loads_nothing_from_youtube_by_itself() {
        let (html, problems) = render(
            ":::link-card \"https://youtu.be/dQw4w9WgXcQ?t=3723\" \"Splits & merges\"\nA channel\n:::",
        );
        assert_eq!(problems, 0);
        assert!(html.contains(r#"data-video="dQw4w9WgXcQ" data-start="3723""#));
        assert!(html.contains("A channel · YouTube · from 1:02:03"));
        assert!(!html.contains("<iframe") && !html.contains("<img"));
    }

    #[test]
    fn a_card_never_links_to_something_that_runs() {
        let (html, problems) = render(":::link-card \"javascript:alert(1)\" \"Click\"\n:::");
        assert_eq!(problems, 1);
        assert!(!html.contains("javascript"));
    }

    #[test]
    fn a_card_reads_as_a_link_in_plain_markdown() {
        let markdown = crate::fallback::plain_markdown(
            ":::link-card \"https://www.postgresql.org/docs/\" \"PostgreSQL\"\nThe manual.\n:::",
        );
        assert_eq!(
            markdown.trim(),
            "[PostgreSQL](https://www.postgresql.org/docs/): The manual."
        );
    }
}
