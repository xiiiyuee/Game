import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";

const CHROME = process.env.CHROME || "/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome";
const PORT = 4186;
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
await page.setViewport({ width: 1280, height: 800 });
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 300)); });

await page.goto(`http://localhost:${PORT}/`, { waitUntil: "load" });
await page.waitForFunction("window.__DM__ && window.__DM__.ready", { timeout: 60000 });
check("页面加载与 WebGL 初始化", true);

const menu = await page.evaluate(() => ({ phase: window.__DM__.phase, chunks: window.__DM__.stats().chunks, tris: window.__DM__.stats().triangles }));
check("程序化校园已生成", menu.chunks > 80 && menu.tris > 50000, JSON.stringify(menu));

await page.evaluate(() => window.__DM__.start("campus"));
await page.waitForFunction("window.__DM__.phase === 'playing'", { timeout: 60000 });
await page.evaluate(() => window.__DM__.step(20, 0.05));
let s = await page.evaluate(() => window.__DM__.stats());
check("进入游戏并落地", s.phase === "playing" && s.onGround, JSON.stringify({ y: s.pos.y, onGround: s.onGround }));

// WASD 移动 + 视角方向
const z0 = s.pos.z;
await page.keyboard.down("KeyW");
await page.evaluate(() => window.__DM__.step(30, 0.05));
await page.keyboard.up("KeyW");
await page.evaluate(() => window.__DM__.step(5, 0.05));
const moved = await page.evaluate(() => window.__DM__.stats());
check("WASD 移动（朝视线前方）", z0 - moved.pos.z > 3, `z ${z0.toFixed(2)} -> ${moved.pos.z.toFixed(2)}`);

// 跳跃
const y0 = moved.pos.y;
await page.keyboard.down("Space");
await page.evaluate(() => window.__DM__.step(3, 0.05));
await page.keyboard.up("Space");
const jumped = await page.evaluate(() => window.__DM__.stats());
check("空格跳跃与重力", jumped.pos.y > y0 + 0.2, `y ${y0.toFixed(2)} -> ${jumped.pos.y.toFixed(2)}`);
await page.evaluate(() => window.__DM__.step(40, 0.05));
const landed = await page.evaluate(() => window.__DM__.stats());
check("落地检测", landed.onGround, `y=${landed.pos.y.toFixed(2)}`);

// 第一/第三人称
await page.evaluate(() => { window.__DM__.toggleView(); window.__DM__.step(20, 0.05); });
const tp = await page.evaluate(() => ({ blend: window.__DM__.cameraRig.blend, view: window.__DM__.state.view, dist: window.__DM__.cameraRig.distance }));
check("第三人称平滑切换", tp.view === "tp" && tp.blend > 0.95 && tp.dist > 3, JSON.stringify(tp));
await page.screenshot({ path: "/tmp/qa-tp.png" });
await page.evaluate(() => { window.__DM__.toggleView(); window.__DM__.step(20, 0.05); });
const fp = await page.evaluate(() => ({ blend: window.__DM__.cameraRig.blend, view: window.__DM__.state.view }));
check("切回第一人称", fp.view === "fp" && fp.blend < 0.05, JSON.stringify(fp));

// 近战破坏：瞄准脚前地面
const melee = await page.evaluate(() => {
  const p = window.__DM__.stats().pos;
  window.__DM__.setTool(0);
  window.__DM__.aimAt(p.x, 8.5, p.z - 1.3);
  const r = window.__DM__.fire();
  window.__DM__.step(15, 0.05);
  return { r, stats: window.__DM__.stats() };
});
check("超级拳套局部破坏", melee.stats.destroyed > 0 && melee.stats.debris > 0, JSON.stringify({ removed: melee.r.removed, debris: melee.stats.debris }));
await page.screenshot({ path: "/tmp/qa-melee.png" });

// 火箭筒拆教学楼
const rocket = await page.evaluate(() => {
  window.__DM__.teleport(64, 9.2, 54);
  window.__DM__.setTool(1);
  window.__DM__.aimAt(64, 12, 47);
  const r = window.__DM__.fire();
  window.__DM__.step(80, 0.05);
  return { r, stats: window.__DM__.stats(), wall: [10, 11, 12, 13].map((y) => window.__DM__.blockAt(64, y, 47)) };
});
check("火箭筒范围破坏", rocket.stats.destroyed > 30 && rocket.stats.debris > 20 && rocket.stats.debris <= 300, JSON.stringify({ destroyed: rocket.stats.destroyed, debris: rocket.stats.debris, wall: rocket.wall }));
await page.screenshot({ path: "/tmp/qa-rocket.png" });

