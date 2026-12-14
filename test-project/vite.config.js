import { resolve } from "node:path";
import { defineConfig } from "vite";

// Copied from simple-video-editor/vite.config.js.  The differences:  the port, and more than one page.
// See canvas-recorder-lib's README, "Notes for a project that uses this library".
// This project lives inside the library's repo and uses the library from "..", so it always
// gets the newest library, here and in the GitHub Pages build.
export default defineConfig({
  // Relative paths so the build works from GitHub Pages or any subdirectory.
  base: "./",
  build: {
    // If something fails in production, it should still be debuggable.
    sourcemap: "inline",
    chunkSizeWarningLimit: 5000,
    target: "esnext",
    // .github/workflows/docs.yml copies this into the site, under tests/.
    outDir: "dist",
    rolldownOptions: {
      // Every page.  A page missing from this list works under `npm run dev`,
      // but silently disappears from `npm run build`.
      input: {
        index: resolve(import.meta.dirname, "index.html"),
        showcase: resolve(import.meta.dirname, "showcase.html"),
        "sound-test": resolve(import.meta.dirname, "sound-test.html"),
        "path-parser-test": resolve(
          import.meta.dirname,
          "path-parser-test.html",
        ),
        kerning: resolve(import.meta.dirname, "kerning.html"),
        "kerning-video": resolve(import.meta.dirname, "kerning-video.html"),
      },
      output: {
        // The Visual Editor writes TypeScript that names each component's class (the "Sync diffs"
        // file, and properties/*.txt).  Without this, minifying turns those names into "hi" and "Nr".
        keepNames: true,
      },
    },
  },
  resolve: {
    // Only one copy of phil-lib, whichever node_modules it's found in.
    dedupe: ["phil-lib"],
  },
  optimizeDeps: {
    // Only the transcription worker imports this, and Vite doesn't look inside workers at startup.
    // Without this line, the first Import audio (or the first transcript) makes the dev server
    // find it, prepare it, and reload the page.  `npm run dev` only; builds aren't affected.
    include: ["canvas-recorder-lib > @huggingface/transformers"],
  },
  server: {
    // Always the same port.  The video editor saves its work in the browser (IndexedDB),
    // and the browser keeps a separate copy for each port.  See the README's "Ports".
    port: 5176,
    strictPort: true,
    fs: {
      // The library is "..", outside this project.  Its transcription worker is loaded by URL,
      // so the folder has to be allowed explicitly.  ".." includes this folder too.
      allow: [".."],
    },
  },
});
