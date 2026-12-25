//! What every model that writes for this blog is told. A part of the site adds what is its own: whose voice, which answer, how long.

use render::catalogue::{self, Scope};

/// Which block shows what. The assistant reads the same words in its skill `article-blocks`.
pub const FIGURES: &str = include_str!("figures.md");

/// Words and pictures carry a technical post equally; this is what the owner judges a draft on first.
pub const SHOW: &str = "Decide what is better shown than told, and show it: a figure, a stepped diagram for anything that happens over time, boxes and \
arrows for what talks to what, runnable code for behaviour, a table for comparisons. A technical section with no visual is the exception.";

/// How a block is written, whichever it is.
pub const BLOCKS: &str = "Copy a block's syntax exactly as it is given. Never invent a directive, an argument or a tone, and never put a code fence around \
a directive. Colours are the tones a syntax lists or the site's variables such as `var(--acc)`, never a hex value. No raw HTML, no \
scripts, no `<style>`.";

/// How a figure is drawn by hand.
pub const DRAWINGS: &str = "Give each drawing a `<title>` and a `<desc>` saying what it shows, and name its parts with ids a reader would recognise (`node-log`, \
`edge-log-page`). When something happens in steps, use `:::step-by-step`, which the reader steps through; a drawing that moves by \
itself is for one simple flow, with SVG's own `<animate>`, three seconds or longer a loop.";

/// What may be stated, and what is left to the author.
pub const HONEST: &str = "Never invent the author's experiences, opinions, numbers or measurements: where one is wanted and you were not given it, write a line \
`TODO: you — <what to add>`. Where you state something you are not sure a public source backs, add right after that paragraph a line \
`TODO: check this — <the claim>`. A `:::chart` holds only numbers you were given; what a formula gives is a `:::explore`, which works \
it out in front of the reader.";

/// Whether `name` is a block a post may hold.
pub fn is_block(name: &str) -> bool {
    catalogue::find(name).is_some_and(|spec| spec.scope == Scope::Content && spec.name == name)
}

/// Every block a post may hold, with when it is used.
pub fn block_list() -> String {
    let mut list: Vec<String> = catalogue::DIRECTIVES
        .iter()
        .filter(|spec| spec.scope == Scope::Content)
        .map(|spec| format!("- {}: {}", spec.name, spec.when_to_use))
        .collect();
    list.push("- code: a fenced code block".to_owned());
    list.push("- table: a Markdown table".to_owned());
    list.join("\n")
}

/// How each of the blocks in `names` is written, with an example the site accepts.
pub fn block_guide(names: &[String]) -> String {
    names
        .iter()
        .filter_map(|name| catalogue::find(name))
        .map(|spec| format!("{}\n{}\nExample:\n{}", spec.name, spec.syntax, spec.example))
        .collect::<Vec<_>>()
        .join("\n\n")
}

/// How every block of a post is written. It comes from the renderer's catalogue, whose tests draw every example, so it cannot differ
/// from what the site understands. Built once: the order is fixed, which keeps a provider's cache of the prompt valid.
pub fn all_blocks() -> &'static str {
    static REFERENCE: std::sync::LazyLock<String> =
        std::sync::LazyLock::new(|| catalogue::prompt_reference(Scope::Content));
    &REFERENCE
}
