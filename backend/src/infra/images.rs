//! The upload image pipeline: reads dimensions and makes the resized WebP copies that the
//! renderer's `srcset` points at (naming convention: `render::uploads`).
//!
//! The decode and encode work is CPU-bound, so `process` is synchronous and callers run it on
//! the blocking pool.

use image::{DynamicImage, ImageDecoder, ImageReader, Limits, imageops::FilterType};
use render::uploads::VARIANT_WIDTHS;

use crate::error::AppError;

/// Refuse decompression bombs: a tiny file can declare an enormous canvas.
const MAX_SIDE_PIXELS: u32 = 12_000;
const MAX_DECODE_BYTES: u64 = 256 * 1024 * 1024;
const WEBP_QUALITY: f32 = 80.0;

/// What the pipeline learned about an upload.
pub struct ProcessedImage {
    /// Size as displayed, after applying any EXIF rotation (browsers apply it to the original too).
    pub width: u32,
    pub height: u32,
    /// `(width, WebP bytes)` for every variant narrower than the original.
    pub variants: Vec<(u32, Vec<u8>)>,
}

/// Whether the pipeline can handle this sniffed extension; GIF and SVG are stored untouched.
pub fn is_processable(extension: &str) -> bool {
    matches!(extension, "png" | "jpg" | "webp")
}

fn unreadable<E>(_: E) -> AppError {
    AppError::Validation("image could not be decoded".to_owned())
}

pub fn process(bytes: &[u8]) -> Result<ProcessedImage, AppError> {
    let mut reader = ImageReader::new(std::io::Cursor::new(bytes))
        .with_guessed_format()
        .map_err(unreadable)?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_SIDE_PIXELS);
    limits.max_image_height = Some(MAX_SIDE_PIXELS);
    limits.max_alloc = Some(MAX_DECODE_BYTES);
    reader.limits(limits);

    let mut decoder = reader.into_decoder().map_err(unreadable)?;
    let orientation = decoder.orientation().map_err(unreadable)?;
    let mut decoded = DynamicImage::from_decoder(decoder).map_err(unreadable)?;
    decoded.apply_orientation(orientation);

    let (width, height) = (decoded.width(), decoded.height());
    let variants = VARIANT_WIDTHS
        .into_iter()
        .filter(|variant| *variant < width)
        .map(|variant| encode_variant(&decoded, variant).map(|bytes| (variant, bytes)))
        .collect::<Result<Vec<_>, _>>()?;
    Ok(ProcessedImage {
        width,
        height,
        variants,
    })
}

fn encode_variant(source: &DynamicImage, target_width: u32) -> Result<Vec<u8>, AppError> {
    let target_height = ((u64::from(source.height()) * u64::from(target_width))
        / u64::from(source.width()))
    .max(1) as u32;
    let resized = source
        .resize_exact(target_width, target_height, FilterType::Lanczos3)
        .to_rgba8();
    let encoded = webp::Encoder::from_rgba(resized.as_raw(), target_width, target_height)
        .encode(WEBP_QUALITY);
    Ok(encoded.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageFormat, RgbImage};

    fn png_of_size(width: u32, height: u32) -> Vec<u8> {
        let canvas = RgbImage::from_fn(width, height, |x, y| {
            image::Rgb([(x % 256) as u8, (y % 256) as u8, ((x + y) % 256) as u8])
        });
        let mut out = std::io::Cursor::new(Vec::new());
        canvas.write_to(&mut out, ImageFormat::Png).unwrap();
        out.into_inner()
    }

    #[test]
    fn wide_image_gets_only_the_variants_narrower_than_it() {
        let processed = process(&png_of_size(1000, 500)).unwrap();
        let widths: Vec<u32> = processed.variants.iter().map(|(w, _)| *w).collect();
        assert_eq!((processed.width, processed.height), (1000, 500));
        assert_eq!(widths, vec![480, 960]);
    }

    #[test]
    fn small_image_gets_no_variants() {
        assert!(process(&png_of_size(300, 200)).unwrap().variants.is_empty());
    }

    #[test]
    fn variants_are_webp_and_keep_the_aspect_ratio() {
        let processed = process(&png_of_size(1000, 500)).unwrap();
        let (_, bytes) = &processed.variants[0];
        let decoded = image::load_from_memory_with_format(bytes, ImageFormat::WebP).unwrap();
        assert_eq!((decoded.width(), decoded.height()), (480, 240));
    }

    #[test]
    fn corrupt_image_is_rejected() {
        assert!(process(&[0x89, 0x50, 0x4E, 0x47, 0, 0, 0]).is_err());
    }
}
