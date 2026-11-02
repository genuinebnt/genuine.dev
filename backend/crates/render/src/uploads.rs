//! The naming convention for uploaded images, shared by the upload pipeline and the renderer.
//!
//! An upload is stored as `<id>-<width>x<height>.<ext>` and its resized WebP copies as
//! `<id>-<width>x<height>-<variant>w.webp`. Encoding the dimensions in the name lets the
//! renderer emit `width`/`height`/`srcset` from the URL alone, with no database lookup, so the
//! editor preview (WASM) and the site agree and layout never shifts while images load.

/// Widths of the resized copies made for an upload; an image is never upscaled.
pub const VARIANT_WIDTHS: [u32; 3] = [480, 960, 1600];

/// A parsed upload file name (no directory part).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UploadImage<'a> {
    pub id: &'a str,
    pub width: u32,
    pub height: u32,
    pub extension: &'a str,
}

impl<'a> UploadImage<'a> {
    /// Parses `<id>-<w>x<h>.<ext>`; `None` for legacy uploads and for variant files.
    pub fn parse(file_name: &'a str) -> Option<Self> {
        let (stem, extension) = file_name.rsplit_once('.')?;
        let (id, size) = stem.rsplit_once('-')?;
        let (width, height) = size.split_once('x')?;
        let width: u32 = width.parse().ok().filter(|w| *w > 0)?;
        let height: u32 = height.parse().ok().filter(|h| *h > 0)?;
        (!id.is_empty()).then_some(Self {
            id,
            width,
            height,
            extension,
        })
    }

    pub fn file_name(&self) -> String {
        format!(
            "{}-{}x{}.{}",
            self.id, self.width, self.height, self.extension
        )
    }

    /// Widths of the resized copies that exist for this image: those strictly narrower than it.
    pub fn variant_widths(&self) -> impl Iterator<Item = u32> + use<> {
        let width = self.width;
        VARIANT_WIDTHS
            .into_iter()
            .filter(move |variant| *variant < width)
    }

    pub fn variant_file_name(&self, variant_width: u32) -> String {
        format!(
            "{}-{}x{}-{variant_width}w.webp",
            self.id, self.width, self.height
        )
    }
}

/// Adds intrinsic size, lazy loading and a `srcset` to every `<img>` that points at a
/// pipeline-processed upload; other images only gain lazy loading.
pub fn enhance_upload_images(html: &str) -> String {
    const OPENING: &str = "<img src=\"/uploads/";
    let mut out = String::with_capacity(html.len());
    let mut rest = html;
    while let Some(start) = rest.find(OPENING) {
        out.push_str(&rest[..start]);
        let tag_and_rest = &rest[start..];
        let Some(tag_end) = tag_and_rest.find('>') else {
            out.push_str(tag_and_rest);
            return out;
        };
        out.push_str(&enhanced_tag(&tag_and_rest[..tag_end]));
        rest = &tag_and_rest[tag_end..];
    }
    out.push_str(rest);
    out
}

/// `tag` is an `<img src="/uploads/…"` opening up to, not including, its closing `>` or `/>`.
fn enhanced_tag(tag: &str) -> String {
    let after_src = &tag[OPENING_LEN..];
    let Some(quote_end) = after_src.find('"') else {
        return tag.to_owned();
    };
    let file_name = &after_src[..quote_end];
    let mut extras = String::from(" loading=\"lazy\" decoding=\"async\"");
    if let Some(image) = UploadImage::parse(file_name) {
        extras.push_str(&format!(
            " width=\"{}\" height=\"{}\"",
            image.width, image.height
        ));
        let variants: Vec<u32> = image.variant_widths().collect();
        if !variants.is_empty() {
            let mut candidates: Vec<String> = variants
                .iter()
                .map(|width| format!("/uploads/{} {width}w", image.variant_file_name(*width)))
                .collect();
            candidates.push(format!("/uploads/{file_name} {}w", image.width));
            extras.push_str(&format!(
                " srcset=\"{}\" sizes=\"(min-width: 760px) 720px, 100vw\"",
                candidates.join(", ")
            ));
        }
    }
    let self_closing = tag.ends_with('/');
    let body = if self_closing {
        tag.trim_end_matches('/').trim_end()
    } else {
        tag
    };
    format!("{body}{extras}{}", if self_closing { " /" } else { "" })
}

const OPENING_LEN: usize = "<img src=\"/uploads/".len();

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_dimensions_from_the_stored_name() {
        let image = UploadImage::parse("0192-ab-1200x800.png").unwrap();
        assert_eq!(
            (image.id, image.width, image.height),
            ("0192-ab", 1200, 800)
        );
    }

    #[test]
    fn legacy_and_variant_names_do_not_parse() {
        assert_eq!(UploadImage::parse("0192abcd.png"), None);
        assert_eq!(UploadImage::parse("0192-1200x800-480w.webp"), None);
        assert_eq!(UploadImage::parse("0192-0x800.png"), None);
    }

    #[test]
    fn variants_are_only_the_widths_narrower_than_the_image() {
        let image = UploadImage::parse("a-1000x500.jpg").unwrap();
        assert_eq!(image.variant_widths().collect::<Vec<_>>(), vec![480, 960]);
        let small = UploadImage::parse("a-400x300.jpg").unwrap();
        assert_eq!(small.variant_widths().count(), 0);
    }

    #[test]
    fn processed_upload_gets_size_srcset_and_lazy_loading() {
        let html = "<p><img src=\"/uploads/a-1000x500.jpg\" alt=\"x\" /></p>";
        let out = enhance_upload_images(html);
        assert!(out.contains("width=\"1000\" height=\"500\""));
        assert!(out.contains("/uploads/a-1000x500-480w.webp 480w, /uploads/a-1000x500-960w.webp 960w, /uploads/a-1000x500.jpg 1000w"));
        assert!(out.contains("loading=\"lazy\""));
        assert!(out.ends_with("/></p>"));
    }

    #[test]
    fn legacy_upload_only_gains_lazy_loading() {
        let out = enhance_upload_images("<img src=\"/uploads/old.png\" alt=\"\" />");
        assert_eq!(
            out,
            "<img src=\"/uploads/old.png\" alt=\"\" loading=\"lazy\" decoding=\"async\" />"
        );
    }

    #[test]
    fn escaped_img_text_and_external_images_are_untouched() {
        let html = "<code>&lt;img src=\"/uploads/a.png\"&gt;</code><img src=\"https://x/y.png\">";
        assert_eq!(enhance_upload_images(html), html);
    }
}
