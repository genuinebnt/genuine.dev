//! The upload image pipeline: reads dimensions and makes the resized AVIF and WebP copies and the
//! blur-up placeholder that the renderer's `<picture>` points at (naming convention: `render::uploads`).
//!
//! The decode and encode work is CPU-bound, so `process` is synchronous and callers run it on
//! the blocking pool.

use image::codecs::avif::AvifEncoder;
use image::{DynamicImage, ImageDecoder, ImageReader, Limits, imageops::FilterType};
use image::{ExtendedColorType, ImageEncoder};
use render::uploads::{VARIANT_WIDTHS, VariantFormat};

use crate::error::AppError;

/// Refuse decompression bombs: a tiny file can declare an enormous canvas.
const MAX_SIDE_PIXELS: u32 = 12_000;
const MAX_DECODE_BYTES: u64 = 256 * 1024 * 1024;
const WEBP_QUALITY: f32 = 80.0;
/// AVIF at speed 10 (the fastest) is several times faster than the default for a small size cost; uploads are rare but
/// should not stall the single-core VM.
const AVIF_SPEED: u8 = 10;
const AVIF_QUALITY: u8 = 60;
/// Width of the blur-up placeholder; it is stretched to the full image while the real one loads.
const PLACEHOLDER_WIDTH: u32 = 24;
const PLACEHOLDER_QUALITY: f32 = 30.0;

/// What the pipeline learned about an upload.
pub struct ProcessedImage {
    /// Size as displayed, after applying any EXIF rotation (browsers apply it to the original too).
    pub width: u32,
    pub height: u32,
    /// A copy for every width narrower than the original, in every format.
    pub variants: Vec<Variant>,
    /// A tiny WebP shown blurred while the image loads.
    pub placeholder: Vec<u8>,
}

pub struct Variant {
    pub width: u32,
    pub format: VariantFormat,
    pub bytes: Vec<u8>,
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
    let mut variants = Vec::new();
    for variant_width in VARIANT_WIDTHS
        .into_iter()
        .filter(|variant| *variant < width)
    {
        let resized = resize(&decoded, variant_width);
        for format in render::uploads::VARIANT_FORMATS {
            let bytes = match format {
                VariantFormat::Avif => encode_avif(&resized)?,
                VariantFormat::Webp => encode_webp(&resized, WEBP_QUALITY),
            };
            variants.push(Variant {
                width: variant_width,
                format,
                bytes,
            });
        }
    }
    let placeholder = encode_webp(
        &resize(&decoded, PLACEHOLDER_WIDTH.min(width)),
        PLACEHOLDER_QUALITY,
    );
    Ok(ProcessedImage {
        width,
        height,
        variants,
        placeholder,
    })
}

fn resize(source: &DynamicImage, target_width: u32) -> image::RgbaImage {
    let target_height = ((u64::from(source.height()) * u64::from(target_width))
        / u64::from(source.width()))
    .max(1) as u32;
    source
        .resize_exact(target_width, target_height, FilterType::Lanczos3)
        .to_rgba8()
}

fn encode_webp(image: &image::RgbaImage, quality: f32) -> Vec<u8> {
    webp::Encoder::from_rgba(image.as_raw(), image.width(), image.height())
        .encode(quality)
        .to_vec()
}

fn encode_avif(image: &image::RgbaImage) -> Result<Vec<u8>, AppError> {
    let mut bytes = Vec::new();
    AvifEncoder::new_with_speed_quality(&mut bytes, AVIF_SPEED, AVIF_QUALITY)
        .write_image(
            image.as_raw(),
            image.width(),
            image.height(),
            ExtendedColorType::Rgba8,
        )
        .map_err(|_| AppError::Validation("image could not be encoded".to_owned()))?;
    Ok(bytes)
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
    fn wide_image_gets_each_narrower_width_in_both_formats() {
        let processed = process(&png_of_size(1000, 500)).unwrap();
        let made: Vec<(u32, VariantFormat)> = processed
            .variants
            .iter()
            .map(|v| (v.width, v.format))
            .collect();
        assert_eq!((processed.width, processed.height), (1000, 500));
        assert_eq!(
            made,
            vec![
                (480, VariantFormat::Avif),
                (480, VariantFormat::Webp),
                (960, VariantFormat::Avif),
                (960, VariantFormat::Webp),
            ]
        );
    }

    #[test]
    fn small_image_gets_no_variants_but_still_a_placeholder() {
        let processed = process(&png_of_size(300, 200)).unwrap();
        assert!(processed.variants.is_empty());
        assert!(!processed.placeholder.is_empty());
    }

    #[test]
    fn webp_variant_keeps_the_aspect_ratio() {
        let processed = process(&png_of_size(600, 300)).unwrap();
        let webp = processed
            .variants
            .iter()
            .find(|v| v.format == VariantFormat::Webp)
            .unwrap();
        let decoded = image::load_from_memory_with_format(&webp.bytes, ImageFormat::WebP).unwrap();
        assert_eq!((decoded.width(), decoded.height()), (480, 240));
    }

    #[test]
    fn avif_variant_is_an_avif_file() {
        let processed = process(&png_of_size(600, 300)).unwrap();
        let avif = processed
            .variants
            .iter()
            .find(|v| v.format == VariantFormat::Avif)
            .unwrap();
        assert_eq!(&avif.bytes[4..12], b"ftypavif");
    }

    #[test]
    fn corrupt_image_is_rejected() {
        assert!(process(&[0x89, 0x50, 0x4E, 0x47, 0, 0, 0]).is_err());
    }
}
