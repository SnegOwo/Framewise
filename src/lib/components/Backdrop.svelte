<script lang="ts">
  import { convertFileSrc } from "@tauri-apps/api/core";
  import AnimatedImage from "./AnimatedImage.svelte";
  import type { MediaConfig, MediaMotion } from "../types";

  // A user-chosen image, GIF or video behind a window.
  //
  // Notes on cost, because this is the one part of Framewise that can actually
  // make a laptop warm:
  //  - `balanced` stops all decoding the moment the window loses focus or is
  //    hidden. That is the single biggest saving and it is the default.
  //  - `static` shows one frame and never animates at all.
  //  - my FPS cap only applies to animated images, where we own the decoder.
  //    Native <video> decoding is driven by the codec, so for video the honest
  //    lever is a smaller file, which the panel warns about.
  let {
    config,
    motion = "balanced",
    maxFps = 0,
    scrim = true,
  }: {
    config: MediaConfig | null | undefined;
    motion?: MediaMotion;
    maxFps?: number;
    scrim?: boolean;
  } = $props();

  let video: HTMLVideoElement | undefined = $state();
  let focused = $state(true);

  let src = $derived(
    config?.path ? convertFileSrc(config.path) : null,
  );
  let extension = $derived(
    (config?.path ?? "").split(".").pop()?.toLowerCase() ?? "",
  );
  let isVideo = $derived(config?.kind === "video");
  let isAnimatedImage = $derived(
    !isVideo && (extension === "gif" || extension === "webp"),
  );
  // Only take over decoding when there is a reason to: a cap or a frozen mode.
  let needsControl = $derived(
    isAnimatedImage && (maxFps > 0 || motion !== "full"),
  );
  let playing = $derived(
    motion === "full" ? true : motion === "static" ? false : focused,
  );
  let dim = $derived(Math.max(0, Math.min(90, config?.dim ?? 0)));
  let blur = $derived(Math.max(0, Math.min(24, config?.blur ?? 0)));
  let glass = $derived(Math.max(0, Math.min(24, config?.glass ?? 0)));
  let dither = $derived(Math.max(0, Math.min(100, config?.dither ?? 0)));

  $effect(() => {
    const update = () => {
      focused = document.visibilityState === "visible" && document.hasFocus();
    };
    update();
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
    };
  });

  $effect(() => {
    const element = video;
    if (!element) return;
    // `playing` covers focus in balanced mode and the frozen static mode.
    if (playing) {
      void element.play().catch(() => {
        // Autoplay can be refused; the poster frame stays, which is fine.
      });
    } else {
      element.pause();
      if (motion === "static" && element.currentTime > 0.01) {
        element.currentTime = 0;
      }
    }
  });
</script>

{#if src}
  <div
    class="backdrop"
    class:contain={config?.fit === "contain"}
    aria-hidden="true"
  >
    {#if isVideo}
      <video
        bind:this={video}
        class="layer"
        class:contain={config?.fit === "contain"}
        style:filter={blur ? `blur(${blur}px)` : undefined}
        style:transform={blur ? "scale(1.04)" : undefined}
        src={src}
        muted
        loop
        playsinline
        preload={motion === "static" ? "metadata" : "auto"}
      ></video>
    {:else if needsControl}
      <AnimatedImage
        {src}
        {maxFps}
        {playing}
        fit={config?.fit ?? "cover"}
        {blur}
      />
    {:else}
      <img
        class="layer"
        class:contain={config?.fit === "contain"}
        style:filter={blur ? `blur(${blur}px)` : undefined}
        style:transform={blur ? "scale(1.04)" : undefined}
        {src}
        alt=""
        draggable="false"
      />
    {/if}

    {#if dim > 0}
      <!-- Fades towards the page background, so text keeps its contrast in
           both light and dark mode instead of only ever getting darker. -->
      <div class="dim" style:opacity={dim / 100}></div>
    {/if}

    {#if glass > 0}
      <!-- Frosts whatever is behind it: the media, toned by the dim layer. -->
      <div
        class="glass"
        style="backdrop-filter: blur({glass}px) saturate(118%); -webkit-backdrop-filter: blur({glass}px) saturate(118%);"
      ></div>
    {/if}

    {#if dither > 0}
      <!-- A static 2px tile. No per-frame work, unlike a real blur. -->
      <div class="dither" style:opacity={dither / 100}></div>
    {/if}

    {#if scrim}
      <!-- One long fade instead of a bar-shaped box. It sits under the content
           (the backdrop layer is below it) so only the image is toned, and the
           many stops keep the falloff smooth rather than stepped. -->
      <div class="top-fade"></div>
    {/if}
  </div>
{/if}

<style>
  .backdrop {
    position: absolute;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
    background: var(--bg);
  }

  .layer {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    border: 0;
    display: block;
  }

  .layer.contain {
    object-fit: contain;
  }

  .dim {
    position: absolute;
    inset: 0;
    background: var(--bg);
  }

  .glass {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      155deg,
      color-mix(in srgb, var(--text) 9%, transparent),
      transparent 52%,
      color-mix(in srgb, var(--text) 6%, transparent)
    );
  }

  .dither {
    position: absolute;
    inset: 0;
    /* Two offset dot grids make a 2×2 ordered-dither tile. Plain alpha, no
       blend mode, so the compositor can cache it. */
    background-image:
      radial-gradient(color-mix(in srgb, var(--text) 60%, transparent) 0.5px, transparent 0.6px),
      radial-gradient(color-mix(in srgb, var(--text) 32%, transparent) 0.5px, transparent 0.6px);
    background-size: 2px 2px, 2px 2px;
    background-position: 0 0, 1px 1px;
  }

  .top-fade {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: min(240px, 46vh);
    pointer-events: none;
    /* Many closely spaced stops: a linear two-stop fade in these dark values
       reads as a hard band, which is exactly what it replaced. */
    background: linear-gradient(
      to bottom,
      color-mix(in srgb, var(--bg) 97%, transparent) 0%,
      color-mix(in srgb, var(--bg) 95%, transparent) 12%,
      color-mix(in srgb, var(--bg) 91%, transparent) 24%,
      color-mix(in srgb, var(--bg) 85%, transparent) 36%,
      color-mix(in srgb, var(--bg) 76%, transparent) 48%,
      color-mix(in srgb, var(--bg) 64%, transparent) 60%,
      color-mix(in srgb, var(--bg) 50%, transparent) 71%,
      color-mix(in srgb, var(--bg) 35%, transparent) 81%,
      color-mix(in srgb, var(--bg) 20%, transparent) 90%,
      color-mix(in srgb, var(--bg) 7%, transparent) 96%,
      transparent 100%
    );
  }
</style>
