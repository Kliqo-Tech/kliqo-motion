use std::io::{BufReader, Read, Seek, SeekFrom};

use crate::LibraryError;

pub(crate) struct Metadata {
    pub duration_ms: i64,
    pub width: u32,
    pub height: u32,
}

pub(crate) const GIF_SIZE_LIMIT: u64 = 32 * 1024 * 1024;

pub(crate) fn inspect(
    file: &mut std::fs::File,
    size: u64,
) -> Result<(&'static str, Metadata), LibraryError> {
    file.rewind()?;
    let mut header = [0; 12];
    file.read_exact(&mut header)
        .map_err(|_| LibraryError::InvalidMedia)?;
    file.rewind()?;
    let reader = BufReader::new(file);
    if matches!(&header[..6], b"GIF87a" | b"GIF89a") {
        if size > GIF_SIZE_LIMIT {
            return Err(LibraryError::SizeLimit);
        }
        gif_metadata(reader).map(|metadata| ("gif", metadata))
    } else if &header[4..8] == b"ftyp" {
        mp4_metadata(reader).map(|metadata| ("mp4", metadata))
    } else {
        Err(LibraryError::InvalidMedia)
    }
}

pub(crate) fn gif_delay_ms(delay: u16) -> u32 {
    if delay == 0 {
        100
    } else {
        u32::from(delay) * 10
    }
}

fn gif_metadata(mut reader: impl Read + Seek) -> Result<Metadata, LibraryError> {
    reader.seek(SeekFrom::End(-1))?;
    let mut trailer = [0];
    reader.read_exact(&mut trailer)?;
    if trailer != [0x3b] {
        return Err(LibraryError::InvalidMedia);
    }
    reader.rewind()?;

    let mut options = gif::DecodeOptions::new();
    options.check_frame_consistency(true);
    let mut decoder = options
        .read_info(reader)
        .map_err(|_| LibraryError::InvalidMedia)?;
    let (width, height) = (u32::from(decoder.width()), u32::from(decoder.height()));
    if width == 0 || height == 0 || width > 4096 || height > 4096 {
        return Err(LibraryError::SizeLimit);
    }

    let mut duration_ms = 0;
    let mut frame_count = 0;
    while let Some(frame) = decoder
        .read_next_frame()
        .map_err(|_| LibraryError::InvalidMedia)?
    {
        frame_count += 1;
        if frame_count > 1500 {
            return Err(LibraryError::SizeLimit);
        }
        duration_ms += i64::from(gif_delay_ms(frame.delay));
    }

    if duration_ms == 0 {
        return Err(LibraryError::InvalidMedia);
    }
    Ok(Metadata {
        duration_ms,
        width,
        height,
    })
}

fn mp4_metadata(mut reader: impl Read) -> Result<Metadata, LibraryError> {
    let movie = mp4parse::read_mp4(&mut reader).map_err(|_| LibraryError::InvalidMedia)?;
    let track = movie
        .tracks
        .iter()
        .find(|track| track.track_type == mp4parse::TrackType::Video)
        .ok_or(LibraryError::InvalidMedia)?;
    let header = track.tkhd.as_ref().ok_or(LibraryError::InvalidMedia)?;
    let scale = track.timescale.ok_or(LibraryError::InvalidMedia)?.0;
    let duration = track.duration.ok_or(LibraryError::InvalidMedia)?.0;
    let duration_ms = duration
        .checked_mul(1000)
        .and_then(|duration| duration.checked_div(scale))
        .and_then(|duration| i64::try_from(duration).ok())
        .ok_or(LibraryError::InvalidMedia)?;
    let (width, height) = (header.width >> 16, header.height >> 16);
    if duration_ms == 0 || width == 0 || height == 0 || track.stsd.is_none() || track.stsz.is_none()
    {
        return Err(LibraryError::InvalidMedia);
    }
    Ok(Metadata {
        duration_ms,
        width,
        height,
    })
}
