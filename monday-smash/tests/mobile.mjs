import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";

const CHROME = process.env.CHROME || "/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome";
const PORT = 4188;
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " · " + detail : ""}`);
};

const server = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  fs.createReadStream("/workspace/monday-smash/dist/index.html").pipe(res);
});
await new Promise((r) => server.listen(PORT, r));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
});

const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1");
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 300)); });

await page.goto(`http://localhost:${PORT}/?touch=1`, { waitUntil: "load" });
await page.waitForFunction("window.__DM__ && window.__DM__.ready", { timeout: 60000 });
await page.waitForFunction("window.__DM__.phase === 'menu'", { timeout: 60000 });

const ui = await page.evaluate(() => {
  const root = document.querySelector(".touch-ui");
  return {
    touchActive: window.__DM__.touch.active,
    bodyClass: document.body.classList.contains("touch"),
    display: root ? getComputedStyle(root).display : "missing",
    toolbar: getComputedStyle(document.querySelector(".toolbar")).display,
    quality: window.__DM__.state.settings.quality
  };
});
check("手机布局与触屏层启用", ui.touchActive && ui.bodyClass && ui.display !== "none" && ui.toolbar === "none", JSON.stringify(ui));
check("触屏设备默认流畅画质", ui.quality === "low", ui.quality);

await page.evaluate(() => window.__DM__.start("campus"));
await page.waitForFunction("window.__DM__.phase === 'playing'", { timeout: 60000 });
await page.evaluate(() => window.__DM__.step(20, 0.05));

const dispatch = (selector, type, offsetX, offsetY, id = 7) => page.evaluate((selector, type, offsetX, offsetY, id) => {
  const el = document.querySelector(selector);
  if (!el) throw new Error("missing " + selector);
  const rect = el.getBoundingClientRect();
  const x = rect.left + (offsetX === null ? rect.width / 2 : offsetX);
  const y = rect.top + (offsetY === null ? rect.height / 2 : offsetY);
  el.dispatchEvent(new PointerEvent(type, {
    pointerId: id,
    pointerType: "touch",
    isPrimary: true,
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: type === "pointerup" ? -1 : 0,
    buttons: type === "pointerup" ? 0 : 1
  }));
}, selector, type, offsetX, offsetY, id);

// 摇杆：向前推
const before = await page.evaluate(() => window.__DM__.stats().pos);
await dispatch(".touch-stick", "pointerdown", null, null, 11);
await dispatch(".touch-stick", "pointermove", 62, 20, 11);
const stickMove = await page.evaluate(() => {
  window.__DM__.step(1, 0.05);
  return { ...window.__DM__.input.moveVector };
});
await page.evaluate(() => window.__DM__.step(40, 0.05));
const after = await page.evaluate(() => window.__DM__.stats().pos);
await dispatch(".touch-stick", "pointerup", 62, 20, 11);
check("虚拟摇杆推动角色前进", before.z - after.z > 2, `z ${before.z.toFixed(2)} -> ${after.z.toFixed(2)}`);
check("摇杆产生触屏移动向量", Math.abs(stickMove.forward) > 0.5, JSON.stringify(stickMove));

// 滑动转视角
const yaw0 = await page.evaluate(() => window.__DM__.player.state.yaw);
await dispatch("#game", "pointerdown", 260, 380, 12);
await dispatch("#game", "pointermove", 360, 380, 12);
await dispatch("#game", "pointerup", 360, 380, 12);
const yaw1 = await page.evaluate(() => window.__DM__.player.state.yaw);
check("滑动屏幕转动视角", yaw0 - yaw1 > 0.15, `yaw ${yaw0.toFixed(3)} -> ${yaw1.toFixed(3)}`);

// 跳跃按钮
const groundY = await page.evaluate(() => window.__DM__.stats().pos.y);
await dispatch('[data-act="jump"]', "pointerdown", null, null, 13);
await dispatch('[data-act="jump"]', "pointerup", null, null, 13);
const jumpY = await page.evaluate(() => {
  window.__DM__.step(4, 0.05);
  return window.__DM__.stats().pos.y;
});
check("触屏跳跃按钮", jumpY > groundY + 0.2, `y ${groundY.toFixed(2)} -> ${jumpY.toFixed(2)}`);
await page.evaluate(() => window.__DM__.step(40, 0.05));

