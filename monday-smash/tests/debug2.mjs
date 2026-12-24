import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
const CHROME = "/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome";
const PORT = 4183;
const server = http.createServer((req, res) => { res.writeHead(200, {"content-type":"text/html; charset=utf-8"}); fs.createReadStream("/workspace/monday-smash/dist/index.html").pipe(res); });
await new Promise(r=>server.listen(PORT,r));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-background-timer-throttling"] });
const page = await browser.newPage();
await page.setViewport({width:1280,height:800});
const errors=[];
page.on("pageerror", e=>errors.push("PAGEERR "+e.message));
page.on("console", m=>{ if(m.type()==="error") errors.push("CONSOLE "+m.text().slice(0,300)); });
await page.goto(`http://localhost:${PORT}/`, {waitUntil:"load"});
await page.waitForFunction("window.__DM__ && window.__DM__.ready", {timeout:60000});
await page.evaluate(()=>window.__DM__.start("campus"));
await page.waitForFunction("window.__DM__.phase==='playing'",{timeout:60000});
await page.evaluate(()=>window.__DM__.step(30, 0.05));
console.log("after settle", await page.evaluate(()=>({stats:window.__DM__.stats(), shadow: window.__DM__.state.settings.shadows})));
await page.screenshot({path:"/tmp/dm2-fp.png"});

// 视角
await page.evaluate(()=>{window.__DM__.toggleView(); window.__DM__.step(25, 0.05);});
console.log("tp", await page.evaluate(()=>({blend:window.__DM__.cameraRig.blend, view:window.__DM__.state.view, cam:window.__DM__.cameraRig.camera.position.toArray()})));
await page.screenshot({path:"/tmp/dm2-tp.png"});
await page.evaluate(()=>{window.__DM__.toggleView(); window.__DM__.step(20, 0.05);});

// 近战拆地
const melee = await page.evaluate(()=>{
  window.__DM__.setTool(0);
  window.__DM__.aimAt(63.5, 8.5, 84.2);
  const r = window.__DM__.fire();
  window.__DM__.step(20, 0.05);
  return { r, s: window.__DM__.stats(), blocks: [8,9].map(y=>window.__DM__.blockAt(63,y,84)) };
});
console.log("melee", melee);
await page.screenshot({path:"/tmp/dm2-melee.png"});

// 火箭
const rocket = await page.evaluate(()=>{
  window.__DM__.setTool(1);
  window.__DM__.aimAt(64, 12, 47);
  const r = window.__DM__.fire();
  window.__DM__.step(90, 0.05);
  return { r, s: window.__DM__.stats(), wall: [10,11,12,13].map(y=>window.__DM__.blockAt(64,y,47)) };
});
console.log("rocket", rocket);
await page.screenshot({path:"/tmp/dm2-rocket.png"});
await page.evaluate(()=>window.__DM__.step(60, 0.05));
console.log("settle2", await page.evaluate(()=>window.__DM__.stats()));
console.log("errors", errors);
await browser.close(); server.close();
