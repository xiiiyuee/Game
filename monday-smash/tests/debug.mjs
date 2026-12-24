import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = "/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome";
const PORT = 4181;
const server = http.createServer((req, res) => {
  const url = (req.url || "/").split("?")[0];
  const file = path.join(root, url === "/" ? "dist/index.html" : url);
  if (!fs.existsSync(file)) { res.writeHead(404); res.end("404"); return; }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, r));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--window-size=1280,800"] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: "load" });
await page.waitForFunction("window.__DM__ && window.__DM__.ready", { timeout: 60000 });
await page.evaluate(() => window.__DM__.start("campus"));
await page.waitForFunction("window.__DM__.phase === 'playing'", { timeout: 60000 });
await new Promise((r) => setTimeout(r, 800));
console.log("spawn", await page.evaluate(() => ({ pos: window.__DM__.stats().pos, ground: window.__DM__.blockAt(63, 8, 88), path: window.__DM__.blockAt(63, 8, 70), shadow: window.__DM__.stats().calls })));
await page.screenshot({ path: "/tmp/dm-fp2.png" });

// 视角混合曲线
await page.evaluate(() => window.__DM__.toggleView());
await new Promise((r) => setTimeout(r, 1200));
console.log("blend", await page.evaluate(() => ({ v: window.__DM__.state.view, b: window.__DM__.cameraRig.blend, c: window.__DM__.cameraRig.camera.position.toArray() })));
await page.screenshot({ path: "/tmp/dm-tp2.png" });
await page.evaluate(() => window.__DM__.toggleView());
await new Promise((r) => setTimeout(r, 700));

// 近战打地面
const before = await page.evaluate(() => window.__DM__.stats());
const melee = await page.evaluate(() => {
  window.__DM__.setTool(0);
  window.__DM__.aimAt(63.5, 8.5, 84);
  const r = window.__DM__.fire();
  return r;
});
await new Promise((r) => setTimeout(r, 700));
const afterMelee = await page.evaluate(() => ({ s: window.__DM__.stats(), ground: [0,1,2].map(y => window.__DM__.blockAt(63, y, 84)), dust: window.__DM__.effects.active }));
console.log("melee", melee, before.destroyed, "->", afterMelee.s.destroyed, "debris", afterMelee.s.debris, "block", afterMelee.ground);
await page.screenshot({ path: "/tmp/dm-melee.png" });

// 火箭打教学楼
const rocket = await page.evaluate(() => {
  window.__DM__.setTool(1);
  window.__DM__.aimAt(64, 12, 47);
  return window.__DM__.fire();
});
await new Promise((r) => setTimeout(r, 3000));
const afterRocket = await page.evaluate(() => ({ s: window.__DM__.stats(), wall: window.__DM__.blockAt(64, 12, 47), wallNear: [10,11,12,13,14].map(y => window.__DM__.blockAt(64, y, 47)) }));
console.log("rocket", rocket, afterRocket);
await page.screenshot({ path: "/tmp/dm-rocket2.png" });

// 等待碎片落地并统计
await new Promise((r) => setTimeout(r, 2500));
console.log("settled", await page.evaluate(() => window.__DM__.stats()));
console.log("errors", errors);
await browser.close();
server.close();