// 攻击按钮：贴墙连续破坏
await page.evaluate(() => {
  window.__DM__.teleport(64, 9.2, 54);
  window.__DM__.setTool(1);
  window.__DM__.aimAt(64, 11, 47);
  window.__DM__.step(4, 0.05);
});
const d0 = await page.evaluate(() => window.__DM__.stats().destroyed);
await dispatch('[data-act="fire"]', "pointerdown", null, null, 14);
await page.evaluate(() => window.__DM__.step(30, 0.05));
await dispatch('[data-act="fire"]', "pointerup", null, null, 14);
const d1 = await page.evaluate(() => window.__DM__.stats());
check("触屏攻击按钮破坏方块", d1.destroyed > d0, `destroyed ${d0} -> ${d1.destroyed}`);

// 切换道具
const t0 = await page.evaluate(() => window.__DM__.state.toolIndex);
await dispatch(".touch-tool", "pointerdown", null, null, 15);
await dispatch(".touch-tool", "pointerup", null, null, 15);
const t1 = await page.evaluate(() => window.__DM__.state.toolIndex);
check("点击道具条切换道具", t1 === (t0 + 1) % 5, `${t0} -> ${t1}`);

// 建造：进入、放置、撤销
await dispatch('[data-act="build"]', "pointerdown", null, null, 16);
await dispatch('[data-act="build"]', "pointerup", null, null, 16);
const buildOn = await page.evaluate(() => window.__DM__.state.buildMode);
await page.evaluate(() => {
  window.__DM__.teleport(60, 9.2, 84);
  window.__DM__.aimAt(60, 8.5, 81);
  window.__DM__.step(4, 0.05);
});
await dispatch('[data-act="fire"]', "pointerdown", null, null, 17);
await dispatch('[data-act="fire"]', "pointerup", null, null, 17);
const placed = await page.evaluate(() => ({ undo: window.__DM__.build.undoCount, build: window.__DM__.state.buildMode }));
check("建造按钮进入建造并放置", buildOn && placed.build && placed.undo === 1, JSON.stringify(placed));
const palette = await page.evaluate(() => {
  const el = document.querySelector(".palette");
  return { hidden: el.classList.contains("hidden"), display: getComputedStyle(el).display, top: getComputedStyle(el).top };
});
check("建造材质栏在手机上可见", !palette.hidden, JSON.stringify(palette));
await dispatch('[data-act="undo"]', "pointerdown", null, null, 18);
await dispatch('[data-act="undo"]', "pointerup", null, null, 18);
const undone = await page.evaluate(() => window.__DM__.build.undoCount);
check("触屏撤销按钮", undone === 0, String(undone));
await dispatch('[data-act="build"]', "pointerdown", null, null, 19);
await dispatch('[data-act="build"]', "pointerup", null, null, 19);
const buildOff = await page.evaluate(() => !window.__DM__.state.buildMode);
check("退出建造模式", buildOff);

// 暂停按钮
await dispatch(".touch-pause", "pointerdown", null, null, 20);
await dispatch(".touch-pause", "pointerup", null, null, 20);
const phase = await page.evaluate(() => window.__DM__.phase);
check("触屏暂停按钮", phase === "paused", phase);
await page.evaluate(() => window.__DM__.resume());
await page.evaluate(() => window.__DM__.step(5, 0.05));
await page.screenshot({ path: "/tmp/m-touch.png" });

// 桌面不受影响
const desktop = await browser.newPage();
await desktop.setViewport({ width: 1280, height: 800 });
await desktop.goto(`http://localhost:${PORT}/`, { waitUntil: "load" });
await desktop.waitForFunction("window.__DM__ && window.__DM__.ready", { timeout: 60000 });
const desktopUi = await desktop.evaluate(() => ({
  touch: window.__DM__.touch.active,
  body: document.body.classList.contains("touch"),
  toolbar: getComputedStyle(document.querySelector(".toolbar")).display
}));
check("桌面端保持键鼠布局", desktopUi.touch === false && desktopUi.body === false && desktopUi.toolbar !== "none", JSON.stringify(desktopUi));

await browser.close();
server.close();

const bad = errors.filter((e) => !e.includes("deprecated"));
check("触屏流程无控制台错误", bad.length === 0, bad.slice(0, 3).join(" | "));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) process.exit(1);
