import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { pageMarkdown } from "./src/markdown.js";

/**
 * nginx-site.conf's Content-Security-Policy allows the page's inline scripts by their hashes.
 * Fails the build when the built page has one whose hash isn't there, and says which to put in.
 * Browsers hash the script after turning CRLF into LF, so a Windows checkout gets the same hash.
 * @returns {import("vite").Plugin}
 */
function cspHashes() {
  let root = ".";
  return {
    name: "csp-hashes",
    apply: "build",
    configResolved(config) {
      root = config.root;
    },
    writeBundle(options) {
      const html = readFileSync(path.join(options.dir ?? path.join(root, "dist"), "index.html"), "utf8");
      const nginx = readFileSync(path.join(root, "nginx-site.conf"), "utf8");
      const missing = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
        .map((m) => m[1].replace(/\r\n?/g, "\n"))
        .map((script) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`)
        .filter((hash) => !nginx.includes(hash));
      if (missing.length > 0) {
        this.error(
          `The CSP in nginx-site.conf doesn't allow an inline script in index.html. Add ${missing.join(" ")} to its script-src (and drop the old hash).`,
        );
      }
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss(), svelte(), pageMarkdown(), cspHashes()],
  // The footer's copyright runs to the year this build was made, not to the visitor's clock.
  // GIT_SHA is the Docker build arg CD passes in (the same one behind /version.json); "dev" elsewhere.
  define: {
    __BUILD_YEAR__: JSON.stringify(new Date().getFullYear()),
    __BUILD_SHA__: JSON.stringify(process.env.GIT_SHA ?? "dev"),
  },
});
