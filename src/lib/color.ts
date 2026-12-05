// Small, dependency-free colour helpers for the custom theme.
// Everything works in sRGB hex or HSL and stays inside 0-255 / 0-360.

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function parseHex(value: string | null | undefined): Rgb | null {
  if (!value) return null;
  const match = HEX.exec(value.trim());
  if (!match) return null;
  const digits = match[1];
  const expand = (start: number) => parseInt(digits.slice(start, start + 2), 16);
  if (digits.length === 3) {
    const r = parseInt(digits[0] + digits[0], 16);
    const g = parseInt(digits[1] + digits[1], 16);
    const b = parseInt(digits[2] + digits[2], 16);
    return { r, g, b };
  }
  return { r: expand(0), g: expand(2), b: expand(4) };
}

function channel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function toHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((c) => channel(c).toString(16).padStart(2, "0")).join("")}`;
}

export function rgba({ r, g, b }: Rgb, alpha: number): string {
  return `rgba(${channel(r)}, ${channel(g)}, ${channel(b)}, ${Math.max(0, Math.min(1, alpha))})`;
}

export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const ratio = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * ratio,
    g: a.g + (b.g - a.g) * ratio,
    b: a.b + (b.b - a.b) * ratio,
  };
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;
  if (delta !== 0) {
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    if (max === rn) h = ((gn - bn) / delta) % 6;
    else if (max === gn) h = (bn - rn) / delta + 2;
    else h = (rn - gn) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s, l };
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const light = Math.max(0, Math.min(1, l));
  if (sat === 0) {
    const value = light * 255;
    return { r: value, g: value, b: value };
  }
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const toChannel = (offset: number) => {
    let t = (hue / 360 + offset) % 1;
    if (t < 0) t += 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return {
    r: toChannel(1 / 3) * 255,
    g: toChannel(0) * 255,
    b: toChannel(-1 / 3) * 255,
  };
}

/** Move a colour up or down in perceived lightness by `points` (0-100 scale). */
export function shiftLightness(color: Rgb, points: number): Rgb {
  const hsl = rgbToHsl(color);
  return hslToRgb({ ...hsl, l: Math.max(0, Math.min(1, hsl.l + points / 100)) });
}

export function relativeLuminance({ r, g, b }: Rgb): number {
  const linear = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

export function isLight(color: Rgb): boolean {
  return relativeLuminance(color) > 0.45;
}

/**
 * Push `color` away from `background` until it reads comfortably, used for
 * accent text so a pale accent on a pale background stays legible.
 */
export function readableAccent(accent: Rgb, background: Rgb, minimum = 3.2): Rgb {
  const towardsBlack = relativeLuminance(background) > 0.45;
  let candidate = accent;
  for (let step = 0; step < 24; step += 1) {
    if (contrast(candidate, background) >= minimum) return candidate;
    candidate = shiftLightness(candidate, towardsBlack ? -4 : 4);
  }
  return towardsBlack ? { r: 17, g: 17, b: 17 } : { r: 245, g: 245, b: 245 };
}
