import {
  parseHex,
  mix,
  rgba,
  shiftLightness,
  readableAccent,
  isLight,
  toHex,
  type Rgb,
} from "./color";
import type { Appearance } from "./types";

export type ThemeSetting = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { ready: Promise<void> };
};

export function resolveTheme(setting: ThemeSetting): ResolvedTheme {
  if (setting === "system") {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return setting;
}

export function applyTheme(setting: ThemeSetting, animate = true) {
  const resolved = resolveTheme(setting);
  const root = document.documentElement;

  const commit = () => {
    root.classList.toggle("dark", resolved === "dark");
    root.dataset.theme = resolved;
    root.dataset.themeSetting = setting;
    try {
      localStorage.setItem("framewise-theme", setting);
    } catch {
      // ignore
    }
  };

  let reduced = false;
  try {
    reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    // ignore
  }

  const doc = document as ViewTransitionDocument;
  if (animate && !reduced && typeof doc.startViewTransition === "function") {
    try {
      const transition = doc.startViewTransition(commit);
      transition.ready
        .then(() => {
          const keyframes = {
            clipPath: ["circle(0% at 100% 0%)", "circle(150% at 100% 0%)"],
          };
          const options = {
            duration: 560,
            easing: "cubic-bezier(0.4, 0, 0.2, 1)",
            pseudoElement: "::view-transition-new(root)",
          };
          root.animate(keyframes, options as unknown as KeyframeAnimationOptions);
        })
        .catch(() => {
          // The theme is already committed even if the reveal is interrupted.
        });
      return;
    } catch {
      // Fall through to an instant switch on browsers without support.
    }
  }

  commit();
}

export function watchSystemTheme(): () => void {
  const media = window.matchMedia("(prefers-color-scheme: light)");
  const handler = () => {
    let setting: ThemeSetting = "dark";
    try {
      setting = (localStorage.getItem("framewise-theme") as ThemeSetting) || "dark";
    } catch {
      // ignore
    }
    if (setting === "system") applyTheme("system");
  };
  media.addEventListener("change", handler);
  return () => media.removeEventListener("change", handler);
}

/* ------------------------------------------------------------------ */
/* Custom colours                                                      */
/* ------------------------------------------------------------------ */

/** Every token a custom palette may replace. Cleared before each apply so a
 *  removed colour falls straight back to the theme stylesheet. */
const CUSTOM_PROPERTIES = [
  "--accent",
  "--accent-hover",
  "--accent-text",
  "--accent-soft",
  "--accent-line",
  "--ring",
  "--bg",
  "--surface",
  "--surface-2",
  "--surface-3",
  "--surface-4",
  "--border",
  "--border-strong",
  "--border-subtle",
  "--guide",
  "--text",
  "--muted",
  "--muted-2",
  "--primary-bg",
  "--primary-fg",
  "--heat-0",
  "--heat-1",
  "--heat-2",
  "--heat-3",
  "--heat-4",
  "--overlay",
  "--shadow-soft",
  "--element-shadow",
];

function themeBackground(theme: ResolvedTheme): Rgb {
  return theme === "dark" ? { r: 10, g: 10, b: 10 } : { r: 251, g: 251, b: 251 };
}

/**
 * Paint a user's accent and background over the active theme.
 *
 * Text, borders and surfaces are derived from the chosen background rather than
 * from the theme, so a light background picked while the app is in dark mode
 * still gets dark text instead of washing out.
 */
export function applyAppearance(appearance: Appearance, theme: ThemeSetting) {
  const root = document.documentElement;
  for (const property of CUSTOM_PROPERTIES) {
    root.style.removeProperty(property);
  }

  // The panel shadow is independent of the colour palette: it is what keeps
  // cards readable over a busy backdrop, and it works without custom colours.
  const shadow = Math.max(0, Math.min(100, appearance.elementShadow ?? 0));
  if (shadow > 0) {
    const offset = 2 + shadow * 0.12;
    const blur = 10 + shadow * 0.34;
    const alpha = 0.1 + shadow * 0.0026;
    root.style.setProperty(
      "--element-shadow",
      `0 ${offset.toFixed(1)}px ${blur.toFixed(1)}px rgba(0, 0, 0, ${alpha.toFixed(3)})`,
    );
  }
  root.classList.toggle("surfaces-lifted", shadow > 0);

  if (!appearance.customColors) return;

  const resolved = resolveTheme(theme);
  const dark = resolved === "dark";
  const accent = parseHex(appearance.accentColor);
  const background = parseHex(appearance.bgColor);
  const base = background ?? themeBackground(resolved);

  if (background) {
    const light = isLight(background);
    const direction = light ? -1 : 1;
    const step = (points: number) => toHex(shiftLightness(background, points * direction));
    const ink = light ? { r: 17, g: 17, b: 17 } : { r: 237, g: 237, b: 237 };
    const inkSoft = mix(background, ink, 0.62);
    const inkSofter = mix(background, ink, 0.45);
    const lineBase = light ? { r: 0, g: 0, b: 0 } : { r: 255, g: 255, b: 255 };

    root.style.setProperty("--bg", toHex(background));
    root.style.setProperty("--surface", step(3.4));
    root.style.setProperty(
      "--surface-2",
      light ? toHex(mix(background, { r: 255, g: 255, b: 255 }, 0.75)) : step(3.4),
    );
    root.style.setProperty("--surface-3", step(8));
    root.style.setProperty("--surface-4", step(13));
    root.style.setProperty("--border", rgba(lineBase, light ? 0.09 : 0.08));
    root.style.setProperty("--border-strong", rgba(lineBase, light ? 0.18 : 0.16));
    root.style.setProperty("--border-subtle", rgba(lineBase, light ? 0.06 : 0.05));
    root.style.setProperty("--guide", rgba(lineBase, light ? 0.08 : 0.09));
    root.style.setProperty("--text", toHex(ink));
    root.style.setProperty("--muted", toHex(inkSoft));
    root.style.setProperty("--muted-2", toHex(inkSofter));
    root.style.setProperty("--primary-bg", toHex(ink));
    root.style.setProperty("--primary-fg", toHex(background));
    root.style.setProperty("--overlay", rgba(ink, 0.35));
    root.style.setProperty("--shadow-soft", rgba(lineBase, 0.03));
  }

  if (accent) {
    const hover = toHex(shiftLightness(accent, dark ? 5 : -5));
    const text = toHex(readableAccent(accent, base));
    root.style.setProperty("--accent", toHex(accent));
    root.style.setProperty("--accent-hover", hover);
    root.style.setProperty("--accent-text", text);
    root.style.setProperty("--accent-soft", rgba(accent, 0.12));
    root.style.setProperty("--accent-line", rgba(accent, 0.4));
    root.style.setProperty("--ring", rgba(accent, 0.5));

    // The heatmap follows the accent so the whole app feels like one palette.
    root.style.setProperty("--heat-0", toHex(mix(base, accent, 0.06)));
    root.style.setProperty("--heat-1", toHex(mix(base, accent, 0.28)));
    root.style.setProperty("--heat-2", toHex(mix(base, accent, 0.52)));
    root.style.setProperty("--heat-3", toHex(mix(base, accent, 0.76)));
    root.style.setProperty("--heat-4", toHex(accent));
  }
}

