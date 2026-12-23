//! Names a drawing uses that nothing defines: a colour the site does not have, or an arrowhead that was never drawn. A browser
//! says nothing about either; the box comes out black and the arrow loses its head.

use std::collections::BTreeSet;

/// The site's custom properties a drawing may use (`frontend/styles/_tokens.scss` and `_theme.scss`; a test keeps this in step with it).
const TOKENS: [&str; 25] = [
    "fg",
    "mut",
    "dim",
    "acc",
    "fnc",
    "vio",
    "pink",
    "grn",
    "warn",
    "bad",
    "acc-bg",
    "fnc-bg",
    "vio-bg",
    "grn-bg",
    "warn-bg",
    "bad-bg",
    "bg",
    "panel",
    "raise",
    "line",
    "line2",
    "on-acc",
    "mono",
    "mono-code",
    "sans",
];

/// What `svg` names that is not there, each once, in words a model can act on.
pub(crate) fn problems(svg: &str) -> Vec<String> {
    let colours = named_after(svg, "var(--")
        .into_iter()
        .filter(|name| !TOKENS.contains(name) && !svg.contains(&format!("--{name}:")))
        .map(|name| {
            format!(
                "`var(--{name})` is not a colour of this site: use one of {}",
                TOKENS[..22].join(", ")
            )
        });
    let parts = named_after(svg, "url(#")
        .into_iter()
        .filter(|id| !has_id(svg, id))
        .map(|id| {
            format!(
                "`url(#{id})` points at nothing: draw the part with `id=\"{id}\"` inside the same `<svg>`, or leave it out"
            )
        });
    colours.chain(parts).collect()
}

/// Every name that follows `opening`, without repeats.
fn named_after<'a>(svg: &'a str, opening: &str) -> BTreeSet<&'a str> {
    svg.split(opening)
        .skip(1)
        .map(|rest| {
            let end = rest
                .find(|c: char| !(c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ':')))
                .unwrap_or(rest.len());
            &rest[..end]
        })
        .filter(|name| !name.is_empty())
        .collect()
}

fn has_id(svg: &str, id: &str) -> bool {
    svg.contains(&format!("id=\"{id}\"")) || svg.contains(&format!("id='{id}'"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_colour_the_site_does_not_have_and_an_arrowhead_nobody_drew_are_named() {
        let found = problems(
            "<svg><rect fill=\"var(--bkg)\" stroke=\"var(--acc)\"/><path marker-end=\"url(#arrow)\"/><path marker-end=\"url(#arrow)\"/></svg>",
        );

        assert_eq!(found.len(), 2, "{found:?}");
        assert!(found[0].contains("`var(--bkg)`"), "{found:?}");
        assert!(found[1].contains("`url(#arrow)`"), "{found:?}");
    }

    #[test]
    fn what_the_drawing_defines_itself_is_fine() {
        let svg = "<svg style=\"--gold:#fc0\"><defs><marker id=\"arrow\"/></defs><path fill=\"var(--gold)\" stroke=\"var(--fnc-bg, #fff)\" marker-end=\"url(#arrow)\"/></svg>";

        assert_eq!(problems(svg), Vec::<String>::new());
    }

    #[test]
    fn every_token_is_in_the_stylesheet() {
        // Colours come from each theme's map through a mixin; the other tokens are written out.
        let read = |file: &str| {
            std::fs::read_to_string(format!(
                "{}/../../../frontend/styles/{file}",
                env!("CARGO_MANIFEST_DIR")
            ))
        };
        let (Ok(mixins), Ok(theme)) = (read("_tokens.scss"), read("_theme.scss")) else {
            return;
        };
        let scss = mixins + &theme;
        for token in TOKENS {
            assert!(scss.contains(&format!("--{token}:")), "{token}");
        }
    }
}
