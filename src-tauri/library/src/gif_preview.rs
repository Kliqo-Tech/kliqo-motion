use std::{
    fs::File,
    io::{BufReader, Seek},
};

use crate::{LibraryError, media::gif_delay_ms};

const MAX_WIRE_BYTES: usize = 32 * 1024 * 1024;
const MAX_PREVIEW_EDGE: usize = 240;
const HEADER_BYTES: usize = 12;

pub(crate) fn encode(mut source: File) -> Result<Vec<u8>, LibraryError> {
    let mut options = gif::DecodeOptions::new();
    options.check_frame_consistency(true);
    options.skip_frame_decoding(true);
    let mut scan = options
        .read_info(BufReader::new(&mut source))
        .map_err(invalid)?;
    let (width, height) = (usize::from(scan.width()), usize::from(scan.height()));
    if width == 0 || height == 0 || width > 4096 || height > 4096 {
        return Err(LibraryError::SizeLimit);
    }

    let mut count = 0;
    while scan.next_frame_info().map_err(invalid)?.is_some() {
        count += 1;
        if count > 1500 {
            return Err(LibraryError::SizeLimit);
        }
    }
    if count == 0 {
        return Err(LibraryError::InvalidMedia);
    }

    let (out_width, out_height) = preview_dimensions(width, height, count);
    let bytes_per_frame = 4 + out_width * out_height * 4;
    let mut packet = Vec::with_capacity(HEADER_BYTES + count * bytes_per_frame);
    for value in [out_width, out_height, count] {
        packet.extend_from_slice(&(value as u32).to_le_bytes());
    }

    drop(scan);
    source.rewind()?;
    options = gif::DecodeOptions::new();
    options.check_frame_consistency(true);
    let mut decoder = options.read_info(BufReader::new(source)).map_err(invalid)?;
    if usize::from(decoder.width()) != width || usize::from(decoder.height()) != height {
        return Err(LibraryError::InvalidMedia);
    }
    let mut screen = gif_dispose::Screen::new_decoder(&decoder);
    for _ in 0..count {
        let frame = decoder
            .read_next_frame()
            .map_err(invalid)?
            .ok_or(LibraryError::InvalidMedia)?;
        screen.blit_frame(frame).map_err(invalid)?;
        packet.extend_from_slice(&gif_delay_ms(frame.delay).to_le_bytes());
        let frame = screen.pixels_rgba();
        let pixels = frame.buf();
        for y in 0..out_height {
            let row = y * height / out_height * frame.stride();
            for x in 0..out_width {
                let pixel = pixels[row + x * width / out_width];
                packet.extend_from_slice(&[pixel.r, pixel.g, pixel.b, pixel.a]);
            }
        }
    }
    if decoder.next_frame_info().map_err(invalid)?.is_some() {
        return Err(LibraryError::InvalidMedia);
    }
    Ok(packet)
}

fn invalid(_: impl std::fmt::Debug) -> LibraryError {
    LibraryError::InvalidMedia
}

fn preview_dimensions(width: usize, height: usize, count: usize) -> (usize, usize) {
    let long_edge = width.max(height);
    for edge in (1..=long_edge.min(MAX_PREVIEW_EDGE)).rev() {
        let w = (width * edge / long_edge).max(1);
        let h = (height * edge / long_edge).max(1);
        if HEADER_BYTES + count * (4 + w * h * 4) <= MAX_WIRE_BYTES {
            return (w, h);
        }
    }
    unreachable!("the frame limit fits at 1 × 1")
}
