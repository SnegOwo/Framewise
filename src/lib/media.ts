// Judging how expensive a backdrop is, in plain words.
//
// The numbers are deliberately conservative. A 4K video behind the whole app is
// a real decode every frame; a 3 MB looping GIF is not. The panel uses these to
// tell someone *why* their machine is warm rather than just refusing the file.

import type { MediaConfig } from "./types";
import { formatBytes } from "./format";

export interface BackdropSize {
  width: number;
  height: number;
}

export type Heaviness = "light" | "moderate" | "heavy";

export interface BackdropVerdict {
  heaviness: Heaviness;
  headline: string;
  detail: string;
}

const MODERATE_PIXELS = 1920 * 1080;
const HEAVY_PIXELS = 2560 * 1440;

function pixels(size: BackdropSize | null): number {
  if (!size || size.width <= 0 || size.height <= 0) return 0;
  return size.width * size.height;
}

/**
 * Weigh one backdrop. `size` is optional because a video's dimensions are only
 * known once the element has loaded metadata.
 */
export function weighBackdrop(
  config: MediaConfig | null | undefined,
  size: BackdropSize | null,
): BackdropVerdict | null {
  if (!config?.path) return null;
  const bytes = config.bytes ?? 0;
  const area = pixels(size);
  const isVideo = config.kind === "video";

  const moderateBytes = (isVideo ? 25 : 5) * 1024 * 1024;
  const heavyBytes = (isVideo ? 60 : 12) * 1024 * 1024;
  const label = isVideo ? "video" : "image";

  const heavy = bytes > heavyBytes || area > HEAVY_PIXELS;
  const moderate = bytes > moderateBytes || area > MODERATE_PIXELS;

  if (heavy) {
    return {
      heaviness: "heavy",
      headline: "This one is heavy",
      detail: isVideo
        ? `${formatBytes(bytes)}${size ? ` at ${size.width}×${size.height}` : ""} decodes every frame. On a laptop that shows up as battery and fan noise. A shorter, smaller clip — or the Static motion setting — keeps the look without the cost.`
        : `${formatBytes(bytes)}${size ? ` at ${size.width}×${size.height}` : ""}. Framewise re-decodes it to animate, so a smaller frame size keeps it light. Static freezes it to a single frame.`,
    };
  }

  if (moderate) {
    return {
      heaviness: "moderate",
      headline: "Comfortable, with a caveat",
      detail: isVideo
        ? `${formatBytes(bytes)}${size ? ` at ${size.width}×${size.height}` : ""}. Fine on most machines; Balanced motion stops it whenever Framewise is not in front.`
        : `${formatBytes(bytes)}${size ? ` at ${size.width}×${size.height}` : ""}. Capping the frame rate keeps it nearly free.`,
    };
  }

  return {
    heaviness: "light",
    headline: "Light enough to forget about",
    detail: `${formatBytes(bytes)}${size ? ` at ${size.width}×${size.height}` : ""}. This ${label} will not be what warms your machine.`,
  };
}

/** Blur is charged per frame, so it gets its own gentle warning. */
export function blurWarning(blur: number): string | null {
  if (blur > 12) {
    return "Heavy blur on a moving backdrop is re-computed every frame. Under 8 px looks nearly the same for far less work.";
  }
  return null;
}

/** Glass re-composites the whole window, so the cap is tighter than blur's. */
export function glassWarning(glass: number): string | null {
  if (glass > 8) {
    return "Glass re-blurs the entire window on every frame — the most expensive effect here. Under 8 px reads almost identically, especially over video.";
  }
  return null;
}

/** What the frame cap actually applies to, said plainly. */
export function frameCapNote(kind: MediaConfig["kind"] | null): string {
  if (kind === "video") {
    return "Frame caps apply to animated images. For video, a smaller file is the real saving — the cap will not slow it down.";
  }
  return "Only animated images (GIF, WebP) are affected. A still image never animates.";
}
