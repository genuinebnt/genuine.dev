//! The newsletter's emails (docs/redesign `Email`): a new-post announcement and the
//! double opt-in confirmation, each as HTML and plain text.
//!
//! The HTML is table-based with inline styles, because mail clients drop most of
//! CSS. A sent email is light with a `prefers-color-scheme: dark` override for
//! clients that honour it; the Settings preview renders either scheme outright so
//! it doesn't depend on the admin's own browser.

use serde::{Deserialize, Serialize};

use crate::domain::{DigestCadence, DigestNote};

/// Which colours an email renders in.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Scheme {
    /// What's sent: light, switching to dark where the mail client supports it.
    Auto,
    Light,
    Dark,
}

/// The site an email comes from.
pub struct Site {
    pub name: String,
    /// `https://example.com`, no trailing slash.
    pub base_url: String,
}

impl Site {
    fn domain(&self) -> &str {
        self.base_url
            .trim_start_matches("https://")
            .trim_start_matches("http://")
    }
}

/// Everything the new-post email says about the post, captured when it's published
/// so a retried delivery sends the same email.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct NewPostMail {
    pub title: String,
    #[serde(default)]
    pub summary: Option<String>,
    /// Site-relative, e.g. `/writing/lock-free-queue`.
    pub path: String,
    #[serde(default)]
    pub topic: Option<String>,
    #[serde(default)]
    pub reading_min: i32,
    #[serde(default)]
    pub series: Option<SeriesPart>,
    #[serde(default)]
    pub comments_on: bool,
    #[serde(default)]
    pub also_new: Vec<AlsoNew>,
    /// Set while the owner offers a digest, so the footer can offer to switch to it.
    #[serde(default)]
    pub digest_offered: Option<DigestCadence>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SeriesPart {
    pub part: i64,
    pub of: i64,
}

/// Another recent post, listed under "Also new".
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AlsoNew {
    pub title: String,
    pub path: String,
    #[serde(default)]
    pub topic: Option<String>,
}

/// A rendered email, ready for the mailer or the Settings preview.
#[derive(Debug, Serialize)]
pub struct RenderedEmail {
    pub subject: String,
    /// The line inbox lists show after the subject.
    pub preheader: String,
    pub html: String,
    pub text: String,
}

/// The new-post email for one subscriber; `token` makes their unsubscribe and
/// topic links.
pub fn new_post(site: &Site, post: &NewPostMail, token: &str, scheme: Scheme) -> RenderedEmail {
    let palette = Palette::for_scheme(scheme);
    let url = format!("{}{}", site.base_url, post.path);
    let unsubscribe = unsubscribe_url(site, token);
    let topic_only = post
        .topic
        .as_deref()
        .map(|topic| (topic_label(topic), topic_only_url(site, token, topic)));
    let rss = format!("{}/feed.xml", site.base_url);
    let kicker = kicker(post);
    let preheader = post.summary.clone().unwrap_or_default();

    let mut body = String::new();
    if !kicker.is_empty() {
        body.push_str(&format!(
            r#"<div class="acc" style="font:600 11px/1.6 ui-monospace,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:{acc}">{kicker}</div>"#,
            acc = palette.acc,
            kicker = escape(&kicker),
        ));
    }
    body.push_str(&heading(palette, &post.title));
    if let Some(summary) = &post.summary {
        body.push_str(&paragraph(&escape(summary)));
    }
    body.push_str(&button(palette, &url, "Read the post →"));
    if post.comments_on {
        body.push_str(&dim_paragraph(palette, "Also on the site: the comments."));
    }
    if !post.also_new.is_empty() {
        body.push_str(&rule(palette));
        body.push_str(&format!(
            r#"<div class="dim" style="margin-bottom:4px;color:{dim};font-size:13px">Also new</div>"#,
            dim = palette.dim
        ));
        for other in &post.also_new {
            body.push_str(&format!(
                r#"<a class="fg rule" href="{href}" style="display:block;padding:8px 0;color:{fg};text-decoration:none;border-bottom:1px solid {line}">{label}</a>"#,
                href = escape(&format!("{}{}", site.base_url, other.path)),
                fg = palette.fg,
                line = palette.line,
                label = escape(&also_new_label(other)),
            ));
        }
    }
    body.push_str(&rule(palette));
    let mut links = vec![footer_link(
        palette,
        &unsubscribe,
        "Unsubscribe in one click",
    )];
    if let Some((label, href)) = &topic_only {
        links.push(footer_link(palette, href, &format!("{label} posts only")));
    }
    if let Some(cadence) = post.digest_offered {
        links.push(footer_link(
            palette,
            &digest_url(site, token, true),
            &format!("{} digest instead", cadence_label(cadence)),
        ));
    }
    links.push(footer_link(palette, &rss, "RSS instead"));
    body.push_str(&footer(
        palette,
        &format!(
            "You get this because you subscribed at {}. {}",
            escape(site.domain()),
            links.join(" · ")
        ),
    ));

    let mut text = format!("{}\n", post.title);
    if !kicker.is_empty() {
        text = format!("{kicker}\n{text}");
    }
    if let Some(summary) = &post.summary {
        text.push_str(&format!("\n{summary}\n"));
    }
    text.push_str(&format!("\nRead the post: {url}\n"));
    if !post.also_new.is_empty() {
        text.push_str("\nAlso new\n");
        for other in &post.also_new {
            text.push_str(&format!(
                "- {}: {}{}\n",
                also_new_label(other),
                site.base_url,
                other.path
            ));
        }
    }
    text.push_str(&format!(
        "\n--\nYou get this because you subscribed at {}.\nUnsubscribe: {unsubscribe}\n",
        site.domain()
    ));
    if let Some((label, href)) = &topic_only {
        text.push_str(&format!("{label} posts only: {href}\n"));
    }
    if let Some(cadence) = post.digest_offered {
        text.push_str(&format!(
            "{} digest instead: {}\n",
            cadence_label(cadence),
            digest_url(site, token, true)
        ));
    }
    text.push_str(&format!("RSS instead: {rss}\n"));

    let subject = format!("New post: {}", post.title);
    RenderedEmail {
        html: document(palette, scheme, &subject, &preheader, &body),
        subject,
        preheader,
        text,
    }
}