// 激光连续切割
const laser = await page.evaluate(() => {
  window.__DM__.setTool(3);
  const before = window.__DM__.stats().destroyed;
  for (let i = 0; i < 12; i++) {
    window.__DM__.aimAt(64, 13, 47);
    window.__DM__.fire();
    window.__DM__.step(4, 0.05);
  }
  window.__DM__.step(20, 0.05);
  return { before, stats: window.__DM__.stats() };
});
check("激光枪连续破坏", laser.stats.destroyed > laser.before + 10 && laser.stats.debris <= 300, JSON.stringify({ before: laser.before, after: laser.stats.destroyed, debris: laser.stats.debris }));
await page.screenshot({ path: "/tmp/qa-laser.png" });

// 修复枪
const repair = await page.evaluate(() => {
  window.__DM__.destroyAt(48, 11, 47, 0.7, 1);
  window.__DM__.step(6, 0.05);
  const hole = window.__DM__.blockAt(48, 11, 47);
  window.__DM__.teleport(48, 9.2, 53);
  window.__DM__.setTool(4);
  window.__DM__.aimAt(49.5, 11, 47.2);
  const r = window.__DM__.fire();
  window.__DM__.step(20, 0.05);
  return { hole, r, after: window.__DM__.blockAt(48, 11, 47), stats: window.__DM__.stats() };
});
check("修复枪恢复建筑", repair.hole === 0 && repair.after !== 0 && repair.r.restored > 0, JSON.stringify(repair));

// 建造模式
await page.evaluate(() => {
  window.__DM__.toggleBuild();
  window.__DM__.teleport(60, 9.2, 84);
  window.__DM__.selectPalette(3);
  window.__DM__.aimAt(60, 8.5, 81);
  window.__DM__.step(5, 0.05);
});
const placed = await page.evaluate(() => {
  const r = window.__DM__.buildPlace();
  window.__DM__.step(3, 0.05);
  window.__lastPlace = r;
  return { r, block: r ? window.__DM__.blockAt(r.x, r.y, r.z) : -1, undo: window.__DM__.stats().undo };
});
check("建造模式放置方块", placed.r && placed.r.placed && placed.block === placed.r.id, JSON.stringify(placed));
const undone = await page.evaluate(() => {
  window.__DM__.undo();
  window.__DM__.step(2, 0.05);
  const p = window.__lastPlace;
  return { block: p ? window.__DM__.blockAt(p.x, p.y, p.z) : -1, undo: window.__DM__.stats().undo, redo: window.__DM__.stats().redo };
});
check("撤销建造", undone.block === 0 && undone.undo === 0 && undone.redo === 1, JSON.stringify(undone));
const redone = await page.evaluate(() => {
  window.__DM__.redo();
  window.__DM__.step(2, 0.05);
  const p = window.__lastPlace;
  return { block: p ? window.__DM__.blockAt(p.x, p.y, p.z) : -1, undo: window.__DM__.stats().undo, redo: window.__DM__.stats().redo };
});
check("重做建造", redone.block === 14 && redone.undo === 1 && redone.redo === 0, JSON.stringify(redone));
const removed = await page.evaluate(() => {
  const p = window.__lastPlace;
  window.__DM__.aimAt(p.x + 0.5, p.y + 0.5, p.z + 0.5);
  const r = window.__DM__.buildRemove();
  window.__DM__.step(2, 0.05);
  return { r, block: window.__DM__.blockAt(p.x, p.y, p.z) };
});
check("建造模式拆除方块", removed.r && removed.r.removed && removed.block === 0, JSON.stringify(removed));
await page.screenshot({ path: "/tmp/qa-build.png" });
await page.evaluate(() => { window.__DM__.toggleBuild(); window.__DM__.step(2, 0.05); });

// 再放一块用于存档校验
const marked = await page.evaluate(() => {
  window.__DM__.toggleBuild();
  window.__DM__.teleport(60, 9.2, 84);
  window.__DM__.selectPalette(5);
  window.__DM__.aimAt(60, 8.5, 81);
  window.__DM__.step(3, 0.05);
  const r = window.__DM__.buildPlace();
  window.__DM__.step(2, 0.05);
  window.__DM__.toggleBuild();
  return r;
});
// 存档 / 读取
const saved = await page.evaluate(async (marked) => {
  const ok = window.__DM__.save(2);
  window.__DM__.destroyAt(64, 11, 47, 2.5, 40);
  window.__DM__.step(20, 0.05);
  return { ok, markedBlock: window.__DM__.blockAt(marked.x, marked.y, marked.z), destroyed: window.__DM__.stats().destroyed, markedId: marked.id };
}, marked);
check("保存进度", saved.ok === true && saved.markedBlock === saved.markedId, JSON.stringify(saved));
const loaded = await page.evaluate(async (marked) => {
  const ok = await window.__DM__.load(2);
  window.__DM__.step(10, 0.05);
  return { ok, markedBlock: window.__DM__.blockAt(marked.x, marked.y, marked.z), stats: window.__DM__.stats(), markedId: marked.id };
}, marked);
check("读取存档恢复修改", loaded.ok === true && loaded.markedBlock === loaded.markedId && loaded.stats.phase === "playing", JSON.stringify(loaded));

