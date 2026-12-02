import { cp, mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const webDir = resolve(root, "www");

if (!webDir.startsWith(root)) {
  throw new Error("Refusing to clean a directory outside the project.");
}

await rm(webDir, { recursive: true, force: true });
await mkdir(webDir, { recursive: true });

const assets = [
  "index.html",
  "styles.css",
  "questions.js",
  "app.js",
  "manifest.webmanifest",
  "service-worker.js",
  "icon.svg",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png"
];

for (const asset of assets) {
  await cp(resolve(root, asset), resolve(webDir, asset));
}

console.log(`Prepared ${assets.length} mobile web assets in ${webDir}`);