/// One post in a digest.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DigestItem {
    pub title: String,
    pub path: String,
    #[serde(default)]
    pub summary: Option<String>,
    #[serde(default)]
    pub topic: Option<String>,
    #[serde(default)]
    pub reading_min: i32,
}

/// Everything one subscriber's digest says, captured when it is queued so a retried delivery
/// sends the same email.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DigestMail {
    pub cadence: DigestCadence,
    /// "27 Oct – 2 Nov": the period the posts were published in.
    pub period_label: String,
    pub items: Vec<DigestItem>,
    /// The month's most-read posts; empty until real visits rank any.
    #[serde(default)]
    pub most_read: Vec<AlsoNew>,
    /// The subscriber's topic, when they narrowed to one; offered back as "<Topic> posts only".
    #[serde(default)]
    pub topic: Option<String>,
    /// The owner's note for this issue: a subject in place of the usual one, and lines above the posts.
    #[serde(default)]
    pub note: Option<DigestNote>,
}

fn cadence_label(cadence: DigestCadence) -> &'static str {
    match cadence {
        DigestCadence::Weekly => "Weekly",
        DigestCadence::Monthly => "Monthly",
    }
}

fn plural(count: usize, noun: &str) -> String {
    format!("{count} {noun}{}", if count == 1 { "" } else { "s" })
}

