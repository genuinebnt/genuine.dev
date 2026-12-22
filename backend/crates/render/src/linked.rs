//! A link given a line of its own: `:::link-card`, and `:::video`, which plays in the page once the reader asks for it.

use crate::claims;
use crate::directive::{Args, Block};
use crate::html::{escape_html, inline_label};
use crate::types::Diagnostic;

/// The arrow leaving a box: the link opens another site.
const LEAVES: &str = r#"<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3H3v10h10V9M10 2.5h3.5V6M13 3 7.5 8.5"/></svg>"#;

/// The address and title both blocks open with. An address that is not a web address is reported and never linked.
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
                message: format!(
                    "`:::{}` needs a web address first, like \"https://example.com/page\"",
                    block.name
                ),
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

/// The video a YouTube address opens, in the forms its share button and address bar give.
fn youtube_id(address: &str) -> Option<&str> {
    let site = host(address)?;
    let path = &address[address.find(site)? + site.len()..];
    let id = match site {
        "youtu.be" => path.strip_prefix('/')?,
        "youtube.com" | "m.youtube.com" | "youtube-nocookie.com" => {
            if let Some(query) = path.strip_prefix("/watch?") {
                query.split('&').find_map(|pair| pair.strip_prefix("v="))?
            } else {
                ["/shorts/", "/embed/", "/live/"]
                    .iter()
                    .find_map(|form| path.strip_prefix(form))?
            }
        }
        _ => return None,
    };
    let id = id.split(['?', '&', '#', '/']).next()?;
    let valid = id.len() == 11
        && id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'));
    valid.then_some(id)
}

/// `:::link-card "address" "Title"`, its body a line on what is there.
pub(crate) fn render_link_card(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let args = Args::parse(&block.arg, block.line, diagnostics);
    match Linked::read(block, &args, diagnostics) {
        Some(linked) => card(&linked, block.body.trim()),
        None => String::new(),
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

/// `:::video "address" "Title"`. The page asks YouTube for nothing: the play button is a link to the video, which
/// `lib/videoBlocks.ts` turns into the player when it is pressed.
pub(crate) fn render_video(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let Some(linked) = Linked::read(block, &args, diagnostics) else {
        return String::new();
    };
    let Some(id) = youtube_id(linked.address) else {
        diagnostics.push(Diagnostic {
            line: block.line,
            message: "`:::video` plays YouTube videos; this address is shown as a link card"
                .to_owned(),
        });
        return card(&linked, block.body.trim());
    };
    let credit = claims::plain_text(block.body.trim());
    let credit = match credit.trim() {
        "" => "YouTube".to_owned(),
        by => format!("{by} · YouTube"),
    };
    format!(
        r#"<figure class="video" data-video="{id}"><a class="vid-play" href="https://www.youtube.com/watch?v={id}" target="_blank" rel="noopener noreferrer" aria-label="Play {spoken}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></a><figcaption><b>{title}</b><small>{credit}</small></figcaption></figure>"#,
        spoken = escape_html(claims::plain_text(linked.title).trim()),
        title = inline_label(linked.title),
        credit = escape_html(&credit),
    )
}

/// Either block without its looks: the title as a link, then what the author said about it.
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
    fn a_youtube_address_gives_its_video_in_every_form_it_is_shared_in() {
        for address in [
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            "https://youtube.com/watch?list=PL1&v=dQw4w9WgXcQ&t=10",
            "https://youtu.be/dQw4w9WgXcQ?si=abc",
            "https://m.youtube.com/shorts/dQw4w9WgXcQ",
            "https://www.youtube.com/live/dQw4w9WgXcQ/",
        ] {
            assert_eq!(youtube_id(address), Some("dQw4w9WgXcQ"), "{address}");
        }
        for address in [
            "https://www.youtube.com/@channel",
            "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
            "https://youtu.be/short",
            "https://vimeo.com/12345678901",
        ] {
            assert_eq!(youtube_id(address), None, "{address}");
        }
    }

    #[test]
    fn a_video_loads_nothing_from_youtube_by_itself() {
        let (html, problems) =
            render(":::video \"https://youtu.be/dQw4w9WgXcQ\" \"Splits & merges\"\nA channel\n:::");
        assert_eq!(problems, 0);
        assert!(html.contains(r#"data-video="dQw4w9WgXcQ""#));
        assert!(html.contains("A channel · YouTube"));
        assert!(!html.contains("<iframe") && !html.contains("<img"));
    }

    #[test]
    fn a_video_from_elsewhere_is_a_card_and_says_so() {
        let (html, problems) = render(":::video \"https://vimeo.com/123\" \"A talk\"\n:::");
        assert_eq!(problems, 1);
        assert!(html.contains(r#"class="link-card""#));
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
