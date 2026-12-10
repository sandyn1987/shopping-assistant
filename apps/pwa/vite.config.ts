import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL("./", import.meta.url));
const publicFiles = ["manifest.webmanifest", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png"];

export default defineConfig({
  root,
  base: "./",
  build: {
    target: "safari15.4",
    rollupOptions: {
      input: ["index.html", "probe.html"].map((file) => fileURLToPath(new URL(file, import.meta.url))),
    },
  },
  plugins: [{
    name: "shopping-assistant-pwa-worker",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const files = [...publicFiles, ...Object.keys(bundle)].sort();
        const worker = readFileSync(new URL("sw.js", import.meta.url), "utf8");
        const hash = createHash("sha256").update(worker).update(JSON.stringify(files));
        for (const asset of Object.values(bundle)) hash.update(asset.type === "chunk" ? asset.code : asset.source);
        for (const file of publicFiles) hash.update(readFileSync(new URL(`public/${file}`, import.meta.url)));
        this.emitFile({
          type: "asset", fileName: "sw.js",
          source: `const buildId = ${JSON.stringify(hash.digest("hex").slice(0, 16))};\nconst buildFiles = ${JSON.stringify(files)};\n${worker}`,
        });
      },
    },
  }],
});