/// The digest for one subscriber; `token` makes their unsubscribe and switch links.
pub fn digest(site: &Site, mail: &DigestMail, token: &str, scheme: Scheme) -> RenderedEmail {
    let palette = Palette::for_scheme(scheme);
    let period = mail.cadence.period();
    let count = plural(mail.items.len(), "new post");
    let note = mail.note.as_ref().filter(|note| !note.is_empty());
    let subject = note
        .map(|note| note.subject.as_str())
        .filter(|subject| !subject.is_empty())
        .map_or_else(
            || format!("This {period} on {}: {count}", site.name),
            str::to_owned,
        );
    let intro = note.map_or("", |note| note.intro.as_str());
    let preheader = mail
        .items
        .iter()
        .map(|item| item.title.as_str())
        .collect::<Vec<_>>()
        .join(", ");
    let browse = format!("{}/writing", site.base_url);
    let unsubscribe = unsubscribe_url(site, token);
    let each_post = digest_url(site, token, false);
    let rss = format!("{}/feed.xml", site.base_url);

    let mut body = format!(
        r#"<div class="acc" style="font:600 11px/1.6 ui-monospace,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:{acc}">{label} digest · {period_label}</div>"#,
        acc = palette.acc,
        label = cadence_label(mail.cadence),
        period_label = escape(&mail.period_label),
    );
    body.push_str(&heading(palette, &format!("{count} this {period}.")));
    for line in intro.lines().filter(|line| !line.trim().is_empty()) {
        body.push_str(&paragraph(&escape(line)));
    }
    for item in &mail.items {
        let kicker = item_kicker(item);
        body.push_str(&format!(
            r#"<a class="fg rule" href="{href}" style="display:block;padding:12px 0;color:{fg};text-decoration:none;border-bottom:1px solid {line}"><span class="acc" style="font:600 11px/1.6 ui-monospace,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:{acc}">{kicker}</span><br><b>{title}</b>{summary}</a>"#,
            href = escape(&format!("{}{}", site.base_url, item.path)),
            fg = palette.fg,
            line = palette.line,
            acc = palette.acc,
            kicker = escape(&kicker),
            title = escape(&item.title),
            summary = item.summary.as_deref().map_or_else(String::new, |summary| format!(
                r#"<br><span class="dim" style="color:{dim};font-size:14px">{}</span>"#,
                escape(summary),
                dim = palette.dim
            )),
        ));
    }
    body.push_str(&button(palette, &browse, "Browse all writing →"));
    if !mail.most_read.is_empty() {
        body.push_str(&rule(palette));
        body.push_str(&format!(
            r#"<div class="dim" style="margin-bottom:4px;color:{dim};font-size:13px">Most read this month</div>"#,
            dim = palette.dim
        ));
        for other in &mail.most_read {
            body.push_str(&format!(
                r#"<a class="fg rule" href="{href}" style="display:block;padding:8px 0;color:{fg};text-decoration:none;border-bottom:1px solid {line}">{label}</a>"#,
                href = escape(&format!("{}{}", site.base_url, other.path)),
                fg = palette.fg,
                line = palette.line,
                label = escape(&other.title),
            ));
        }
    }
    body.push_str(&rule(palette));
    let mut links = vec![
        footer_link(palette, &unsubscribe, "Unsubscribe in one click"),
        footer_link(palette, &each_post, "Every post as it's published"),
    ];
    if let Some(topic) = &mail.topic {
        links.push(footer_link(
            palette,
            &topic_only_url(site, token, topic),
            &format!("{} posts only", topic_label(topic)),
        ));
    }
    links.push(footer_link(palette, &rss, "RSS instead"));
    body.push_str(&footer(
        palette,
        &format!(
            "You get this because you picked the {} digest at {}. {}",
            cadence_label(mail.cadence).to_lowercase(),
            escape(site.domain()),
            links.join(" · ")
        ),
    ));

    let mut text = format!(
        "{} digest · {}\n{count} this {period}.\n",
        cadence_label(mail.cadence),
        mail.period_label
    );
    if !intro.is_empty() {
        text.push_str(&format!("\n{intro}\n"));
    }
    for item in &mail.items {
        text.push_str(&format!("\n{}\n", item_kicker(item)));
        text.push_str(&format!("{}\n", item.title));
        if let Some(summary) = &item.summary {
            text.push_str(&format!("{summary}\n"));
        }
        text.push_str(&format!("{}{}\n", site.base_url, item.path));
    }
    text.push_str(&format!("\nBrowse all writing: {browse}\n"));
    if !mail.most_read.is_empty() {
        text.push_str("\nMost read this month\n");
        for other in &mail.most_read {
            text.push_str(&format!(
                "- {}: {}{}\n",
                other.title, site.base_url, other.path
            ));
        }
    }
    text.push_str(&format!(
        "\n--\nYou get this because you picked the {} digest at {}.\nUnsubscribe: {unsubscribe}\nEvery post as it's published: {each_post}\nRSS instead: {rss}\n",
        cadence_label(mail.cadence).to_lowercase(),
        site.domain()
    ));

    RenderedEmail {
        html: document(palette, scheme, &subject, &preheader, &body),
        subject,
        preheader,
        text,
    }
}

/// `Rust · 18 min`, leaving out whatever the item doesn't have.
fn item_kicker(item: &DigestItem) -> String {
    let mut parts = Vec::new();
    if let Some(topic) = &item.topic {
        parts.push(topic_label(topic));
    }
    if item.reading_min > 0 {
        parts.push(format!("{} min", item.reading_min));
    }
    parts.join(" · ")
}

