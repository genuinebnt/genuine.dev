//! An uploaded picture in a form every e-book reader opens.

use std::io::Cursor;

use image::codecs::jpeg::JpegEncoder;
use image::{DynamicImage, ImageFormat, ImageReader, Limits, imageops::FilterType};

/// Twice the width of a phone's page: sharp when opened larger, without filling the reader's storage.
const WIDEST: u32 = 1400;
const JPEG_QUALITY: u8 = 84;
const MOST_DECODED_BYTES: u64 = 128 * 1024 * 1024;

pub(crate) struct Photo {
    pub bytes: Vec<u8>,
    pub extension: &'static str,
    pub media_type: &'static str,
}

/// The picture as a JPEG, or as a PNG where parts of it are see-through; `None` when it cannot be read.
pub(crate) fn for_a_book(bytes: &[u8]) -> Option<Photo> {
    let mut reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .ok()?;
    let format = reader.format()?;
    let mut limits = Limits::default();
    limits.max_alloc = Some(MOST_DECODED_BYTES);
    reader.limits(limits);
    let picture = reader.decode().ok()?;
    let kept_as_is = picture.width() <= WIDEST;
    match format {
        ImageFormat::Jpeg if kept_as_is => return Some(jpeg(bytes.to_vec())),
        ImageFormat::Png if kept_as_is => return Some(png(bytes.to_vec())),
        _ => {}
    }
    let picture = if kept_as_is {
        picture
    } else {
        picture.resize(WIDEST, u32::MAX, FilterType::CatmullRom)
    };
    let mut out = Cursor::new(Vec::new());
    if picture.color().has_alpha() {
        picture.write_to(&mut out, ImageFormat::Png).ok()?;
        return Some(png(out.into_inner()));
    }
    let picture = DynamicImage::ImageRgb8(picture.into_rgb8());
    picture
        .write_with_encoder(JpegEncoder::new_with_quality(&mut out, JPEG_QUALITY))
        .ok()?;
    Some(jpeg(out.into_inner()))
}

fn jpeg(bytes: Vec<u8>) -> Photo {
    Photo {
        bytes,
        extension: "jpg",
        media_type: "image/jpeg",
    }
}

fn png(bytes: Vec<u8>) -> Photo {
    Photo {
        bytes,
        extension: "png",
        media_type: "image/png",
    }
}
