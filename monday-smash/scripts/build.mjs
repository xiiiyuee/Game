import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "src/manifest.json"), "utf8"));
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");

const css = manifest.styles.map(read).join("\n");
const vendor = manifest.vendor.map(read).join("\n");
const js = manifest.scripts.map(read).join("\n");

let html = read("src/index.template.html");
for (const placeholder of ["/*__BUILD_STYLES__*/", "/*__BUILD_VENDOR__*/", "/*__BUILD_SCRIPTS__*/"]) {
  if (!html.includes(placeholder)) throw new Error(`模板缺少占位符 ${placeholder}`);
}
if (vendor.includes("</script")) throw new Error("vendor 脚本中包含 </script>，无法内联");

html = html
  .replace("/*__BUILD_STYLES__*/", () => css)
  .replace("/*__BUILD_VENDOR__*/", () => vendor)
  .replace(
    "/*__BUILD_SCRIPTS__*/",
    () => `(() => {\n"use strict";\n\n${js}\n})();\n`
  );

const distDir = path.join(root, "dist");
fs.mkdirSync(distDir, { recursive: true });
const outPath = path.join(distDir, "index.html");
fs.writeFileSync(outPath, html, "utf8");

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(`已生成 ${path.relative(root, outPath)}`);
console.log(`  CSS   ${kb(Buffer.byteLength(css))} / ${manifest.styles.length} 个文件`);
console.log(`  引擎  ${kb(Buffer.byteLength(vendor))} / ${manifest.vendor.length} 个文件`);
console.log(`  脚本  ${kb(Buffer.byteLength(js))} / ${manifest.scripts.length} 个文件`);
console.log(`  单文件 ${kb(Buffer.byteLength(html))}`);