/// The page that switches a subscriber to the digest (`on`) or back to every post.
fn digest_url(site: &Site, token: &str, on: bool) -> String {
    format!(
        "{}/newsletter/digest/{token}/{}",
        site.base_url,
        if on { "on" } else { "off" }
    )
}

/// The double opt-in email sent to `email`.
pub fn confirm(site: &Site, email: &str, token: &str, scheme: Scheme) -> RenderedEmail {
    let palette = Palette::for_scheme(scheme);
    let url = format!("{}/newsletter/confirm/{token}", site.base_url);
    let subject = "Confirm your subscription".to_owned();
    let preheader = "One click, then you're in. The link expires in 24 hours.".to_owned();

    let mut body = heading(palette, "One click and you're subscribed.");
    body.push_str(&paragraph(&format!(
        "Someone, hopefully you, asked to get new posts from {} at <b>{}</b>.",
        escape(&site.name),
        escape(email)
    )));
    body.push_str(&button(palette, &url, "Confirm subscription"));
    body.push_str(&dim_paragraph(
        palette,
        "The link expires in 24 hours. If this wasn't you, ignore this email and nothing happens.",
    ));
    body.push_str(&rule(palette));
    body.push_str(&footer(
        palette,
        "About two emails a month. No tracking pixels.",
    ));

    let text = format!(
        "One click and you're subscribed.\n\nSomeone, hopefully you, asked to get new posts from {} at {email}.\n\nConfirm subscription: {url}\n\nThe link expires in 24 hours. If this wasn't you, ignore this email and nothing happens.\n",
        site.name
    );
    RenderedEmail {
        html: document(palette, scheme, &subject, &preheader, &body),
        subject,
        preheader,
        text,
    }
}

/// The double opt-in mail for a reply alert (board 31, M250): sent once, when a commenter ticks "Email me when
/// someone replies". Nothing else is sent to the address until its link is followed.
pub fn comment_alert_confirm(
    site: &Site,
    email: &str,
    post_title: &str,
    token: &str,
    scheme: Scheme,
) -> RenderedEmail {
    let palette = Palette::for_scheme(scheme);
    let url = format!("{}/comments/confirm/{token}", site.base_url);
    let subject = "Confirm: email me when someone replies".to_owned();
    let preheader = "One click, then you hear about replies to your comment.".to_owned();

    let mut body = heading(palette, "Hear about replies?");
    body.push_str(&paragraph(&format!(
        "You left a comment on <b>{}</b> at {} and asked for an email when someone replies. This mail goes to <b>{}</b>.",
        escape(post_title),
        escape(&site.name),
        escape(email)
    )));
    body.push_str(&button(palette, &url, "Yes, email me about replies"));
    body.push_str(&dim_paragraph(
        palette,
        "If this wasn't you, ignore this email and nothing is sent.",
    ));
    body.push_str(&rule(palette));
    body.push_str(&footer(
        palette,
        "No tracking pixels. Every reply mail has a stop link.",
    ));

    let text = format!(
        "Hear about replies?\n\nYou left a comment on \"{post_title}\" at {} and asked for an email when someone replies. This mail goes to {email}.\n\nYes, email me about replies: {url}\n\nIf this wasn't you, ignore this email and nothing is sent.\n",
        site.name
    );
    RenderedEmail {
        html: document(palette, scheme, &subject, &preheader, &body),
        subject,
        preheader,
        text,
    }
}

/// What a reply alert says: who answered, a short excerpt, and where to read it.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CommentReplyMail {
    pub post_title: String,
    /// Site-relative path of the post, e.g. `/writing/lock-free-queue`.
    pub post_path: String,
    pub from: String,
    pub excerpt: String,
}

