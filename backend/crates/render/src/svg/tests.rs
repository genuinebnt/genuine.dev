use super::*;

const FIGMA: &str = r##"<?xml version="1.0" encoding="UTF-8"?>
<!-- Generator: Figma -->
<svg width="320" height="120" viewBox="0 0 320 120" fill="none" xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" inkscape:version="1.2">
<metadata><rdf:RDF/></metadata>
<style>.a{fill:red}</style>
<script>alert(1)</script>
<g id="Group_1" data-name="Producer" class="a" onclick="steal()">
<rect id="Rectangle_1" x="20.123456" y="40" width="100" height="40" rx="6" style="fill:#e79e6b;stroke:#9b4805;fill-opacity:1"/>
<text x="70" y="65" fill="#00ffff">Producer</text>
</g>
<g>
<rect x="200" y="40" width="100" height="40" fill="#0a0d12"/>
<text x="250" y="65">Queue</text>
</g>
<path id="path4821" d="M120 60 L 200 60" stroke="#e79e6b" stroke-width="1.5" marker-end="url(#arrow_1)"/>
<defs>
<marker id="arrow_1" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6z" fill="#e79e6b"/></marker>
<linearGradient id="unused_2"><stop stop-color="#fff"/></linearGradient>
<clipPath id="clip0_1_2"><rect width="10" height="10"/></clipPath>
</defs>
</svg>"##;

fn clean_figma() -> Cleaned {
    clean(FIGMA, &Options::default()).expect("cleaned")
}

#[test]
fn strips_editor_metadata_script_css_handlers_and_sizes_the_root_from_its_viewbox() {
    let cleaned = clean_figma();
    for gone in [
        "<script",
        "<style",
        "<metadata",
        "inkscape",
        "onclick",
        "data-name",
        "class=",
        "<?xml",
        "Generator",
        "width=\"320\"",
    ] {
        assert!(
            !cleaned.svg.contains(gone),
            "{gone} survived:\n{}",
            cleaned.svg
        );
    }
    assert!(cleaned.svg.starts_with("<svg viewBox=\"0 0 320 120\""));
    assert!(cleaned.svg.contains("role=\"img\""));
    assert!(!cleaned.svg.contains("\n\n"));
    assert!(
        cleaned
            .warnings
            .iter()
            .any(|warning| warning.contains("<style>"))
    );
    assert!(cleaned.bytes_after < cleaned.bytes_before);
}

#[test]
fn maps_close_colours_to_tokens_and_reports_the_one_with_no_token() {
    let cleaned = clean_figma();
    assert!(cleaned.svg.contains("fill=\"var(--acc)\""));
    assert!(cleaned.svg.contains("stroke=\"var(--acc)\""));
    assert!(cleaned.svg.contains("fill=\"var(--panel)\""));
    assert!(
        cleaned.colours.iter().any(|change| change.from == "#e79e6b"
            && change.to == "var(--acc)"
            && change.count >= 3)
    );
    assert_eq!(cleaned.kept_colours, ["#00ffff"]);
    assert!(cleaned.svg.contains("fill=\"#00ffff\""));
}

#[test]
fn names_nodes_after_their_labels_and_the_edge_after_both_ends() {
    let cleaned = clean_figma();
    let ids: Vec<&str> = cleaned
        .targets
        .iter()
        .map(|target| target.id.as_str())
        .collect();
    assert_eq!(ids, ["node-producer", "node-queue", "edge-producer-queue"]);
    assert!(
        cleaned.svg.contains("marker-end=\"url(#arrow_1)\""),
        "a marker with a name of its own keeps it"
    );
    assert!(
        cleaned
            .ids
            .iter()
            .any(|change| change.from == "path4821" && change.to == "edge-producer-queue")
    );
}

#[test]
fn drops_definitions_nothing_uses_and_rounds_numbers() {
    let cleaned = clean_figma();
    assert!(!cleaned.svg.contains("unused_2") && !cleaned.svg.contains("clip0_1_2"));
    assert!(
        cleaned.svg.contains("x=\"20.123456\""),
        "plain numeric attributes are left alone"
    );
    let path = clean("<svg viewBox=\"0 0 10 10\"><path d=\"M1.123456 2.5L3.000 4\" fill=\"none\" stroke=\"#fff\"/></svg>", &Options::default()).expect("cleaned");
    assert!(path.svg.contains("d=\"M1.123 2.5L3 4\""), "{}", path.svg);
}

