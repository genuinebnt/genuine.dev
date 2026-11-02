//! The naming convention for uploaded images, shared by the upload pipeline and the renderer.
//!
//! An upload is stored as `<id>-<width>x<height>.<ext>` and its resized copies as
//! `<id>-<width>x<height>-<variant>w.webp` and `….avif`. Encoding the dimensions in the name lets the
//! renderer emit `width`/`height`/`srcset` from the URL alone, with no database lookup, so the
//! editor preview (WASM) and the site agree and layout never shifts while images load.

/// Widths of the resized copies made for an upload; an image is never upscaled.
pub const VARIANT_WIDTHS: [u32; 3] = [480, 960, 1600];

/// The formats a resized copy is made in, best compression first.
pub const VARIANT_FORMATS: [VariantFormat; 2] = [VariantFormat::Avif, VariantFormat::Webp];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum VariantFormat {
    Avif,
    Webp,
}

impl VariantFormat {
    pub fn extension(self) -> &'static str {
        match self {
            Self::Avif => "avif",
            Self::Webp => "webp",
        }
    }

    pub fn mime(self) -> &'static str {
        match self {
            Self::Avif => "image/avif",
            Self::Webp => "image/webp",
        }
    }
}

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

    pub fn variant_file_name(&self, variant_width: u32, format: VariantFormat) -> String {
        format!(
            "{}-{}x{}-{variant_width}w.{}",
            self.id,
            self.width,
            self.height,
            format.extension()
        )
    }

    /// The tiny copy shown blurred while the real image loads.
    pub fn placeholder_file_name(&self) -> String {
        format!("{}-{}x{}-lqip.webp", self.id, self.width, self.height)
    }

    /// A `srcset` of this image's copies in `format`.
    fn srcset(&self, variants: &[u32], format: VariantFormat) -> String {
        variants
            .iter()
            .map(|width| {
                format!(
                    "/uploads/{} {width}w",
                    self.variant_file_name(*width, format)
                )
            })
            .collect::<Vec<_>>()
            .join(", ")
    }
}

/// Adds intrinsic size, lazy loading, a blurred placeholder and AVIF/WebP `<picture>` sources to every
/// `<img>` that points at a pipeline-processed upload; other uploaded images only gain lazy loading.
pub fn enhance_upload_images(html: &str) -> String {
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
        rest = &tag_and_rest[tag_end + 1..];
    }
    out.push_str(rest);
    out
}

const OPENING: &str = "<img src=\"/uploads/";

/// `tag` is an `<img src="/uploads/…"` opening up to, not including, its closing `>` or `/>`.
/// Returns the complete replacement markup, closing `>` included.
fn enhanced_tag(tag: &str) -> String {
    let after_src = &tag[OPENING.len()..];
    let Some(quote_end) = after_src.find('"') else {
        return format!("{tag}>");
    };
    let file_name = &after_src[..quote_end];
    let self_closing = tag.ends_with('/');
    let body = if self_closing {
        tag.trim_end_matches('/').trim_end()
    } else {
        tag
    };
    let mut extras = String::from(" loading=\"lazy\" decoding=\"async\"");
    let closing = if self_closing { " />" } else { ">" };
    let Some(image) = UploadImage::parse(file_name) else {
        return format!("{body}{extras}{closing}");
    };
    extras.push_str(&format!(
        " width=\"{}\" height=\"{}\" style=\"background:url(/uploads/{}) center/cover no-repeat\"",
        image.width,
        image.height,
        image.placeholder_file_name()
    ));
    let variants: Vec<u32> = image.variant_widths().collect();
    if variants.is_empty() {
        return format!("{body}{extras}{closing}");
    }
    let sources: String = VARIANT_FORMATS
        .iter()
        .map(|format| {
            format!(
                "<source type=\"{}\" srcset=\"{}\" sizes=\"{SIZES}\">",
                format.mime(),
                image.srcset(&variants, *format)
            )
        })
        .collect();
    // The original stays the `<img>` fallback and joins the WebP candidates, so a browser that
    // understands neither source format still gets a correctly sized picture.
    let fallback_srcset = format!(
        "{}, /uploads/{file_name} {}w",
        image.srcset(&variants, VariantFormat::Webp),
        image.width
    );
    format!(
        "<picture>{sources}{body}{extras} srcset=\"{fallback_srcset}\" sizes=\"{SIZES}\"{closing}</picture>"
    )
}

const SIZES: &str = "(min-width: 760px) 720px, 100vw";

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
    fn processed_upload_becomes_a_picture_with_avif_and_webp_sources() {
        let out = enhance_upload_images("<p><img src=\"/uploads/a-1000x500.jpg\" alt=\"x\" /></p>");
        assert!(out.starts_with("<p><picture><source type=\"image/avif\" srcset=\"/uploads/a-1000x500-480w.avif 480w, /uploads/a-1000x500-960w.avif 960w\""));
        assert!(
            out.contains("<source type=\"image/webp\" srcset=\"/uploads/a-1000x500-480w.webp 480w")
        );
        assert!(out.contains("width=\"1000\" height=\"500\""));
        assert!(out.contains("/uploads/a-1000x500.jpg 1000w\""));
        assert!(out.contains("a-1000x500-lqip.webp"));
        assert!(out.ends_with(" /></picture></p>"));
    }

    #[test]
    fn small_processed_upload_keeps_its_size_without_a_picture() {
        let out = enhance_upload_images("<img src=\"/uploads/a-400x300.png\" alt=\"\">");
        assert!(!out.contains("<picture>"));
        assert!(out.contains("width=\"400\" height=\"300\""));
        assert!(out.ends_with(">"));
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
