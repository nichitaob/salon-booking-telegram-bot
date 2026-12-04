import { copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const file = (path) => fileURLToPath(new URL(path, import.meta.url));
const wasm = "sql-wasm-browser.wasm";

await build({
  entryPoints: [file("main.ts")],
  outfile: file("dist/main.js"),
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  minify: true,
  plugins: [{
    name: "browser-node-adapters",
    setup(builder) {
      builder.onResolve({ filter: /^node:sqlite$/ }, () => ({ path: file("sqlite-shim.ts") }));
      builder.onResolve({ filter: /^node:(fs|path|crypto)$/ }, () => ({ path: file("node-shims.ts") }));
    },
  }],
});

await Promise.all([
  ...["index.html", "styles.css"].map((name) => copyFile(file(name), file(`dist/${name}`))),
  copyFile(fileURLToPath(import.meta.resolve(`sql.js/dist/${wasm}`)), file(`dist/${wasm}`)),
]);