#[test]
fn removes_what_could_run_or_reach_outside_the_drawing() {
    let hostile = r##"<svg viewBox="0 0 10 10"><foreignObject><div>hi</div></foreignObject><image href="https://evil/x.png"/><a href="javascript:alert(1)"><rect id="r" width="5" height="5" fill="url(https://evil/a.svg#x)" style="fill:url(data:text/html,x);stroke:#fff"/></a><use xlink:href="https://evil/sprite.svg#a"/><text onload="x()" href="javascript:alert(1)">t</text></svg>"##;
    let cleaned = clean(hostile, &Options::default()).expect("cleaned");
    for gone in [
        "foreignObject",
        "<image",
        "evil",
        "javascript",
        "onload",
        "data:",
        "<a ",
    ] {
        assert!(
            !cleaned.svg.contains(gone),
            "{gone} survived:\n{}",
            cleaned.svg
        );
    }
    assert!(
        cleaned.svg.contains("<rect"),
        "the shape inside the link stays"
    );
    assert!(
        cleaned
            .removed
            .iter()
            .any(|removal| removal.what == "embedded HTML")
    );
    assert!(
        cleaned
            .warnings
            .iter()
            .any(|warning| warning.contains("outside the drawing"))
    );
}

#[test]
fn writes_the_accepted_title_and_description_and_proposes_one_when_missing() {
    let without = clean_figma();
    assert_eq!(
        without.proposed_title.as_deref(),
        Some("Diagram of Producer and Queue")
    );
    assert!(!without.svg.contains("<title"));
    let with = clean(
        FIGMA,
        &Options {
            title: Some("Producer feeds a queue".to_owned()),
            desc: Some("An arrow from Producer to Queue.".to_owned()),
        },
    )
    .expect("cleaned");
    assert!(
        with.svg
            .contains("<title id=\"svg-title\">Producer feeds a queue</title>")
    );
    assert!(with.svg.contains("aria-labelledby=\"svg-title svg-desc\""));
    assert_eq!(with.title.as_deref(), Some("Producer feeds a queue"));
    assert_eq!(with.proposed_title, None);
}

#[test]
fn cleaning_a_clean_drawing_changes_nothing() {
    let once = clean(
        FIGMA,
        &Options {
            title: Some("A title".to_owned()),
            desc: None,
        },
    )
    .expect("cleaned");
    let twice = clean(&once.svg, &Options::default()).expect("cleaned again");
    assert_eq!(once.svg, twice.svg);
    assert!(twice.ids.is_empty() && twice.colours.is_empty());
}

#[test]
fn keeps_an_id_the_owner_chose_and_counts_animation_elements() {
    let source = r##"<svg viewBox="0 0 100 50"><g id="producer"><rect x="0" y="0" width="40" height="30" fill="var(--acc)"/><text x="20" y="20">P</text></g><circle id="dot" r="3" fill="var(--fnc)"><animate attributeName="cx" from="0" to="90" dur="2s" repeatCount="indefinite"/></circle></svg>"##;
    let cleaned = clean(source, &Options::default()).expect("cleaned");
    assert!(cleaned.ids.is_empty());
    assert_eq!(cleaned.animations, 1);
    assert!(cleaned.svg.contains("<animate "));
    let targets: Vec<(&str, Kind)> = cleaned
        .targets
        .iter()
        .map(|target| (target.id.as_str(), target.kind))
        .collect();
    assert_eq!(targets, [("producer", Kind::Node), ("dot", Kind::Part)]);
}

#[test]
fn refuses_text_that_is_not_an_svg() {
    assert_eq!(
        clean("hello", &Options::default())
            .expect_err("text")
            .to_string(),
        "there is no <svg> element in that text"
    );
    assert!(clean("<html><body/></html>", &Options::default()).is_err());
    assert!(clean("<svg><g></svg>", &Options::default()).is_err());
}

