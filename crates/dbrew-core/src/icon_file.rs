use std::fs::File;
use std::io::{self, Read};
use std::path::Path;

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;

use crate::favicon::MAX_ICON_BYTES;

#[derive(Debug, thiserror::Error)]
pub enum IconFileError {
    #[error("the icon must be the full path of a file")]
    NotAFile,
    #[error("the icon must be a PNG, SVG, ICO, JPEG, WebP or GIF file")]
    NotAnImage,
    #[error("the icon must be 512 KB or smaller")]
    TooBig,
    #[error("could not read the icon file: {0}")]
    Read(#[from] io::Error),
}

/// Reads an image file and returns it as a data URL.
pub fn read_icon_file(path: &Path) -> Result<String, IconFileError> {
    let mime = image_type(path).ok_or(IconFileError::NotAnImage)?;
    if !path.is_absolute() || !path.metadata()?.is_file() {
        return Err(IconFileError::NotAFile);
    }
    let mut image = Vec::new();
    File::open(path)?
        .take(MAX_ICON_BYTES as u64 + 1)
        .read_to_end(&mut image)?;
    if image.len() > MAX_ICON_BYTES {
        return Err(IconFileError::TooBig);
    }
    Ok(format!("data:{mime};base64,{}", STANDARD.encode(image)))
}

fn image_type(path: &Path) -> Option<&'static str> {
    let extension = path.extension()?.to_str()?.to_ascii_lowercase();
    Some(match extension.as_str() {
        "png" => "image/png",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use tempfile::TempDir;

    use super::*;

    fn file(name: &str, content: &[u8]) -> (TempDir, PathBuf) {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join(name);
        std::fs::write(&path, content).unwrap();
        (folder, path)
    }

    #[test]
    fn reads_an_image_as_a_data_url() {
        let (_folder, path) = file("logo.PNG", b"png");

        assert_eq!(read_icon_file(&path).unwrap(), "data:image/png;base64,cG5n");
    }

    #[test]
    fn refuses_a_file_that_is_not_an_image() {
        let (_folder, path) = file("id_ed25519", b"key");

        assert!(matches!(
            read_icon_file(&path),
            Err(IconFileError::NotAnImage)
        ));
    }

    #[test]
    fn refuses_an_image_over_the_size_limit() {
        let (_folder, path) = file("logo.png", &vec![0; MAX_ICON_BYTES + 1]);

        assert!(matches!(read_icon_file(&path), Err(IconFileError::TooBig)));
    }

    #[test]
    fn refuses_a_relative_path() {
        assert!(matches!(
            read_icon_file(Path::new("public/logo.png")),
            Err(IconFileError::NotAFile)
        ));
    }

    #[test]
    fn reports_a_file_that_does_not_exist() {
        let folder = tempfile::tempdir().unwrap();

        assert!(matches!(
            read_icon_file(&folder.path().join("logo.png")),
            Err(IconFileError::Read(_))
        ));
    }
}
