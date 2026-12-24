import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || "/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome";
const PORT = 4180;

const server = http.createServer((req, res) => {
  const url = (req.url || "/").split("?")[0];
  const file = path.join(root, url === "/" ? "dist/index.html" : url);
  if (!fs.existsSync(file)) {
    res.writeHead(404);
    res.end("404");
    return;
  }
  res.writeHead(200, { "content-type": file.endsWith(".html") ? "text/html; charset=utf-8" : "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(PORT, resolve));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--window-size=1280,800"
  ]
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
const errors = [];
const logs = [];
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
page.on("console", (message) => {
  const text = message.text();
  if (message.type() === "error") errors.push(`console: ${text}`);
  else if (!text.includes("deprecated")) logs.push(`${message.type()}: ${text.slice(0, 200)}`);
});

const startTime = Date.now();
await page.goto(`http://localhost:${PORT}/`, { waitUntil: "load", timeout: 30000 });
try {
  await page.waitForFunction("window.__DM__ && window.__DM__.ready", { timeout: 60000 });
} catch (error) {
  console.log("未就绪，输出错误与页面状态");
  console.log(errors);
  console.log(await page.evaluate(() => ({ text: document.getElementById("loadText")?.textContent, hasTHREE: !!window.THREE })));
  await browser.close();
  server.close();
  process.exit(1);
}
console.log("载入耗时", ((Date.now() - startTime) / 1000).toFixed(2), "s");
const menu = await page.evaluate(() => ({
  phase: window.__DM__.phase,
  chunks: window.__DM__.stats().chunks,
  triangles: window.__DM__.stats().triangles,
  hasWebGL: !!document.getElementById("game").getContext("webgl2")
}));
console.log("菜单状态", menu);
await page.screenshot({ path: "/tmp/dm-menu.png" });

await page.evaluate(() => window.__DM__.start("campus"));
await page.waitForFunction("window.__DM__.phase === 'playing'", { timeout: 60000 });
await new Promise((r) => setTimeout(r, 1200));
const stats = await page.evaluate(() => window.__DM__.stats());
console.log("游戏中状态", stats);
await page.screenshot({ path: "/tmp/dm-fp.png" });

// 移动测试
const before = await page.evaluate(() => window.__DM__.stats().pos);
await page.keyboard.down("KeyW");
await new Promise((r) => setTimeout(r, 900));
await page.keyboard.up("KeyW");
const after = await page.evaluate(() => window.__DM__.stats().pos);
console.log("移动", before, "->", after);

// 瞄准教学楼并发射火箭
const fired = await page.evaluate(() => {
  window.__DM__.setTool(1);
  window.__DM__.aimAt(64, 12, 47);
  return window.__DM__.fire();
});
await new Promise((r) => setTimeout(r, 1400));
const destroyed = await page.evaluate(() => window.__DM__.stats());
console.log("火箭结果", fired, "统计", destroyed);
await page.screenshot({ path: "/tmp/dm-hit.png" });

// 切第三人称
await page.evaluate(() => window.__DM__.toggleView());
await new Promise((r) => setTimeout(r, 900));
const tp = await page.evaluate(() => ({ view: window.__DM__.state.view, blend: window.__DM__.cameraRig.blend, debris: window.__DM__.stats().debris }));
console.log("第三人称", tp);
await page.screenshot({ path: "/tmp/dm-tp.png" });

console.log("errors", errors);
console.log("logs", logs.slice(0, 8));
await browser.close();
server.close();
