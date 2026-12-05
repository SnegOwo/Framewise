<script lang="ts">
  import { tick } from "svelte";
  import { convertFileSrc } from "@tauri-apps/api/core";
  import { open } from "@tauri-apps/plugin-dialog";
  import { api, errMessage } from "../api";
  import { boot, clearMediaPreview, loadBootstrap, previewMediaConfig, toast } from "../stores";
  import { appearanceSignal } from "../router";
  import { applyAppearance } from "../theme";
  import { formatBytes } from "../format";
  import { weighBackdrop, blurWarning, glassWarning, frameCapNote, type BackdropSize } from "../media";
  import { parseHex } from "../color";
  import type { Appearance, BackdropSlot, MediaConfig } from "../types";
  import Icon from "./Icon.svelte";
  import Segmented from "./Segmented.svelte";

  // Accents that stay readable on both light and dark backgrounds.
  const ACCENTS = [
    "#7dd3fc",
    "#22d3ee",
    "#a78bfa",
    "#f472b6",
    "#fb7185",
    "#fb923c",
    "#fbbf24",
    "#4ade80",
    "#a3e635",
    "#94a3b8",
  ];

  const BACKGROUNDS = [
    "#0a0a0a",
    "#101014",
    "#0f172a",
    "#141a1f",
    "#1a1410",
    "#fbfbfb",
    "#f4f4f5",
    "#eef2f7",
    "#f7f1ea",
    "#0b0f0c",
  ];

  const FIT_OPTIONS = [
    { value: "cover", label: "Fill" },
    { value: "contain", label: "Fit" },
  ];

  const MOTION_OPTIONS = [
    { value: "full", label: "Full" },
    { value: "balanced", label: "Balanced" },
    { value: "static", label: "Static" },
  ];

  const FRAME_OPTIONS = [
    { value: "0", label: "Unlimited" },
    { value: "60", label: "60" },
    { value: "30", label: "30" },
    { value: "24", label: "24" },
  ];

  const SLOTS: { slot: BackdropSlot; label: string; where: string }[] = [
    { slot: "main", label: "Main window", where: "the dashboard" },
    { slot: "mini", label: "Mini timer", where: "the mini timer" },
  ];

  // One click instead of four sliders that most people would rather not reason
  // about. The sliders below stay for anyone who wants to fine-tune.
  const PRESETS = [
    { value: "subtle", label: "Subtle", dim: 18, blur: 0, glass: 0, dither: 0 },
    { value: "balanced", label: "Balanced", dim: 45, blur: 4, glass: 6, dither: 18 },
    { value: "bold", label: "Bold", dim: 70, blur: 8, glass: 14, dither: 45 },
  ];
  const PRESET_OPTIONS = PRESETS.map((preset) => ({
    value: preset.value,
    label: preset.label,
  }));

  let settings = $derived($boot?.settings ?? null);
  let appearance = $derived(settings?.appearance ?? null);
  let busy = $state(false);

  let panelStart: HTMLElement | undefined = $state();
  let lastSignal = 0;

  // Arriving from the top-bar palette button: land on this panel, not the top
  // of a long settings page.
  $effect(() => {
    const signal = $appearanceSignal;
    if (signal === 0 || signal === lastSignal) return;
    lastSignal = signal;
    void tick().then(() => {
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      panelStart?.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "start",
      });
    });
  });

  let accentText = $state("");
  let bgText = $state("");
  let sizes = $state<Record<string, BackdropSize | null>>({});
  // While a slider is being dragged we show the live number; the backdrop
  // itself is re-rendered once the drag ends, so a drag is one write, not sixty.
  let draftDim = $state<Record<string, number>>({});
  let draftBlur = $state<Record<string, number>>({});
  let draftGlass = $state<Record<string, number>>({});
  let draftDither = $state<Record<string, number>>({});
  let draftShadow = $state<number | null>(null);
  const measured = new Set<string>();

  let hasVideo = $derived(
    appearance?.mediaMain.kind === "video" || appearance?.mediaMini.kind === "video",
  );
  let hasAnimatedImage = $derived(
    (appearance?.mediaMain.path !== null && appearance?.mediaMain.kind === "image") ||
      (appearance?.mediaMini.path !== null && appearance?.mediaMini.kind === "image"),
  );

  $effect(() => {
    accentText = appearance?.accentColor || "";
  });

  $effect(() => {
    bgText = appearance?.bgColor || "";
  });

  // Measure each backdrop once. Dimensions and byte size are what actually
  // predict decode cost, so the warning quotes them back.
  $effect(() => {
    const list: (MediaConfig | null | undefined)[] = [
      appearance?.mediaMain,
      appearance?.mediaMini,
    ];
    for (const config of list) {
      const path = config?.path;
      const kind = config?.kind;
      if (!path || !kind || measured.has(path)) continue;
      measured.add(path);
      void measure(kind, path).then((size) => {
        sizes = { ...sizes, [path]: size };
      });
    }
  });

  function measure(kind: string, path: string): Promise<BackdropSize | null> {
    return new Promise((resolve) => {
      const src = convertFileSrc(path);
      if (kind === "video") {
        const element = document.createElement("video");
        element.preload = "metadata";
        element.muted = true;
        element.onloadedmetadata = () => {
          resolve({ width: element.videoWidth, height: element.videoHeight });
          element.removeAttribute("src");
        };
        element.onerror = () => resolve(null);
        element.src = src;
        return;
      }
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => resolve(null);
      image.src = src;
    });
  }

  async function save(next: Appearance) {
    try {
      await api.updateAppearance(next);
      await loadBootstrap();
    } catch (cause) {
      toast(errMessage(cause), "error");
    }
  }

  function preview(next: Partial<Appearance>) {
    if (!appearance || !settings) return;
    applyAppearance({ ...appearance, ...next }, settings.theme);
  }

  function commit(next: Partial<Appearance>) {
    if (!appearance) return;
    void save({ ...appearance, ...next });
  }

  function mediaKey(slot: BackdropSlot): "mediaMain" | "mediaMini" {
    return slot === "main" ? "mediaMain" : "mediaMini";
  }

  function configFor(slot: BackdropSlot): MediaConfig | null {
    if (!appearance) return null;
    return slot === "main" ? appearance.mediaMain : appearance.mediaMini;
  }

  function patchMedia(slot: BackdropSlot, next: Partial<MediaConfig>) {
    if (!appearance) return;
    const key = mediaKey(slot);
    void save({ ...appearance, [key]: { ...appearance[key], ...next } });
  }

  /** Persist a slider value, then drop the live preview so the saved value rules. */
  async function commitMedia(slot: BackdropSlot, next: Partial<MediaConfig>) {
    if (!appearance) return;
    const key = mediaKey(slot);
    await save({ ...appearance, [key]: { ...appearance[key], ...next } });
    clearMediaPreview(slot);
  }

  async function choose(slot: BackdropSlot) {
    if (busy) return;
    try {
      const picked = await open({
        title: slot === "main" ? "Main window backdrop" : "Mini timer backdrop",
        multiple: false,
        directory: false,
        filters: [
          {
            name: "Images and video",
            extensions: [
              "png", "jpg", "jpeg", "webp", "gif", "avif", "bmp",
              "mp4", "webm", "m4v",
            ],
          },
          {
            name: "Image or GIF",
            extensions: ["png", "jpg", "jpeg", "webp", "gif", "avif", "bmp"],
          },
          { name: "Video", extensions: ["mp4", "webm", "m4v"] },
        ],
      });
      if (typeof picked !== "string") return;
      busy = true;
      await api.importMedia(slot, picked);
      measured.clear();
      await loadBootstrap();
      toast("Backdrop saved.", "success");
    } catch (cause) {
      toast(errMessage(cause), "error");
    } finally {
      busy = false;
    }
  }

  async function clear(slot: BackdropSlot) {
    if (busy) return;
    try {
      busy = true;
      await api.removeMedia(slot);
      measured.clear();
      await loadBootstrap();
    } catch (cause) {
      toast(errMessage(cause), "error");
    } finally {
      busy = false;
    }
  }

  function onAccentInput(event: Event) {
    const value = (event.currentTarget as HTMLInputElement).value;
    accentText = value;
    if (parseHex(value)) preview({ accentColor: value });
  }

  function onAccentCommit() {
    if (parseHex(accentText)) {
      commit({ accentColor: accentText });
    } else {
      accentText = appearance?.accentColor ?? "";
    }
  }

  function onBackgroundInput(event: Event) {
    const value = (event.currentTarget as HTMLInputElement).value;
    bgText = value;
    if (parseHex(value)) preview({ bgColor: value });
  }

  function onBackgroundCommit() {
    if (parseHex(bgText)) {
      commit({ bgColor: bgText });
    } else {
      bgText = appearance?.bgColor ?? "";
    }
  }

  function fileName(path: string): string {
    const parts = path.split(/[\\/]/);
    return parts[parts.length - 1] ?? path;
  }

  function dimValue(slot: BackdropSlot): number {
    return draftDim[slot] ?? configFor(slot)?.dim ?? 0;
  }

  function blurValue(slot: BackdropSlot): number {
    return draftBlur[slot] ?? configFor(slot)?.blur ?? 0;
  }

  function glassValue(slot: BackdropSlot): number {
    return draftGlass[slot] ?? configFor(slot)?.glass ?? 0;
  }

  function ditherValue(slot: BackdropSlot): number {
    return draftDither[slot] ?? configFor(slot)?.dither ?? 0;
  }

  function onDimInput(slot: BackdropSlot, event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    draftDim = { ...draftDim, [slot]: value };
    previewMediaConfig(slot, { dim: value });
  }

  function onBlurInput(slot: BackdropSlot, event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    draftBlur = { ...draftBlur, [slot]: value };
    previewMediaConfig(slot, { blur: value });
  }

  function onDimCommit(slot: BackdropSlot, event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    draftDim = { ...draftDim, [slot]: value };
    void commitMedia(slot, { dim: value });
  }

  function onBlurCommit(slot: BackdropSlot, event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    draftBlur = { ...draftBlur, [slot]: value };
    void commitMedia(slot, { blur: value });
  }

  function onGlassInput(slot: BackdropSlot, event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    draftGlass = { ...draftGlass, [slot]: value };
    previewMediaConfig(slot, { glass: value });
  }

  function onGlassCommit(slot: BackdropSlot, event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    draftGlass = { ...draftGlass, [slot]: value };
    void commitMedia(slot, { glass: value });
  }

  function onDitherInput(slot: BackdropSlot, event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    draftDither = { ...draftDither, [slot]: value };
    previewMediaConfig(slot, { dither: value });
  }

  function onDitherCommit(slot: BackdropSlot, event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    draftDither = { ...draftDither, [slot]: value };
    void commitMedia(slot, { dither: value });
  }

  function shadowValue(): number {
    return draftShadow ?? appearance?.elementShadow ?? 0;
  }

  function onShadowInput(event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    draftShadow = value;
    // Cheap enough to apply straight away: it is a handful of CSS variables.
    if (appearance && settings) {
      applyAppearance({ ...appearance, elementShadow: value }, settings.theme);
    }
  }

  function onShadowCommit(event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    draftShadow = value;
    commit({ elementShadow: value });
  }

  function presetFor(slot: BackdropSlot): string {
    const config = configFor(slot);
    if (!config) return "";
    const match = PRESETS.find(
      (preset) =>
        preset.dim === config.dim &&
        preset.blur === config.blur &&
        preset.glass === config.glass &&
        preset.dither === config.dither,
    );
    return match?.value ?? "";
  }

  function applyPreset(slot: BackdropSlot, value: string) {
    const preset = PRESETS.find((item) => item.value === value);
    if (!preset) return;
    patchMedia(slot, {
      dim: preset.dim,
      blur: preset.blur,
      glass: preset.glass,
      dither: preset.dither,
    });
    draftDim = { ...draftDim, [slot]: preset.dim };
    draftBlur = { ...draftBlur, [slot]: preset.blur };
    draftGlass = { ...draftGlass, [slot]: preset.glass };
    draftDither = { ...draftDither, [slot]: preset.dither };
    clearMediaPreview(slot);
  }
