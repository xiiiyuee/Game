import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "src/manifest.json"), "utf8"));
const errors = [];
const warnings = [];

const allSources = [...manifest.styles, ...manifest.scripts, ...manifest.vendor, "src/index.template.html"];

for (const rel of allSources) {
  if (!fs.existsSync(path.join(root, rel))) errors.push(`manifest 中的文件不存在：${rel}`);
  if (!fs.statSync(path.join(root, rel)).isFile()) errors.push(`manifest 条目不是文件：${rel}`);
}

const seen = new Set();
for (const rel of [...manifest.styles, ...manifest.scripts]) {
  if (seen.has(rel)) errors.push(`manifest 重复登记：${rel}`);
  seen.add(rel);
}

const srcDir = path.join(root, "src");
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(full) : [full];
});
for (const file of walk(path.join(srcDir, "js"))) {
  const rel = path.relative(root, file);
  if (!manifest.scripts.includes(rel)) warnings.push(`未登记到 manifest 的脚本：${rel}`);
}
for (const file of walk(path.join(srcDir, "styles"))) {
  const rel = path.relative(root, file);
  if (!manifest.styles.includes(rel)) warnings.push(`未登记到 manifest 的样式：${rel}`);
}

for (const rel of manifest.scripts) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) continue;
  const code = fs.readFileSync(full, "utf8");
  try {
    // 只做语法检查，不执行代码
    new Function(code);
  } catch (error) {
    errors.push(`语法错误 ${rel}: ${error.message}`);
  }
  if (code.includes("</script")) errors.push(`脚本中含有 </script：${rel}`);
}

const template = fs.readFileSync(path.join(root, "src/index.template.html"), "utf8");
for (const placeholder of ["/*__BUILD_STYLES__*/", "/*__BUILD_VENDOR__*/", "/*__BUILD_SCRIPTS__*/"]) {
  if (!template.includes(placeholder)) errors.push(`模板缺少占位符：${placeholder}`);
}

const html = fs.readFileSync(path.join(root, "dist/index.html"), "utf8");
if (html.includes("/*__BUILD_")) errors.push("构建产物仍有未替换的占位符");
for (const scheme of ["http://", "https://"]) {
  const matches = html.match(new RegExp(scheme.replace(/[/.]/g, "\\$&") + "[^\"'\\s)]+", "g")) || [];
  for (const match of matches) {
    if (!match.includes("threejs.org") && !match.includes("w3.org") && !match.includes("github.com")) {
      warnings.push(`单文件包含外部地址：${match}`);
    }
  }
}
if (Buffer.byteLength(html) < 500 * 1024) warnings.push(`构建产物偏小（${(Buffer.byteLength(html) / 1024).toFixed(1)} KB），检查 three.js 是否被内联`);

const report = [
  `构建产物：${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB`,
  `脚本 ${manifest.scripts.length} / 样式 ${manifest.styles.length}`,
  ...warnings.map((item) => `警告：${item}`),
  ...errors.map((item) => `错误：${item}`)
];
console.log(report.join("\n"));
if (errors.length) process.exit(1);
