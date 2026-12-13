#!/usr/bin/env node
// mind-ar の OfflineCompiler は 'canvas' パッケージ（ネイティブビルドが必要）を
// import する。ビルド不要の @napi-rs/canvas で代替できるよう、
// node_modules/canvas に薄いシムを置く。
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "node_modules", "canvas");
if (!existsSync(join(root, "node_modules", "@napi-rs", "canvas"))) {
  console.error("@napi-rs/canvas がありません。先に npm install --ignore-scripts を実行してください。");
  process.exit(1);
}
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "package.json"), JSON.stringify({
  name: "canvas", version: "0.0.0-shim", type: "module", main: "index.js",
  exports: { ".": "./index.js" },
}, null, 2));
writeFileSync(join(dir, "index.js"), `
import { createCanvas, loadImage, Image, ImageData } from "@napi-rs/canvas";
export { createCanvas, loadImage, Image, ImageData };
export default { createCanvas, loadImage, Image, ImageData };
`);
console.log("canvas shim ready");
