<script lang="ts">
  import { onMount } from "svelte";

  // Animated GIF/WebP rendered on a canvas through WebCodecs `ImageDecoder`.
  //
  // The point is control: a plain <img> animates at whatever rate the file
  // says, forever, even when nobody is looking. Decoding frames ourselves lets
  // us cap the frame rate, freeze the image, and stop decoding entirely while
  // the window is in the background. If the browser has no ImageDecoder we fall
  // straight back to an <img> so the backdrop still works.
  let {
    src,
    maxFps = 0,
    playing = true,
    fit = "cover",
    blur = 0,
  }: {
    src: string;
    maxFps?: number;
    playing?: boolean;
    fit?: "cover" | "contain";
    blur?: number;
  } = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let failed = $state(false);
  let ready = $state(false);

  let decoder: any = null;
  let frame: any = null;
  let frameCount = 0;
  let frameDelay = 100;
  let frameIndex = 0;
  let accumulator = 0;
  let busy = false;

  function mimeFor(path: string, header: string | null): string {
    if (header && header.startsWith("image/")) return header;
    const extension = path.split(".").pop()?.toLowerCase() ?? "";
    if (extension === "webp") return "image/webp";
    if (extension === "avif") return "image/avif";
    if (extension === "png") return "image/png";
    return "image/gif";
  }

  async function drawFrame(index: number) {
    if (!decoder || !canvas) return;
    const { image } = await decoder.decode({ frameIndex: index });
    if (!image) return;
    const width = image.displayWidth || image.codedWidth;
    const height = image.displayHeight || image.codedHeight;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext("2d");
    if (context) context.drawImage(image, 0, 0, width, height);
    if (typeof image.duration === "number" && image.duration > 0) {
      frameDelay = image.duration / 1000;
    }
    frame?.close?.();
    frame = image;
  }

  function interval(): number {
    const cap = maxFps > 0 ? 1000 / maxFps : 0;
    return Math.max(frameDelay, cap, 8);
  }

  $effect(() => {
    const source = src;
    let cancelled = false;
    decoder?.close?.();
    decoder = null;
    frameCount = 0;
    frameIndex = 0;
    accumulator = 0;
    ready = false;
    failed = false;

    void (async () => {
      const ImageDecoderCtor = (window as any).ImageDecoder;
      if (!ImageDecoderCtor) {
        failed = true;
        return;
      }
      try {
        const response = await fetch(source);
        if (!response.ok) {
          failed = true;
          return;
        }
        const type = mimeFor(source, response.headers.get("content-type"));
        const data = await response.arrayBuffer();
        if (cancelled) return;

        const instance = new ImageDecoderCtor({ data, type });
        await instance.tracks.ready;
        const track = instance.tracks.selectedTrack;
        if (!track || track.frameCount < 2) {
          // A still image: nothing to animate, let the <img> path handle it.
          instance.close?.();
          failed = true;
          return;
        }
        if (cancelled) {
          instance.close?.();
          return;
        }
        decoder = instance;
        frameCount = track.frameCount;
        await drawFrame(0);
        if (!cancelled) ready = true;
      } catch {
        if (!cancelled) failed = true;
      }
    })();

    return () => {
      cancelled = true;
      decoder?.close?.();
      decoder = null;
      frame?.close?.();
      frame = null;
    };
  });

  onMount(() => {
    let last = performance.now();
    let handle = 0;

    const tick = (now: number) => {
      handle = requestAnimationFrame(tick);
      const delta = now - last;
      last = now;
      if (!playing || !ready || !decoder || busy || frameCount < 2) return;
      accumulator += delta;
      if (accumulator < interval()) return;
      accumulator = 0;
      busy = true;
      frameIndex = (frameIndex + 1) % frameCount;
      void drawFrame(frameIndex).finally(() => {
        busy = false;
      });
    };

    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  });
</script>

{#if failed}
  <img
    class="layer"
    class:contain={fit === "contain"}
    style:filter={blur ? `blur(${blur}px)` : undefined}
    style:transform={blur ? "scale(1.04)" : undefined}
    src={src}
    alt=""
    draggable="false"
  />
{:else}
  <canvas
    bind:this={canvas}
    class="layer"
    class:contain={fit === "contain"}
    style:filter={blur ? `blur(${blur}px)` : undefined}
    style:transform={blur ? "scale(1.04)" : undefined}
    style:opacity={ready ? 1 : 0}
  ></canvas>
{/if}

<style>
  .layer {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: opacity 200ms ease;
    will-change: opacity;
  }

  .layer.contain {
    object-fit: contain;
  }
</style>
