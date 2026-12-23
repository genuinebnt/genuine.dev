//! Benchmarks for the work every document save does: render (comrak + syntect +
//! directives), the directive scan on its own, a drawing laid out, and chunking for embeddings.
//!
//!     cargo bench --bench content_pipeline
//!
//! The fixture is a realistic article (code with highlights, directives, a table,
//! math, footnotes, wikilinks); `long` repeats it to show how cost scales.

use genuine_dev::infra::ai::chunking::chunk_markdown;
use render::{MarkdownRenderer, NoLinkTargets, Renderer, directive};

const ARTICLE: &str = include_str!("fixtures/article.md");

fn main() {
    divan::main();
}

fn article(repeats: usize) -> String {
    ARTICLE.repeat(repeats)
}

#[divan::bench(args = [1, 8])]
fn render(bencher: divan::Bencher, repeats: usize) {
    let renderer = MarkdownRenderer::new();
    let markdown = article(repeats);
    // The first render loads the syntax set; benchmark the steady state a server sees.
    divan::black_box(renderer.render(&markdown, &NoLinkTargets));
    bencher.bench_local(|| renderer.render(divan::black_box(&markdown), &NoLinkTargets));
}

#[divan::bench(args = [1, 8])]
fn parse_directives(bencher: divan::Bencher, repeats: usize) {
    let markdown = article(repeats);
    bencher.bench_local(|| directive::parse(divan::black_box(&markdown)));
}

#[divan::bench(args = [1, 8])]
fn chunk_for_embeddings(bencher: divan::Bencher, repeats: usize) {
    let markdown = article(repeats);
    bencher.bench_local(|| chunk_markdown(divan::black_box(&markdown)));
}

/// The largest drawing a `:::flow` may have, laid out for a wide screen and for a phone, without boxes round boxes and with six.
#[divan::bench(args = [0, 6])]
fn draw_flow(bencher: divan::Bencher, groups: usize) {
    let mut recipe: Vec<String> = (0..24).map(|n| format!("n{n}: Node {n}")).collect();
    recipe.extend((0..groups).map(|g| {
        format!(
            "@box Machine {g}: n{}, n{}, n{}",
            g * 4,
            g * 4 + 1,
            g * 4 + 2
        )
    }));
    recipe.extend((0..48).map(|e| format!("n{} -> n{}: sends", e % 24, (e * 5 + 3) % 24)));
    let spec = render::diagram::recipe::parse("The largest", &recipe.join("\n"))
        .unwrap_or_else(|problems| panic!("{problems:?}"));
    bencher.bench_local(|| render::diagram::draw(divan::black_box(&spec)));
}