/// The mail a commenter gets when a reply to their thread is visible.
pub fn comment_reply(
    site: &Site,
    mail: &CommentReplyMail,
    token: &str,
    scheme: Scheme,
) -> RenderedEmail {
    let palette = Palette::for_scheme(scheme);
    let url = format!("{}{}#comments", site.base_url, mail.post_path);
    let stop = format!("{}/comments/stop/{token}", site.base_url);
    let subject = format!("{} replied on {}", mail.from, mail.post_title);
    let preheader = mail.excerpt.clone();

    let mut body = heading(palette, &format!("{} replied to you.", mail.from));
    body.push_str(&paragraph(&format!(
        "On <b>{}</b>:",
        escape(&mail.post_title)
    )));
    body.push_str(&paragraph(&format!("“{}”", escape(&mail.excerpt))));
    body.push_str(&button(palette, &url, "Read the reply"));
    body.push_str(&rule(palette));
    body.push_str(&footer(
        palette,
        &format!(
            "{}  ·  No more mail about this thread.",
            footer_link(palette, &stop, "Stop these emails")
        ),
    ));

    let text = format!(
        "{} replied to you.\n\nOn \"{}\":\n\n\"{}\"\n\nRead the reply: {url}\n\n--\nStop these emails: {stop}\n",
        mail.from, mail.post_title, mail.excerpt
    );
    RenderedEmail {
        html: document(palette, scheme, &subject, &preheader, &body),
        subject,
        preheader,
        text,
    }
}

/// The page that stops reply alerts, for the link in the mail.
pub fn comment_alert_stop_api_url(site: &Site, token: &str) -> String {
    format!("{}/api/comments/alerts/{token}/stop", site.base_url)
}

/// The welcome email, sent once after a subscriber confirms: a few posts to start with, how often mail
/// comes, and the one-click way out. `posts` is whatever the site's best three were at confirmation.
pub fn welcome(site: &Site, posts: &[AlsoNew], token: &str, scheme: Scheme) -> RenderedEmail {
    let palette = Palette::for_scheme(scheme);
    let unsubscribe = unsubscribe_url(site, token);
    let subject = "You're in. Three posts to start with.".to_owned();
    let preheader = format!("Welcome to {}. Mail comes about twice a month.", site.name);
    let url_of = |post: &AlsoNew| format!("{}{}", site.base_url, post.path);

    let mut body = heading(palette, "You're in. Three posts to start with.");
    for (index, post) in posts.iter().enumerate() {
        body.push_str(&format!(
            r#"<a class="fg rule" href="{href}" style="display:block;padding:10px 0;color:{fg};text-decoration:none;border-bottom:1px solid {line}"><span class="dim" style="color:{dim};font:12px ui-monospace,Menlo,monospace;margin-right:12px">{number:02}</span>{title}</a>"#,
            href = escape(&url_of(post)),
            fg = palette.fg,
            dim = palette.dim,
            line = palette.line,
            number = index + 1,
            title = escape(&post.title),
        ));
    }
    body.push_str(&dim_paragraph(
        palette,
        "Mail comes about twice a month. One click unsubscribes.",
    ));
    body.push_str(&rule(palette));
    body.push_str(&footer(
        palette,
        &format!(
            "You get this once, because you confirmed at {}. {}",
            escape(site.domain()),
            footer_link(palette, &unsubscribe, "Unsubscribe in one click"),
        ),
    ));

    let mut text = String::from("You're in. Three posts to start with.\n\n");
    for (index, post) in posts.iter().enumerate() {
        text.push_str(&format!(
            "{:02}  {}: {}\n",
            index + 1,
            post.title,
            url_of(post)
        ));
    }
    text.push_str(&format!(
        "\nMail comes about twice a month. One click unsubscribes.\n\n--\nUnsubscribe: {unsubscribe}\n"
    ));
    RenderedEmail {
        html: document(palette, scheme, &subject, &preheader, &body),
        subject,
        preheader,
        text,
    }
}

/// The page a reader lands on from the email's unsubscribe link.
pub fn unsubscribe_url(site: &Site, token: &str) -> String {
    format!("{}/newsletter/unsubscribe/{token}", site.base_url)
}

/// What a mail client POSTs to from its own unsubscribe button (RFC 8058): the API
/// itself, since there's no page in between to click.
pub fn one_click_unsubscribe_url(site: &Site, token: &str) -> String {
    format!("{}/api/newsletter/unsubscribe/{token}", site.base_url)
}

fn topic_only_url(site: &Site, token: &str, topic: &str) -> String {
    format!("{}/newsletter/topics/{token}/{topic}", site.base_url)
}

/// `web-security` → `Web security`: how a topic key reads in a sentence.
pub fn topic_label(topic: &str) -> String {
    let words = topic.replace('-', " ");
    let mut chars = words.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().chain(chars).collect(),
        None => String::new(),
    }
}

