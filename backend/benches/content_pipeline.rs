//! Benchmarks for the work every document save does: render (comrak + syntect +
//! directives), the directive scan on its own, and chunking for embeddings.
//!
//!     cargo bench --bench content_pipeline
//!
//! The fixture is a realistic article (code with highlights, directives, a table,
//! math, footnotes, wikilinks); `long` repeats it to show how cost scales.

use genuine_dev::app::ports::{NoLinkTargets, Renderer};
use genuine_dev::infra::ai::chunking::chunk_markdown;
use genuine_dev::infra::directive;
use genuine_dev::infra::render::MarkdownRenderer;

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