</script>

<section class="group" bind:this={panelStart}>
  <div class="setting-row">
    <div class="setting-text">
      <div class="setting-name">Custom colours</div>
      <div class="setting-help">
        Your own accent and background, layered over the theme above.
      </div>
    </div>
    <button
      class="toggle"
      class:on={appearance?.customColors}
      onclick={() => commit({ customColors: !appearance?.customColors })}
      aria-pressed={appearance?.customColors ?? false}
      aria-label="Use custom colours"
    >
      <span class="knob"></span>
    </button>
  </div>

  <div class="setting-row" class:disabled={!appearance?.customColors}>
    <div class="setting-text">
      <div class="setting-name">Accent</div>
      <div class="setting-help">Live time, progress and the heatmap.</div>
    </div>
    <div class="colour-controls">
      <div class="swatches">
        {#each ACCENTS as colour (colour)}
          <button
            class="swatch"
            class:active={appearance?.accentColor?.toLowerCase() === colour}
            style:--swatch={colour}
            onclick={() => commit({ accentColor: colour, customColors: true })}
            aria-label="Accent {colour}"
            title={colour}
          ></button>
        {/each}
      </div>
      <div class="colour-input">
        <input
          class="hex"
          type="text"
          value={accentText}
          oninput={onAccentInput}
          onchange={onAccentCommit}
          onblur={onAccentCommit}
          spellcheck="false"
          aria-label="Accent colour hex value"
        />
        <label class="picker" style:--swatch={appearance?.accentColor || "#7dd3fc"}>
          <input
            type="color"
            value={appearance?.accentColor || "#7dd3fc"}
            oninput={(event) => preview({ accentColor: (event.currentTarget as HTMLInputElement).value })}
            onchange={(event) => commit({ accentColor: (event.currentTarget as HTMLInputElement).value, customColors: true })}
            aria-label="Pick accent colour"
          />
        </label>
      </div>
    </div>
  </div>

  <div class="setting-row" class:disabled={!appearance?.customColors}>
    <div class="setting-text">
      <div class="setting-name">Background</div>
      <div class="setting-help">Surfaces, borders and text adapt to stay readable.</div>
    </div>
    <div class="colour-controls">
      <div class="swatches">
        {#each BACKGROUNDS as colour (colour)}
          <button
            class="swatch"
            class:active={appearance?.bgColor?.toLowerCase() === colour}
            style:--swatch={colour}
            onclick={() => commit({ bgColor: colour, customColors: true })}
            aria-label="Background {colour}"
            title={colour}
          ></button>
        {/each}
      </div>
      <div class="colour-input">
        <input
          class="hex"
          type="text"
          value={bgText}
          oninput={onBackgroundInput}
          onchange={onBackgroundCommit}
          onblur={onBackgroundCommit}
          spellcheck="false"
          aria-label="Background colour hex value"
        />
        <label class="picker" style:--swatch={appearance?.bgColor || "#0a0a0a"}>
          <input
            type="color"
            value={appearance?.bgColor || "#0a0a0a"}
            oninput={(event) => preview({ bgColor: (event.currentTarget as HTMLInputElement).value })}
            onchange={(event) => commit({ bgColor: (event.currentTarget as HTMLInputElement).value, customColors: true })}
            aria-label="Pick background colour"
          />
        </label>
      </div>
    </div>
  </div>

  <div class="setting-row" class:disabled={!appearance?.customColors}>
    <div class="setting-text">
      <div class="setting-name">Reset colours</div>
      <div class="setting-help">Back to the theme's own palette.</div>
    </div>
    <button
      class="btn btn-sm btn-ghost"
      onclick={() => commit({ accentColor: "", bgColor: "" })}
      disabled={!appearance?.accentColor && !appearance?.bgColor}
    >
      <Icon name="x" size={14} />
      Clear
    </button>
  </div>
</section>

<section class="group">
  <div class="eyebrow group-label">Elements</div>
  <div class="setting-note">
    How Framewise's own cards and panels sit against whatever is behind them.
  </div>

  <div class="setting-row">
    <div class="setting-text">
      <div class="setting-name">Drop shadow on elements</div>
      <div class="setting-help">
        Lifts cards and settings sections off the backdrop so they stay readable.
        Works with or without custom colours.
      </div>
    </div>
    <div class="slider">
      <input
        class="range"
        type="range"
        min="0"
        max="100"
        step="1"
        value={shadowValue()}
        oninput={onShadowInput}
        onchange={onShadowCommit}
        aria-label="Drop shadow strength on elements"
      />
      <span class="slider-value">{shadowValue()}%</span>
    </div>
  </div>
</section>

<section class="group">
  <div class="eyebrow group-label">Window backdrop</div>
  <div class="setting-note">
    A photo, GIF or video behind a window. Framewise keeps its own copy, so the
    backdrop survives the original being moved or deleted.
  </div>

  {#each SLOTS as target (target.slot)}
    {@const config = configFor(target.slot)}
    {@const size = config?.path ? (sizes[config.path] ?? null) : null}
    {@const verdict = config ? weighBackdrop(config, size) : null}
    {@const blurNote = config ? blurWarning(blurValue(target.slot)) : null}

    <div class="setting-row">
      <div class="setting-text">
        <div class="setting-name">{target.label}</div>
        {#if config?.path}
          <div class="setting-help">
            {fileName(config.path)} · {formatBytes(config.bytes)}{size
              ? ` · ${size.width}×${size.height}`
              : ""}
          </div>
        {:else}
          <div class="setting-help">None — {target.where} uses the theme background.</div>
        {/if}
      </div>
      <div class="backdrop-actions">
        <button class="btn btn-sm" onclick={() => void choose(target.slot)} disabled={busy}>
          <Icon name="folder" size={14} />
          {config?.path ? "Replace" : "Choose"}
        </button>
        {#if config?.path}
          <button
            class="btn btn-sm btn-ghost"
            onclick={() => void clear(target.slot)}
            disabled={busy}
            aria-label="Remove {target.label} backdrop"
          >
            <Icon name="trash" size={14} />
          </button>
        {/if}
      </div>
    </div>

    {#if config?.path}
      <div class="setting-row indent">
        <div class="setting-text">
          <div class="setting-name">Look</div>
          <div class="setting-help">
            One click sets dim, blur, glass and dithering together.
          </div>
        </div>
        <Segmented
          options={PRESET_OPTIONS}
          value={presetFor(target.slot)}
          onchange={(value) => applyPreset(target.slot, value)}
        />
      </div>

      <div class="setting-row indent">
        <div class="setting-text">
          <div class="setting-name">Framing</div>
        </div>
        <Segmented
          options={FIT_OPTIONS}
          value={config.fit}
          onchange={(value) => patchMedia(target.slot, { fit: value === "contain" ? "contain" : "cover" })}
        />
      </div>

      <div class="setting-row indent">
        <div class="setting-text">
          <div class="setting-name">Dim</div>
          <div class="setting-help">Fades the backdrop towards the background colour.</div>
        </div>
        <div class="slider">
          <input
            class="range"
            type="range"
            min="0"
            max="90"
            step="1"
            value={dimValue(target.slot)}
            oninput={(event) => onDimInput(target.slot, event)}
            onchange={(event) => onDimCommit(target.slot, event)}
            aria-label="{target.label} backdrop dim"
          />
          <span class="slider-value">{dimValue(target.slot)}%</span>
        </div>
      </div>

      <div class="setting-row indent">
        <div class="setting-text">
          <div class="setting-name">Blur</div>
          <div class="setting-help">Softens detail so the content stays in front.</div>
        </div>
        <div class="slider">
          <input
            class="range"
            type="range"
            min="0"
            max="24"
            step="1"
            value={blurValue(target.slot)}
            oninput={(event) => onBlurInput(target.slot, event)}
            onchange={(event) => onBlurCommit(target.slot, event)}
            aria-label="{target.label} backdrop blur"
          />
          <span class="slider-value">{blurValue(target.slot)}px</span>
        </div>
      </div>

      <div class="setting-row indent">
        <div class="setting-text">
          <div class="setting-name">Glass</div>
          <div class="setting-help">
            Frosts the backdrop and adds a highlight, like looking through
            frosted glass.
          </div>
        </div>
        <div class="slider">
          <input
            class="range"
            type="range"
            min="0"
            max="24"
            step="1"
            value={glassValue(target.slot)}
            oninput={(event) => onGlassInput(target.slot, event)}
            onchange={(event) => onGlassCommit(target.slot, event)}
            aria-label="{target.label} backdrop glass"
          />
          <span class="slider-value">{glassValue(target.slot)}px</span>
        </div>
      </div>

      <div class="setting-row indent">
        <div class="setting-text">
          <div class="setting-name">Dithering</div>
          <div class="setting-help">
            A fine grain over the backdrop for a printed, retro feel. Costs
            almost nothing.
          </div>
        </div>
        <div class="slider">
          <input
            class="range"
            type="range"
            min="0"
            max="100"
            step="1"
            value={ditherValue(target.slot)}
            oninput={(event) => onDitherInput(target.slot, event)}
            onchange={(event) => onDitherCommit(target.slot, event)}
            aria-label="{target.label} backdrop dithering"
          />
          <span class="slider-value">{ditherValue(target.slot)}%</span>
        </div>
      </div>

      {#if verdict}
        <div class="note {verdict.heaviness}">
          <strong>{verdict.headline}.</strong>
          {verdict.detail}
        </div>
      {/if}

      {#if blurNote}
        <div class="note moderate">{blurNote}</div>
      {/if}

      {#if glassWarning(glassValue(target.slot))}
        <div class="note moderate">{glassWarning(glassValue(target.slot))}</div>
      {/if}
    {/if}
  {/each}
</section>

<section class="group">
  <div class="eyebrow group-label">Motion and performance</div>
  <div class="setting-note">
    An animated backdrop is the only part of Framewise that can make a laptop
    work. These two settings decide how much it is allowed to.
  </div>

  <div class="setting-row">
    <div class="setting-text">
      <div class="setting-name">Motion</div>
      <div class="setting-help">
        Balanced stops the animation whenever Framewise is not in front. Static
        keeps one frame and never animates.
      </div>
    </div>
    <Segmented
      options={MOTION_OPTIONS}
      value={appearance?.mediaMotion ?? "balanced"}
      onchange={(value) =>
        commit({ mediaMotion: value === "full" ? "full" : value === "static" ? "static" : "balanced" })}
    />
  </div>

  <div class="setting-row">
    <div class="setting-text">
      <div class="setting-name">Frame limit</div>
      <div class="setting-help">
        {frameCapNote(hasVideo ? "video" : hasAnimatedImage ? "image" : null)}
      </div>
    </div>
    <Segmented
      options={FRAME_OPTIONS}
      value={String(appearance?.mediaMaxFps ?? 0)}
      onchange={(value) => commit({ mediaMaxFps: Number(value) })}
    />
  </div>

  <div class="limits">
    <span>Images up to 40 MB</span>
    <span>Video up to 300 MB</span>
    <span>Colours and files stay on this machine</span>
  </div>
</section>

<style>
  /* Leave room for the top bar when a deep link scrolls this panel into view. */
  .group {
    scroll-margin-top: 84px;
  }

  .colour-controls {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
  }

  .swatches {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 6px;
    max-width: 300px;
  }

  .swatch {
    width: 18px;
    height: 18px;
    padding: 0;
    border-radius: 999px;
    border: 1px solid var(--border-strong);
    background: var(--swatch);
    box-shadow: 0 0 0 0 transparent;
    transition:
      transform 160ms ease-out,
      box-shadow 160ms ease-out;
  }

  .swatch:hover {
    transform: scale(1.12);
  }

  .swatch.active {
    box-shadow: 0 0 0 2px var(--bg), 0 0 0 3.5px var(--accent);
  }

  .colour-input {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .hex {
    width: 92px;
    padding: 5px 8px;
    border-radius: var(--r-chip);
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--text);
    font-family: "JetBrains Mono Variable", ui-monospace, monospace;
    font-size: 12px;
    text-transform: lowercase;
  }

  .hex:focus-visible {
    outline: 2px solid var(--ring);
    outline-offset: 1px;
  }

  .picker {
    position: relative;
    width: 22px;
    height: 22px;
    border-radius: 6px;
    border: 1px solid var(--border-strong);
    background: var(--swatch);
    cursor: pointer;
    overflow: hidden;
  }

  .picker input {
    position: absolute;
    inset: -6px;
    width: calc(100% + 12px);
    height: calc(100% + 12px);
    opacity: 0;
    cursor: pointer;
  }

  .backdrop-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .slider {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .range {
    width: 148px;
    accent-color: var(--accent);
  }

  .slider-value {
    min-width: 40px;
    text-align: right;
    color: var(--muted);
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
  }

  .indent {
    padding-left: 14px;
    border-left: 1px solid var(--border-subtle);
  }

  .note {
    margin: 6px 0 14px;
    padding: 10px 12px;
    border-radius: var(--r-control);
    border: 1px solid var(--border-subtle);
    background: var(--surface);
    color: var(--muted);
    font-size: 12.5px;
    line-height: 1.55;
  }

  .note strong {
    color: var(--text);
    font-weight: 600;
  }

  .note.heavy {
    border-color: color-mix(in srgb, var(--warn) 34%, transparent);
    background: color-mix(in srgb, var(--warn) 8%, transparent);
  }

  .note.heavy strong {
    color: var(--warn);
  }

  .limits {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    margin-top: 12px;
    color: var(--muted-2);
    font-size: 11.5px;
  }
</style>
