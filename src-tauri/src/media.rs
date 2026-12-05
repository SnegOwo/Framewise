//! User-chosen backdrop media.
//!
//! Every file a user picks is copied into `<data>/media` first. That keeps
//! portable folders self-contained, survives the original being moved or
//! deleted, and lets the webview asset protocol be scoped to exactly one
//! directory instead of the whole disk.

use std::path::{Path, PathBuf};

use anyhow::{anyhow, Context, Result};

/// Backdrops are decoration, not content. Keep them small enough that the
/// webview never has to fight for memory on a modest machine.
pub const MAX_IMAGE_BYTES: u64 = 40 * 1024 * 1024;
/// A 1080p clip of a few seconds sits comfortably under this.
pub const MAX_VIDEO_BYTES: u64 = 300 * 1024 * 1024;

pub const IMAGE_EXTENSIONS: &[&str] = &[
    "png", "jpg", "jpeg", "webp", "gif", "avif", "bmp",
];
pub const VIDEO_EXTENSIONS: &[&str] = &["mp4", "webm", "m4v"];

/// The two windows that can carry a backdrop.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Slot {
    Main,
    Mini,
}

impl Slot {
    pub fn parse(value: &str) -> Option<Self> {
        match value.trim() {
            "main" => Some(Self::Main),
            "mini" => Some(Self::Mini),
            _ => None,
        }
    }