#[test]
fn renames_a_generated_gradient_and_every_reference_to_it() {
    let source = r##"<svg viewBox="0 0 10 10"><rect width="10" height="10" fill="url(#paint0_linear_1_2)"/><defs><linearGradient id="paint0_linear_1_2"><stop stop-color="#e79e6b"/><stop offset="1" stop-color="#9e8fe9"/></linearGradient></defs></svg>"##;
    let cleaned = clean(source, &Options::default()).expect("cleaned");
    assert!(
        cleaned.svg.contains("fill=\"url(#gradient-1)\"")
            && cleaned.svg.contains("<linearGradient id=\"gradient-1\">"),
        "{}",
        cleaned.svg
    );
    assert!(
        cleaned.svg.contains("stop-color=\"var(--acc)\"")
            && cleaned.svg.contains("stop-color=\"var(--vio)\"")
    );
    assert!(
        cleaned
            .warnings
            .iter()
            .any(|warning| warning.contains("linearGradient"))
    );
}

mod fuzz {
    use super::*;
    use proptest::prelude::*;

    proptest! {
        /// Whatever is pasted, the cleaner answers without panicking and nothing it writes can run.
        #[test]
        fn never_panics_and_never_writes_anything_executable(
            body in "[<>/a-z=\"' #:;()&0-9\\n-]{0,200}",
            tag in prop::sample::select(vec!["script", "g", "text", "foreignObject", "a", "rect", "style"]),
        ) {
            let source = format!("<svg viewBox=\"0 0 9 9\"><{tag} onclick=\"x()\" href=\"javascript:1\" style=\"fill:url(http://x)\">{body}</{tag}>{body}</svg>");
            if let Ok(cleaned) = clean(&source, &Options::default()) {
                let lower = cleaned.svg.to_lowercase();
                prop_assert!(!lower.contains("<script") && !lower.contains("onclick") && !lower.contains("javascript:") && !lower.replace("http://www.w3.org/2000/svg", "").contains("http://"), "{}", cleaned.svg);
            }
        }
    }
}

#[test]
fn an_address_spelled_with_references_or_css_escapes_is_still_refused() {
    let smuggled = r##"<svg viewBox="0 0 9 9"><rect fill="url&#40;https://evil/a.svg#x)" stroke="u\72l(https://evil/b)"/><text aria-label="x" href="#a">t</text><set attributeName="x" to="java&#115;cript&colon;alert(1)"/></svg>"##;
    let drawing = sanitize(smuggled).expect("read");
    for bad in ["evil", "cript"] {
        assert!(!drawing.svg.contains(bad), "{}", drawing.svg);
    }
}

#[test]
fn a_sanitized_drawing_keeps_its_shapes_and_says_what_it_lacks() {
    let drawing = sanitize(
        r##"<svg viewBox="0 0 9 9" onload="x()"><rect id="box" width="5" height="5" fill="#fff"/><script>x()</script></svg>"##,
    )
    .expect("read");
    assert!(drawing.svg.contains(r#"<rect id="box""#), "{}", drawing.svg);
    assert!(!drawing.svg.contains("x()"), "{}", drawing.svg);
    let said = drawing.problems.join("; ");
    for expected in [
        "scripts were removed",
        "event handlers",
        "no <title>",
        "no <desc>",
        "`#fff`",
    ] {
        assert!(said.contains(expected), "missing {expected} in {said}");
    }
}

#[test]
fn the_safe_svg_block_publishes_only_what_was_kept_and_nothing_it_cannot_read() {
    use crate::{MarkdownRenderer, NoLinkTargets, Renderer};
    let render = |markdown: &str| MarkdownRenderer::new().render(markdown, &NoLinkTargets);

    let page = render(
        ":::safe-svg \"Q\"\n<svg viewBox=\"0 0 9 9\"><script>x()</script><title>t</title><desc>d</desc></svg>\n:::",
    );
    assert!(
        page.html.contains("<figcaption>Q</figcaption>"),
        "{}",
        page.html
    );
    assert!(!page.html.contains("x()"), "{}", page.html);
    assert!(page.diagnostics[0].message.contains("scripts were removed"));

    let broken = render(":::safe-svg\n<svg><g onload=x()></svg>\n:::");
    assert!(!broken.html.contains("x()"), "{}", broken.html);
    assert!(!broken.diagnostics.is_empty());
}
