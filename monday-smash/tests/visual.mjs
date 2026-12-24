import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
const CHROME = "/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome";
const PORT = 4187;
const server = http.createServer((req, res) => { res.writeHead(200, {"content-type":"text/html; charset=utf-8"}); fs.createReadStream("/workspace/monday-smash/dist/index.html").pipe(res); });
await new Promise(r=>server.listen(PORT,r));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
await page.setViewport({width:1440,height:900});
page.on("pageerror", e=>console.log("PAGEERR", e.message));
await page.goto(`http://localhost:${PORT}/`, {waitUntil:"load"});
await page.waitForFunction("window.__DM__ && window.__DM__.ready", {timeout:60000});
await page.screenshot({path:"/tmp/v-menu.png"});
await page.evaluate(()=>window.__DM__.start("campus"));
await page.waitForFunction("window.__DM__.phase==='playing'",{timeout:60000});
await page.evaluate(()=>window.__DM__.step(15,0.05));
await page.screenshot({path:"/tmp/v-fp.png"});
for (let i=0;i<5;i++){
  await page.evaluate((i)=>{ window.__DM__.setTool(i); window.__DM__.step(2,0.05); }, i);
  await page.screenshot({path:`/tmp/v-tool${i}.png`});
}
await page.evaluate(()=>{ window.__DM__.setTool(0); window.__DM__.toggleView(); window.__DM__.step(20,0.05); });
await page.screenshot({path:"/tmp/v-tp.png"});
await page.keyboard.down("KeyW");
await page.evaluate(()=>window.__DM__.step(8,0.05));
await page.screenshot({path:"/tmp/v-tpwalk.png"});
await page.keyboard.up("KeyW");
// 建造预览
await page.evaluate(()=>{
  window.__DM__.toggleBuild();
  window.__DM__.selectPalette(3);
  window.__DM__.teleport(62,9.2,80);
  window.__DM__.aimAt(62,8.5,77);
  window.__DM__.step(5,0.05);
});
await page.screenshot({path:"/tmp/v-build.png"});
await page.evaluate(()=>{ window.__DM__.toggleBuild(); window.__DM__.toggleView(); window.__DM__.step(15,0.05); });
// 空中爆炸瞬间
await page.evaluate(()=>{
  window.__DM__.teleport(64,9.2,58);
  window.__DM__.setTool(1);
  window.__DM__.aimAt(64,12,47);
  window.__DM__.fire();
  window.__DM__.step(42,0.05);
});
await page.screenshot({path:"/tmp/v-explode.png"});
await page.evaluate(()=>window.__DM__.step(30,0.05));
// 暂停与设置
await page.evaluate(()=>window.__DM__.pause());
await page.screenshot({path:"/tmp/v-pause.png"});
await page.evaluate(()=>window.__DM__.ui?.openSettings?.());
await page.evaluate(()=>{ const b=document.getElementById("btnPauseSettings"); if(b) b.click(); });
await new Promise(r=>setTimeout(r,300));
await page.screenshot({path:"/tmp/v-settings.png"});
await page.evaluate(()=>document.getElementById("modalClose").click());
await page.evaluate(()=>document.getElementById("btnSave").click());
await new Promise(r=>setTimeout(r,300));
await page.screenshot({path:"/tmp/v-save.png"});
await page.evaluate(()=>document.getElementById("modalClose").click());
await page.evaluate(()=>{ window.__DM__.resume(); window.__DM__.teleport(64, 23, 62); window.__DM__.toggleView(); window.__DM__.aimAt(64, 8, 40); window.__DM__.step(25,0.05); });
await page.screenshot({path:"/tmp/v-aerial.png"});
await browser.close(); server.close();