    pub fn key(self) -> &'static str {
        match self {
            Self::Main => "main",
            Self::Mini => "mini",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MediaKind {
    Image,
    Video,
}

impl MediaKind {
    pub fn parse(value: &str) -> Option<Self> {
        match value.trim() {
            "image" => Some(Self::Image),
            "video" => Some(Self::Video),
            _ => None,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Image => "image",
            Self::Video => "video",
        }
    }

    pub fn size_limit(self) -> u64 {
        match self {
            Self::Image => MAX_IMAGE_BYTES,
            Self::Video => MAX_VIDEO_BYTES,
        }
    }
}

pub fn media_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("media")
}

fn extension_of(path: &Path) -> Option<String> {
    path.extension()
        .map(|ext| ext.to_string_lossy().to_lowercase())
}

pub fn kind_for_extension(extension: &str) -> Option<MediaKind> {
    let extension = extension.trim_start_matches('.').to_lowercase();
    if IMAGE_EXTENSIONS.contains(&extension.as_str()) {
        Some(MediaKind::Image)
    } else if VIDEO_EXTENSIONS.contains(&extension.as_str()) {
        Some(MediaKind::Video)
    } else {
        None
    }
}

pub fn kind_for_path(path: &Path) -> Option<MediaKind> {
    extension_of(path).and_then(|extension| kind_for_extension(&extension))
}

pub fn format_bytes(bytes: u64) -> String {
    const MB: f64 = 1024.0 * 1024.0;
    let value = bytes as f64;
    if value >= MB {
        format!("{:.1} MB", value / MB)
    } else {
        format!("{:.0} KB", value / 1024.0)
    }
}

/// Reject anything the webview cannot render, and anything big enough to make
/// the whole app feel tired. The message is shown to the user as-is.
pub fn validate(path: &Path, bytes: u64) -> Result<MediaKind> {
    let kind = kind_for_path(path).ok_or_else(|| {
        anyhow!(
            "Unsupported file. Use an image ({}), or a video ({}).",
            IMAGE_EXTENSIONS.join(", "),
            VIDEO_EXTENSIONS.join(", ")
        )
    })?;
    let limit = kind.size_limit();
    if bytes > limit {
        return Err(anyhow!(
            "That file is {}. Framewise keeps {} backdrops under {} so the app stays light.",
            format_bytes(bytes),
            kind.as_str(),
            format_bytes(limit)
        ));
    }
    if bytes == 0 {
        return Err(anyhow!("That file is empty."));
    }
    Ok(kind)
}

#[derive(Debug, Clone)]
pub struct ImportedMedia {
    pub kind: MediaKind,
    pub path: PathBuf,
}

/// Copy the chosen file into the media folder under a fresh name.
///
/// `revision` is the per-slot counter the caller has already stored. Because
/// the file name changes on every import, the webview can never serve a stale
/// cached copy of the previous backdrop.
pub fn import(
    data_dir: &Path,
    slot: Slot,
    source: &Path,
    revision: u32,
) -> Result<ImportedMedia> {
    let metadata = std::fs::metadata(source).context("reading the chosen file")?;
    if !metadata.is_file() {
        return Err(anyhow!("That path is not a file."));
    }
    let kind = validate(source, metadata.len())?;

    let directory = media_dir(data_dir);
    std::fs::create_dir_all(&directory).context("creating the media folder")?;

    let extension = extension_of(source).unwrap_or_else(|| "bin".into());
    let file_name = format!("{}-{revision}.{extension}", slot.key());
    let destination = directory.join(file_name);

    // Unique name, so a failed copy can never destroy the current backdrop.
    std::fs::copy(source, &destination).context("copying the file into Framewise")?;

    prune(&directory, slot, Some(&destination))?;

    Ok(ImportedMedia {
        kind,
        path: destination,
    })
}

/// Remove every stored backdrop for a slot.
pub fn remove(data_dir: &Path, slot: Slot) -> Result<()> {
    let directory = media_dir(data_dir);
    if !directory.exists() {
        return Ok(());
    }
    prune(&directory, slot, None)
}

/// Delete `{slot}-*` files, keeping `keep` when it belongs to the slot.
fn prune(directory: &Path, slot: Slot, keep: Option<&Path>) -> Result<()> {
    let prefix = format!("{}-", slot.key());
    let keep = keep.map(|path| path.file_name().map(|name| name.to_os_string()));
    let keep = keep.flatten();

    for entry in std::fs::read_dir(directory)? {
        let entry = entry?;
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name() else {
            continue;
        };
        let name = name.to_string_lossy();
        if !name.starts_with(&prefix) {
            continue;
        }
        if let Some(keep) = &keep {
            if name.as_ref() == keep.to_string_lossy() {
                continue;
            }
        }
        let _ = std::fs::remove_file(&path);
    }
    Ok(())
}

/// Absolute path of the stored backdrop for a slot, when the file still exists.
pub fn stored_path(data_dir: &Path, slot: Slot, file_name: &str) -> Option<PathBuf> {
    let file_name = file_name.trim();
    if file_name.is_empty() {
        return None;
    }
    // Only this slot's own files, and never a path that escapes the folder.
    if file_name.contains('/') || file_name.contains('\\') || file_name.contains("..") {
        return None;
    }
    if !file_name.starts_with(&format!("{}-", slot.key())) {
        return None;
    }
    let path = media_dir(data_dir).join(file_name);
    if path.is_file() {
        Some(path)
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "framewise-media-test-{tag}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        ));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn recognises_images_and_videos() {
        assert_eq!(kind_for_extension("gif"), Some(MediaKind::Image));
        assert_eq!(kind_for_extension(".PNG"), Some(MediaKind::Image));
        assert_eq!(kind_for_extension("mp4"), Some(MediaKind::Video));
        assert_eq!(kind_for_extension("webm"), Some(MediaKind::Video));
        assert_eq!(kind_for_extension("exe"), None);
        assert_eq!(kind_for_extension(""), None);
    }

    #[test]
    fn rejects_unsupported_and_oversized_files() {
        let png = Path::new("backdrop.png");
        assert_eq!(validate(png, 1024).unwrap(), MediaKind::Image);
        assert!(validate(Path::new("installer.exe"), 1024).is_err());
        assert!(validate(Path::new("x.gif"), 0).is_err());
        assert!(validate(png, MAX_IMAGE_BYTES + 1).is_err());
        assert!(validate(Path::new("clip.mp4"), MAX_IMAGE_BYTES + 1).is_ok());
        assert!(validate(Path::new("clip.mp4"), MAX_VIDEO_BYTES + 1).is_err());
    }

    #[test]
    fn sizes_read_like_a_person_wrote_them() {
        assert_eq!(format_bytes(2048), "2 KB");
        assert_eq!(format_bytes(5 * 1024 * 1024), "5.0 MB");
    }

    #[test]
    fn importing_replaces_the_previous_backdrop_and_keeps_the_other_slot() {
        let dir = temp_dir("import");
        let source = dir.join("wallpaper.gif");
        std::fs::write(&source, b"gif-bytes").unwrap();
        let other = dir.join("mini.png");
        std::fs::write(&other, b"png-bytes").unwrap();
        let data_dir = dir.join("data");

        let mini = import(&data_dir, Slot::Mini, &other, 1).unwrap();
        let first = import(&data_dir, Slot::Main, &source, 1).unwrap();
        assert!(first.path.is_file());
        assert_eq!(first.kind, MediaKind::Image);

        let second = import(&data_dir, Slot::Main, &source, 2).unwrap();
        assert!(!first.path.exists(), "old main backdrop is pruned");
        assert!(second.path.is_file());
        assert!(mini.path.is_file(), "the other slot is untouched");

        let stored = std::fs::read_dir(media_dir(&data_dir)).unwrap().count();
        assert_eq!(stored, 2);

        remove(&data_dir, Slot::Main).unwrap();
        assert!(!second.path.exists());
        assert!(mini.path.is_file());

        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn stored_paths_never_escape_the_media_folder() {
        let dir = temp_dir("escape");
        let data_dir = dir.join("data");
        std::fs::create_dir_all(media_dir(&data_dir)).unwrap();
        std::fs::write(media_dir(&data_dir).join("main-1.gif"), b"x").unwrap();

        assert!(stored_path(&data_dir, Slot::Main, "main-1.gif").is_some());
        assert!(stored_path(&data_dir, Slot::Main, "main-2.gif").is_none());
        assert!(stored_path(&data_dir, Slot::Main, "").is_none());
        assert!(stored_path(&data_dir, Slot::Main, "../secret.txt").is_none());
        assert!(stored_path(&data_dir, Slot::Main, "sub/main-1.gif").is_none());
        // One window can never resolve the other window's file.
        assert!(stored_path(&data_dir, Slot::Mini, "main-1.gif").is_none());

        std::fs::remove_dir_all(&dir).ok();
    }
}
