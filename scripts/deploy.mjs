import { cpSync, mkdirSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const vaultPluginDir = resolve(root, "..", ".obsidian", "plugins", "media-tracker");

mkdirSync(vaultPluginDir, { recursive: true });

for (const file of ["main.js", "manifest.json", "styles.css"]) {
  const src = resolve(root, file);
  if (!existsSync(src)) continue;
  cpSync(src, resolve(vaultPluginDir, file));
}

console.log(`Deployed to ${vaultPluginDir}`);
