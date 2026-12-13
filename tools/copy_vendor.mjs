#!/usr/bin/env node
// Three.js / MindAR を node_modules から vendor/ へコピーする。
// CDNに依存せず、GitHub Pages上だけで完結させるため（デプロイ時に実行）。
// MindARの本体はチャンクファイル（controller-*.js 等）を相対importするので、
// import文を解析して必要なチャンクも一緒にコピーする。
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(join(root, "vendor", "three-addons", "renderers"), { recursive: true });

const copies = [
  ["node_modules/three/build/three.module.js", "vendor/three.module.js"],
  ["node_modules/three/examples/jsm/renderers/CSS3DRenderer.js",
   "vendor/three-addons/renderers/CSS3DRenderer.js"],
  ["node_modules/mind-ar/dist/mindar-image-three.prod.js",
   "vendor/mindar-image-three.prod.js"],
];
const main = readFileSync(join(root, copies[2][0]), "utf8");
for (const m of main.matchAll(/from\s*"\.\/([^"]+\.js)"/g)) {
  copies.push([`node_modules/mind-ar/dist/${m[1]}`, `vendor/${m[1]}`]);
}
for (const [src, dst] of copies) {
  copyFileSync(join(root, src), join(root, dst));
  console.log("copied", dst);
}