// 碰撞与第三人称防穿墙
const collision = await page.evaluate(() => {
  window.__DM__.teleport(45, 9.2, 51);
  window.__DM__.aimAt(45, 11, 46.5);
  window.__DM__.step(4, 0.05);
  return window.__DM__.stats().pos;
});
await page.keyboard.down("KeyW");
await page.evaluate(() => window.__DM__.step(25, 0.05));
await page.keyboard.up("KeyW");
const blockedPos = await page.evaluate(() => window.__DM__.stats().pos);
check("建筑墙体碰撞", blockedPos.z > 47.9 && blockedPos.z < 50, `z=${blockedPos.z.toFixed(2)}`);

const tpClip = await page.evaluate(() => {
  window.__DM__.teleport(45, 9.2, 49.4);
  window.__DM__.toggleView();
  window.__DM__.aimAt(45, 11, 62);
  window.__DM__.step(25, 0.05);
  return { dist: window.__DM__.cameraRig.distance, camZ: window.__DM__.cameraRig.camera.position.z, blend: window.__DM__.cameraRig.blend };
});
check("第三人称镜头防穿墙", tpClip.blend > 0.9 && tpClip.dist < 3 && tpClip.camZ > 47.2, JSON.stringify(tpClip));
await page.evaluate(() => { window.__DM__.toggleView(); window.__DM__.step(10, 0.05); });

// 暂停 / 继续
await page.evaluate(() => window.__DM__.pause());
const paused = await page.evaluate(() => window.__DM__.phase);
await page.evaluate(() => window.__DM__.resume());
const resumed = await page.evaluate(() => window.__DM__.phase);
check("暂停与继续", paused === "paused" && resumed === "playing");

// 画质设置
const quality = await page.evaluate(() => {
  window.__DM__.applySettings({ quality: "low", shadows: false });
  const low = { shadows: window.__DM__.renderer.shadowMap.enabled, ratio: window.__DM__.renderer.getPixelRatio() };
  window.__DM__.applySettings({ quality: "medium", shadows: true });
  const med = { shadows: window.__DM__.renderer.shadowMap.enabled, ratio: window.__DM__.renderer.getPixelRatio() };
  return { low, med };
});
check("画质设置生效", quality.low.shadows === false && quality.med.shadows === true, JSON.stringify(quality));

// 压力与碎片上限
const stress = await page.evaluate(() => {
  window.__DM__.teleport(64, 9.2, 55);
  window.__DM__.setTool(1);
  let maxDebris = 0;
  for (let i = 0; i < 10; i++) {
    window.__DM__.aimAt(64, 10 + (i % 3), 47);
    window.__DM__.fire();
    window.__DM__.step(14, 0.05);
    maxDebris = Math.max(maxDebris, window.__DM__.stats().debris);
  }
  window.__DM__.step(300, 0.05);
  return { maxDebris, stats: window.__DM__.stats() };
});
check("碎片数量不超过 300", stress.maxDebris <= 300, `max=${stress.maxDebris}`);
check("长时间运行无异常", stress.stats.phase === "playing", JSON.stringify({ destroyed: stress.stats.destroyed, rate: stress.stats.rate.toFixed(2), fps: stress.stats.fps }));

// 重置世界
const reset = await page.evaluate(async () => {
  await window.__DM__.resetWorld();
  window.__DM__.step(20, 0.05);
  return window.__DM__.stats();
});
check("一键重置世界", reset.destroyed === 0 && reset.rate === 0, JSON.stringify({ destroyed: reset.destroyed, rate: reset.rate }));

// 空白世界
const blank = await page.evaluate(async () => {
  await window.__DM__.start("flat");
  window.__DM__.step(20, 0.05);
  return { stats: window.__DM__.stats(), block: window.__DM__.blockAt(64, 12, 40) };
});
check("空白世界可进入", blank.stats.phase === "playing" && blank.block === 0, JSON.stringify(blank));
await page.screenshot({ path: "/tmp/qa-blank.png" });

const finalErrors = errors.filter((e) => !e.includes("deprecated"));
check("控制台无错误", finalErrors.length === 0, finalErrors.slice(0, 3).join(" | "));

await browser.close();
server.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) process.exit(1);
