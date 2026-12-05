//! Appearance settings: custom colours, backdrop choices and the motion
//! knobs that keep an animated background from costing more than it gives.

/// Overlay darkness, in percent.
pub const MAX_DIM: u32 = 90;
/// Blur radius in CSS pixels. Blur is a per-frame GPU cost, so it stays modest.
pub const MAX_BLUR: u32 = 24;
/// Frosted-glass radius in CSS pixels. This one re-composites every frame, so
/// it is capped lower than plain blur.
pub const MAX_GLASS: u32 = 24;
/// Dither is a static tiled pattern, so it can be strong without costing much.
pub const MAX_DITHER: u32 = 100;
/// Drop-shadow strength for the app's panels. Purely a paint cost.
pub const MAX_SHADOW: u32 = 100;
/// Frame caps offered for animated images. 0 means "let it run at its own rate".
pub const FRAME_CAPS: &[u32] = &[0, 24, 30, 60];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Motion {
    /// Play whenever the window is on screen.
    Full,
    /// Play only while the window is focused and visible. The default.
    Balanced,
    /// Show a single frame and never animate.
    Static,
}

impl Motion {
    pub fn parse(value: &str) -> Self {
        match value.trim() {
            "full" => Self::Full,
            "static" => Self::Static,
            _ => Self::Balanced,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Full => "full",
            Self::Balanced => "balanced",
            Self::Static => "static",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Fit {
    Cover,
    Contain,
}

impl Fit {
    pub fn parse(value: &str) -> Self {
        match value.trim() {
            "contain" => Self::Contain,
            _ => Self::Cover,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Cover => "cover",
            Self::Contain => "contain",
        }
    }
}

/// Accept `#abc`, `#aabbcc`, `abc`, `aabbcc` and return a stable `#rrggbb`.
pub fn normalize_hex(value: &str) -> Option<String> {
    let trimmed = value.trim().trim_start_matches('#');
    if trimmed.is_empty() || !trimmed.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    match trimmed.len() {
        3 => {
            let mut out = String::with_capacity(7);
            out.push('#');
            for c in trimmed.chars() {
                out.push(c.to_ascii_lowercase());
                out.push(c.to_ascii_lowercase());
            }
            Some(out)
        }
        6 => Some(format!("#{}", trimmed.to_ascii_lowercase())),
        _ => None,
    }
}

pub fn clamp_dim(value: u32) -> u32 {
    value.min(MAX_DIM)
}

pub fn clamp_blur(value: u32) -> u32 {
    value.min(MAX_BLUR)
}

pub fn clamp_glass(value: u32) -> u32 {
    value.min(MAX_GLASS)
}

pub fn clamp_dither(value: u32) -> u32 {
    value.min(MAX_DITHER)
}

pub fn clamp_shadow(value: u32) -> u32 {
    value.min(MAX_SHADOW)
}

/// Snap to the nearest offered cap so a tampered settings row cannot ask for 500 fps.
pub fn clamp_frame_cap(value: u32) -> u32 {
    if FRAME_CAPS.contains(&value) {
        return value;
    }
    FRAME_CAPS
        .iter()
        .copied()
        .min_by_key(|cap| cap.abs_diff(value))
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hex_values_normalise_to_one_shape() {
        assert_eq!(normalize_hex("#7DD3FC").as_deref(), Some("#7dd3fc"));
        assert_eq!(normalize_hex("7dd3fc").as_deref(), Some("#7dd3fc"));
        assert_eq!(normalize_hex("#ABC").as_deref(), Some("#aabbcc"));
        assert_eq!(normalize_hex("  #000  ").as_deref(), Some("#000000"));
    }

    #[test]
    fn hex_rejects_junk() {
        for bad in ["", "#", "red", "#12345", "#1234567", "#gggggg", "rgb(1,2,3)"] {
            assert_eq!(normalize_hex(bad), None, "{bad} should not parse");
        }
    }

    #[test]
    fn motion_and_fit_parse_with_safe_defaults() {
        assert_eq!(Motion::parse("full"), Motion::Full);
        assert_eq!(Motion::parse("static"), Motion::Static);
        assert_eq!(Motion::parse("balanced"), Motion::Balanced);
        assert_eq!(Motion::parse("nonsense"), Motion::Balanced);
        assert_eq!(Fit::parse("contain"), Fit::Contain);
        assert_eq!(Fit::parse(""), Fit::Cover);
    }

    #[test]
    fn numeric_limits_are_clamped() {
        assert_eq!(clamp_dim(50), 50);
        assert_eq!(clamp_dim(900), MAX_DIM);
        assert_eq!(clamp_blur(8), 8);
        assert_eq!(clamp_blur(999), MAX_BLUR);
        assert_eq!(clamp_glass(6), 6);
        assert_eq!(clamp_glass(999), MAX_GLASS);
        assert_eq!(clamp_dither(45), 45);
        assert_eq!(clamp_dither(999), MAX_DITHER);
        assert_eq!(clamp_shadow(30), 30);
        assert_eq!(clamp_shadow(999), MAX_SHADOW);
        assert_eq!(clamp_frame_cap(30), 30);
        assert_eq!(clamp_frame_cap(0), 0);
        assert_eq!(clamp_frame_cap(29), 30);
        assert_eq!(clamp_frame_cap(500), 60);
    }
}
