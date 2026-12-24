import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
const CHROME = "/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome";
const PORT = 4184;
const server = http.createServer((req, res) => { res.writeHead(200, {"content-type":"text/html; charset=utf-8"}); fs.createReadStream("/workspace/monday-smash/dist/index.html").pipe(res); });
await new Promise(r=>server.listen(PORT,r));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
await page.setViewport({width:1280,height:800});
page.on("pageerror", e=>console.log("PAGEERR", e.message));
await page.goto(`http://localhost:${PORT}/`, {waitUntil:"load"});
await page.waitForFunction("window.__DM__ && window.__DM__.ready", {timeout:60000});
await page.evaluate(()=>window.__DM__.start("campus"));
await page.waitForFunction("window.__DM__.phase==='playing'",{timeout:60000});
await page.evaluate(()=>window.__DM__.step(20, 0.05));
console.log(await page.evaluate(()=>{
  const r=window.__DM__.renderer, l=window.__DM__.light;
  return {
    shadowEnabled: r.shadowMap.enabled,
    autoUpdate: r.shadowMap.autoUpdate,
    castShadow: l.castShadow,
    intensity: l.intensity,
    map: !!l.shadow.map,
    mapSize: l.shadow.mapSize.toArray(),
    cam: [l.shadow.camera.left, l.shadow.camera.right, l.shadow.camera.near, l.shadow.camera.far],
    quality: window.__DM__.state.settings.quality,
    settingsShadows: window.__DM__.state.settings.shadows,
    calls: r.info.render.calls,
    programs: r.info.programs.length
  };
}));
await page.screenshot({path:"/tmp/dm3-fp.png"});
// 降低画质对比
await page.evaluate(()=>{ window.__DM__.applySettings({quality:"low", shadows:false}); window.__DM__.step(3, 0.05); });
console.log("low", await page.evaluate(()=>({calls:window.__DM__.renderer.info.render.calls, fps:window.__DM__.fps})));
await page.screenshot({path:"/tmp/dm3-low.png"});
await browser.close(); server.close();
