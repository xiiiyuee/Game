import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
const CHROME = "/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome";
const PORT = 4182;
const server = http.createServer((req, res) => { res.writeHead(200, {"content-type":"text/html; charset=utf-8"}); fs.createReadStream("/workspace/monday-smash/dist/index.html").pipe(res); });
await new Promise(r=>server.listen(PORT,r));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-background-timer-throttling","--disable-backgrounding-occluded-windows","--disable-renderer-backgrounding","--disable-features=CalculateNativeWinOcclusion"] });
const page = await browser.newPage();
await page.setViewport({width:1024,height:640});
page.on("pageerror", e=>console.log("PAGEERR", e.message, e.stack?.split("\n").slice(0,4).join(" | ")));
page.on("console", m=>{ if(m.type()==="error") console.log("CONSOLE", m.text().slice(0,300)); });
await page.goto(`http://localhost:${PORT}/`, {waitUntil:"load"});
await page.waitForFunction("window.__DM__ && window.__DM__.ready", {timeout:60000});
await page.evaluate(()=>{ window.__ERR__=[]; window.addEventListener("error", e=>__ERR__.push(e.message+" @"+(e.filename||"")+":"+e.lineno)); });
await page.evaluate(()=>window.__DM__.start("campus"));
await page.waitForFunction("window.__DM__.phase==='playing'",{timeout:60000});
for (let i=0;i<4;i++){
  await new Promise(r=>setTimeout(r,500));
  console.log(i, await page.evaluate(()=>({t:window.__DM__.state.playTime, fps:window.__DM__.fps, phase:window.__DM__.state.phase, view:window.__DM__.state.view, cam: window.__DM__.cameraRig.camera.position.toArray(), err: window.__ERR__.slice(0,3)})));
}
await page.evaluate(()=>window.__DM__.toggleView());
for (let i=0;i<4;i++){
  await new Promise(r=>setTimeout(r,500));
  console.log("tp",i, await page.evaluate(()=>({t:window.__DM__.state.playTime, blend:window.__DM__.cameraRig.blend, view:window.__DM__.state.view, cam: window.__DM__.cameraRig.camera.position.toArray(), err: window.__ERR__.slice(0,3)})));
}
await browser.close(); server.close();
