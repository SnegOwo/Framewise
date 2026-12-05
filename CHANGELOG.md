# Changelog

All notable changes to Framewise are documented here.
This project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.1] - 2026-12-05

### Changed

- **Rotated the update signing key.** The private key for 1.0.x and 1.1.0 was
  lost, so those builds can no longer verify an update package. Install 1.1.1
  once by hand; in-app updates work normally from this version onward.

### Notes

- Everything else is identical to 1.1.0: custom colours, per-window backdrops,
  the backdrop effects and the appearance panel.

## [1.1.0] - 2026-12-05

### Added

- **Custom colours.** Choose your own accent and background. The neutral ramp —
  surfaces, borders, text, muted text — is derived from the background you pick,
  so contrast holds whether you are in light or dark mode, and the heatmap
  follows the accent. Clearing either one falls straight back to the theme.
- **Window backdrops.** An image, GIF or video behind the main window, and a
  separate one for the mini timer. Each has its own framing (fill/fit).
- **Backdrop effects.** Dim, Blur, Glass (frosted overlay with a highlight) and
  Dithering, each with its own strength. Dim fades towards your background
  colour rather than black, so text keeps its contrast in both themes.
- **Drop shadow on elements.** Lifts cards and settings sections off a busy
  backdrop. Works with or without custom colours.
- **Look presets.** Subtle, Balanced and Bold set dim, blur, glass and dithering
  in one click, for people who would rather not tune four sliders.
- **Live preview.** Every slider updates the window as you drag it; the value is
  written once, when you let go.
- **Palette shortcut.** With a custom theme active, the top-bar theme button
  becomes a palette icon that jumps straight to the appearance settings.

### Changed

- The top bar dissolves into a backdrop instead of ending on a hard edge. This
  also removes its blur, which was re-compositing the whole window every frame.
- Settings sections sit on a surface whenever a backdrop is behind them, so
  long help text stays readable.

### Fixed

- A transparent 1px border still painted a visible seam above the content when a
  backdrop was active, because it revealed the page background rather than the
  backdrop.
- Panels disappeared when the drop-shadow slider was set to 0.

### Performance

- Backdrop decoding stops entirely when the window loses focus or is hidden
  (the default, `Balanced` motion).
- Animated GIF and WebP backdrops can be capped to 60, 30 or 24 fps. The frames
  we skip are never decoded.
- Backdrops are checked against a size limit (40 MB images, 300 MB video) and
  weighed by real file size and resolution, with a plain-language warning.
- Dithering is a static 2px tile and the top fade reuses the compositor cache;
  neither costs per-frame work.

### Security

- Backdrop files are copied into Framewise's own data folder, and the webview's
  asset-protocol scope is granted to that single directory, so no other file on
  disk becomes readable from the UI.
- No new network access. The offline audit still passes.

[Unreleased]: https://github.com/SnegOwo/Framewise/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/SnegOwo/Framewise/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/SnegOwo/Framewise/compare/v1.0.5...v1.1.0