/// `Rust · 18 min · part 1 of 3`, leaving out whatever the post doesn't have.
fn kicker(post: &NewPostMail) -> String {
    let mut parts = Vec::new();
    if let Some(topic) = &post.topic {
        parts.push(topic_label(topic));
    }
    if post.reading_min > 0 {
        parts.push(format!("{} min", post.reading_min));
    }
    if let Some(series) = &post.series {
        parts.push(format!("part {} of {}", series.part, series.of));
    }
    parts.join(" · ")
}

fn also_new_label(other: &AlsoNew) -> String {
    match &other.topic {
        Some(topic) => format!("{} · {}", topic_label(topic), other.title),
        None => other.title.clone(),
    }
}

/// The board's two mail-client palettes (`.client.lt` and `.client.dk`).
struct Palette {
    bg: &'static str,
    fg: &'static str,
    dim: &'static str,
    card: &'static str,
    line: &'static str,
    acc: &'static str,
    button: &'static str,
    button_text: &'static str,
}

const LIGHT: Palette = Palette {
    bg: "#eef0f3",
    fg: "#1d2128",
    dim: "#5d6470",
    card: "#ffffff",
    line: "#dfe3e8",
    acc: "#a8521c",
    button: "#1d7a55",
    // White rather than the board's near-black: dark text on this green is under 4:1.
    button_text: "#ffffff",
};

const DARK: Palette = Palette {
    bg: "#16181d",
    fg: "#e7e9ee",
    dim: "#9aa1ad",
    card: "#1d2026",
    line: "#2a2e36",
    acc: "#d99a5b",
    button: "#5fc79a",
    button_text: "#0b1210",
};

impl Palette {
    fn for_scheme(scheme: Scheme) -> &'static Palette {
        match scheme {
            Scheme::Dark => &DARK,
            Scheme::Auto | Scheme::Light => &LIGHT,
        }
    }
}

/// Repaints the light email for mail clients in dark mode. Classes, because a media
/// query can't reach inline styles without `!important` on a selector.
fn dark_mode_style() -> String {
    format!(
        "<style>:root{{color-scheme:light dark}}@media (prefers-color-scheme: dark){{\
         .bg{{background:{bg}!important}}\
         .card{{background:{card}!important;border-color:{line}!important}}\
         .fg{{color:{fg}!important}}\
         .dim,.dim a{{color:{dim}!important}}\
         .acc{{color:{acc}!important}}\
         .cta{{background:{button}!important;color:{button_text}!important}}\
         .rule{{border-color:{line}!important}}}}</style>",
        bg = DARK.bg,
        card = DARK.card,
        line = DARK.line,
        fg = DARK.fg,
        dim = DARK.dim,
        acc = DARK.acc,
        button = DARK.button,
        button_text = DARK.button_text,
    )
}

fn document(palette: &Palette, scheme: Scheme, title: &str, preheader: &str, body: &str) -> String {
    let style = if scheme == Scheme::Auto {
        dark_mode_style()
    } else {
        String::new()
    };
    format!(
        r#"<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>{title}</title>{style}</head><body class="bg" style="margin:0;padding:0;background:{bg}"><div style="display:none;max-height:0;overflow:hidden">{preheader}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bg" style="background:{bg}"><tr><td align="center" style="padding:22px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="card" style="max-width:560px;background:{card};border:1px solid {line};border-radius:12px"><tr><td class="fg" style="padding:30px 32px;font:15px/1.6 system-ui,-apple-system,'Segoe UI',sans-serif;color:{fg}">{mark}{body}</td></tr></table></td></tr></table></body></html>"#,
        title = escape(title),
        preheader = escape(preheader),
        bg = palette.bg,
        card = palette.card,
        line = palette.line,
        fg = palette.fg,
        mark = mark(palette),
    )
}

/// The site mark: three coloured squares and an empty one, as in the header logo.
fn mark(palette: &Palette) -> String {
    let square = |fill: &str| {
        format!(
            r#"<td style="width:7px;height:7px;background:{fill};border-radius:1.5px;font-size:0;line-height:0">&nbsp;</td>"#
        )
    };
    let empty = format!(
        r#"<td class="rule" style="width:5px;height:5px;border:1px solid {line};border-radius:1.5px;font-size:0;line-height:0">&nbsp;</td>"#,
        line = palette.line
    );
    format!(
        r#"<table role="presentation" cellpadding="0" cellspacing="2" style="margin:-2px 0 20px -2px"><tr>{}{}</tr><tr>{}{empty}</tr></table>"#,
        square("#d99a5b"),
        square("#a58be0"),
        square("#5fc79a"),
    )
}

