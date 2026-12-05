import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

export default defineConfig({
  plugins: [svelte()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: [
        "**/src-tauri/**",
        // Editors that save atomically drop a temporary file/directory next to
        // the target. Watching those makes chokidar throw EBUSY when they are
        // already gone, which takes the whole dev server down with it.
        /[\\/]\.[^\\/]*\.tmpdir([\\/]|$)/,
        /\.tmp$/,
      ],
    },
  },
  envPrefix: ["VITE_", "TAURI_"],
  build: {
    target: "chrome105",
    minify: "esbuild",
    sourcemap: false,
  },
});
