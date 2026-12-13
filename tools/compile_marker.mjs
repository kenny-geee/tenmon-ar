#!/usr/bin/env node
// マーカー画像を MindAR 用の特徴点ファイル（.mind）に変換する。
// 使い方: node tools/compile_marker.mjs [入力画像] [出力.mind]
// 既定: assets/marker-sample.png -> assets/targets.mind
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { loadImage } from "@napi-rs/canvas";
import { OfflineCompiler } from "mind-ar/src/image-target/offline-compiler.js";

const input = process.argv[2] || "assets/marker-sample.png";
const output = process.argv[3] || "assets/targets.mind";

const img = await loadImage(input);
console.log(`marker: ${input} (${img.width}x${img.height})`);
const compiler = new OfflineCompiler();
let lastShown = -1;
const data = await compiler.compileImageTargets([img], (percent) => {
  const p = Math.floor(percent / 10) * 10;
  if (p !== lastShown) {
    lastShown = p;
    console.log(`compiling... ${p}%`);
  }
});
const buffer = compiler.exportData();
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, Buffer.from(buffer));
const matching = data[0]?.matchingData;
const featureCount = Array.isArray(matching)
  ? matching.reduce((sum, level) => sum + (level?.length || 0), 0)
  : null;
console.log(`saved ${output} (${buffer.byteLength} bytes)` +
  (featureCount !== null ? `, matching feature points: ${featureCount}` : ""));