fn heading(palette: &Palette, text: &str) -> String {
    format!(
        r#"<h1 class="fg" style="margin:0;font-size:26px;line-height:1.15;letter-spacing:-.02em;color:{fg}">{text}</h1>"#,
        fg = palette.fg,
        text = escape(text)
    )
}

/// `html` is already escaped: callers mark up parts of it.
fn paragraph(html: &str) -> String {
    format!(r#"<p style="margin:12px 0">{html}</p>"#)
}

fn dim_paragraph(palette: &Palette, text: &str) -> String {
    format!(
        r#"<p class="dim" style="margin:12px 0;color:{dim};font-size:13px">{text}</p>"#,
        dim = palette.dim,
        text = escape(text)
    )
}

fn button(palette: &Palette, href: &str, label: &str) -> String {
    format!(
        r#"<a class="cta" href="{href}" style="display:inline-block;margin:10px 0 6px;padding:12px 20px;border-radius:8px;background:{bg};color:{fg};font-weight:700;text-decoration:none">{label}</a>"#,
        href = escape(href),
        bg = palette.button,
        fg = palette.button_text,
        label = escape(label)
    )
}

fn rule(palette: &Palette) -> String {
    format!(
        r#"<hr class="rule" style="border:0;border-top:1px solid {line};margin:22px 0">"#,
        line = palette.line
    )
}

/// `html` is already escaped: it carries the footer's links.
fn footer(palette: &Palette, html: &str) -> String {
    format!(
        r#"<p class="dim" style="margin:12px 0 0;font:12px/1.6 ui-monospace,Menlo,monospace;color:{dim}">{html}</p>"#,
        dim = palette.dim
    )
}

fn footer_link(palette: &Palette, href: &str, label: &str) -> String {
    format!(
        r#"<a href="{href}" style="color:{dim};text-decoration:none">{label}</a>"#,
        href = escape(href),
        dim = palette.dim,
        label = escape(label)
    )
}

fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn site() -> Site {
        Site {
            name: "genuine.dev".to_owned(),
            base_url: "https://genuine.dev".to_owned(),
        }
    }

    fn post() -> NewPostMail {
        NewPostMail {
            title: "Writing a lock-free queue".to_owned(),
            summary: Some("The ABA problem, <tagged> pointers and CAS.".to_owned()),
            path: "/writing/lock-free-queue".to_owned(),
            topic: Some("rust".to_owned()),
            reading_min: 18,
            series: Some(SeriesPart { part: 1, of: 3 }),
            comments_on: true,
            also_new: vec![],
            digest_offered: None,
        }
    }

    fn digest_mail() -> DigestMail {
        DigestMail {
            cadence: DigestCadence::Weekly,
            period_label: "27 Oct – 2 Nov".to_owned(),
            items: vec![DigestItem {
                title: "Pin <and> Unpin".to_owned(),
                path: "/writing/pin".to_owned(),
                summary: None,
                topic: Some("rust".to_owned()),
                reading_min: 13,
            }],
            most_read: vec![],
            topic: Some("rust".to_owned()),
            note: None,
        }
    }

    #[test]
    fn welcome_numbers_the_posts_and_carries_the_way_out() {
        let posts = [
            AlsoNew {
                title: "Epochs <explained>".to_owned(),
                path: "/writing/epochs".to_owned(),
                topic: None,
            },
            AlsoNew {
                title: "Hazard pointers".to_owned(),
                path: "/writing/hazard".to_owned(),
                topic: None,
            },
        ];
        let mail = welcome(&site(), &posts, "tok", Scheme::Auto);
        assert!(mail.html.contains("Epochs &lt;explained&gt;"));
        assert!(mail.html.contains("https://genuine.dev/writing/hazard"));
        assert!(mail.html.contains("/newsletter/unsubscribe/tok"));
        assert!(
            mail.text
                .contains("02  Hazard pointers: https://genuine.dev/writing/hazard")
        );
    }

    #[test]
    fn digest_names_the_period_escapes_titles_and_links_back_to_each_post_mode() {
        let mail = digest(&site(), &digest_mail(), "tok", Scheme::Auto);
        assert_eq!(mail.subject, "This week on genuine.dev: 1 new post");
        assert!(mail.html.contains("Pin &lt;and&gt; Unpin"));
        assert!(mail.html.contains("/newsletter/digest/tok/off"));
        assert!(mail.html.contains("Rust posts only"));
        assert!(mail.html.contains("picked the weekly digest"));
        assert!(!mail.html.contains("Most read this month"));
    }

    #[test]
    fn a_digest_note_replaces_the_subject_and_leads_the_body_as_escaped_paragraphs() {
        let mail = DigestMail {
            note: Some(DigestNote {
                subject: "The queue series is done".to_owned(),
                intro: "Part 3 is out.\n\nRead <it> first.".to_owned(),
            }),
            ..digest_mail()
        };
        let rendered = digest(&site(), &mail, "tok", Scheme::Auto);
        assert_eq!(rendered.subject, "The queue series is done");
        assert!(
            rendered
                .html
                .contains(r#"<p style="margin:12px 0">Part 3 is out.</p>"#)
        );
        assert!(rendered.html.contains("Read &lt;it&gt; first."));
        assert!(rendered.text.contains("Part 3 is out.\n\nRead <it> first."));
        let note_at = rendered.html.find("Part 3 is out").unwrap();
        let first_post_at = rendered.html.find("/writing/pin").unwrap();
        assert!(note_at < first_post_at);
    }

    #[test]
    fn a_note_with_only_an_intro_keeps_the_usual_subject() {
        let mail = DigestMail {
            note: Some(DigestNote {
                subject: String::new(),
                intro: "Hello.".to_owned(),
            }),
            ..digest_mail()
        };
        assert_eq!(
            digest(&site(), &mail, "tok", Scheme::Auto).subject,
            "This week on genuine.dev: 1 new post"
        );
    }

    #[test]
    fn new_post_offers_the_digest_only_while_one_is_offered() {
        let without = new_post(&site(), &post(), "tok", Scheme::Auto);
        assert!(!without.html.contains("/newsletter/digest/"));
        let offered = NewPostMail {
            digest_offered: Some(DigestCadence::Monthly),
            ..post()
        };
        let with = new_post(&site(), &offered, "tok", Scheme::Auto);
        assert!(with.html.contains("Monthly digest instead"));
        assert!(with.html.contains("/newsletter/digest/tok/on"));
    }

    #[test]
    fn new_post_carries_the_kicker_and_the_subscribers_own_links() {
        let mail = new_post(&site(), &post(), "tok", Scheme::Auto);
        assert_eq!(mail.subject, "New post: Writing a lock-free queue");
        assert!(mail.html.contains("Rust · 18 min · part 1 of 3"));
        assert!(
            mail.html
                .contains("https://genuine.dev/newsletter/unsubscribe/tok")
        );
        assert!(
            mail.html
                .contains("https://genuine.dev/newsletter/topics/tok/rust")
        );
        assert!(
            mail.text
                .contains("Read the post: https://genuine.dev/writing/lock-free-queue")
        );
    }

    #[test]
    fn post_text_is_escaped_in_the_html() {
        let mail = new_post(&site(), &post(), "tok", Scheme::Light);
        assert!(mail.html.contains("&lt;tagged&gt;"));
        assert!(!mail.html.contains("<tagged>"));
    }

    #[test]
    fn a_post_without_a_topic_offers_no_topic_only_link() {
        let mail = new_post(
            &site(),
            &NewPostMail {
                topic: None,
                ..post()
            },
            "tok",
            Scheme::Auto,
        );
        assert!(!mail.html.contains("posts only"));
        assert!(!mail.text.contains("posts only"));
    }

    #[test]
    fn only_the_sent_scheme_switches_with_the_mail_client() {
        assert!(
            new_post(&site(), &post(), "t", Scheme::Auto)
                .html
                .contains("prefers-color-scheme")
        );
        let dark = new_post(&site(), &post(), "t", Scheme::Dark).html;
        assert!(!dark.contains("prefers-color-scheme"));
        assert!(dark.contains(DARK.card));
    }

    #[test]
    fn an_old_outbox_payload_without_the_new_fields_still_parses() {
        let parsed: NewPostMail = serde_json::from_value(serde_json::json!({
            "title": "Old", "path": "/writing/old"
        }))
        .unwrap();
        assert!(parsed.topic.is_none() && parsed.also_new.is_empty());
    }

    #[test]
    fn topic_label_reads_as_words() {
        assert_eq!(topic_label("web-security"), "Web security");
        assert_eq!(topic_label("rust"), "Rust");
    }
}
