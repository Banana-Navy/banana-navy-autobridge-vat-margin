// Writes dist/cjs/package.json so Node treats the CommonJS build as CJS
// even though the package root declares "type": "module".
import { mkdir, writeFile } from "node:fs/promises";

const dir = new URL("../dist/cjs/", import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(
  new URL("package.json", dir),
  `${JSON.stringify({ type: "commonjs" }, null, 2)}\n`,
  "utf8"
);
console.log("wrote dist/cjs/package.json");
