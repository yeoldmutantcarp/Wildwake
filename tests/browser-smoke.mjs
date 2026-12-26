import assert from "node:assert/strict";
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root=resolve(fileURLToPath(new URL("..",import.meta.url)));
const artifacts=resolve(root,"artifacts");
const mime={
  ".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",
  ".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",
  ".svg":"image/svg+xml",".json":"application/json",".webmanifest":"application/manifest+json"
};
const server=http.createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
    const relative=pathname==="/"?"index.html":pathname.slice(1);
    const file=resolve(root,relative);
    if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403).end("Forbidden");return;}
    const info=await stat(file);
    if(!info.isFile()){res.writeHead(404).end("Not found");return;}
    res.writeHead(200,{"content-type":mime[extname(file)]||"application/octet-stream","cache-control":"no-store"});
    res.end(await readFile(file));
  }catch{
    res.writeHead(404).end("Not found");
  }
});
await new Promise((resolvePromise,reject)=>{server.once("error",reject);server.listen(4173,"127.0.0.1",resolvePromise);});

let browser;
const failures=[];
try{
  const {mkdir}=await import("node:fs/promises");
  await mkdir(artifacts,{recursive:true});
  browser=await chromium.launch({
    headless:true,
    args:["--no-sandbox","--enable-webgl","--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader","--disable-background-timer-throttling","--disable-renderer-backgrounding","--disable-backgrounding-occluded-windows"]
  });
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  page.on("pageerror",error=>failures.push("pageerror: "+error.message));
  page.on("console",message=>{if(message.type()==="error")failures.push("console: "+message.text());});
  const response=await page.goto("http://127.0.0.1:4173/?qa=1",{waitUntil:"domcontentloaded",timeout:45000});
  assert.ok(response?.ok(),"The local game page should load successfully.");
  await page.waitForFunction(()=>window.__WILDWAKE_QA__?.ready===true,null,{timeout:60000});
  assert.equal(await page.evaluate(()=>window.__WILDWAKE_QA__.isOrthographic),true,"The rendered game should use an orthographic camera.");
  await page.screenshot({path:resolve(artifacts,"wildwake-title.png")});

  await page.locator("#play-button").click();
  await page.waitForFunction(()=>window.__WILDWAKE_QA__?.gameStarted===true);
  await page.waitForFunction(()=>!document.querySelector("#hud").classList.contains("hidden"),null,{timeout:10000});
  await page.waitForTimeout(750);
  await page.screenshot({path:resolve(artifacts,"wildwake-start-gameplay.png")});
  console.log("Ground boundary probes",JSON.stringify(await page.evaluate(()=>window.__WILDWAKE_QA__.probeGroundGrid([[1000,650],[1100,700],[1200,650],[1250,700],[1300,750],[1350,800],[1400,850],[1200,800],[1400,650],[1380,880],[1435,895],[1439,899]]))));
  await page.screenshot({path:resolve(artifacts,"wildwake-after-ground-probe.png")});

  const firstTarget=await page.evaluate(()=>window.__WILDWAKE_QA__.nearby);
  assert.equal(firstTarget?.id,"crash-radio","The start area should expose the damaged emergency radio.");
  await page.keyboard.press("e");
  await page.waitForFunction(()=>window.__WILDWAKE_QA__.interacted.includes("crash-radio"));
  assert.equal(await page.evaluate(()=>window.__WILDWAKE_QA__.storyProgress),1,"Inspecting the crash radio should complete story chapter one.");

  await page.evaluate(()=>window.__WILDWAKE_QA__.moveTo(22,16));
  await page.waitForTimeout(150);
  const mapTarget=await page.evaluate(()=>window.__WILDWAKE_QA__.nearby);
  assert.equal(mapTarget?.id,"ranger-map","The ranger map should be physically inspectable.");
  await page.keyboard.press("e");
  await page.waitForFunction(()=>window.__WILDWAKE_QA__.interacted.includes("ranger-map"));
  assert.equal(await page.evaluate(()=>window.__WILDWAKE_QA__.storyProgress),2,"Inspecting the map should complete story chapter two.");

  const xpBeforeReinspection=await page.evaluate(()=>window.__WILDWAKE_QA__.xp);
  await page.evaluate(()=>window.__WILDWAKE_QA__.moveTo(0,32));
  await page.waitForTimeout(100);
  assert.equal((await page.evaluate(()=>window.__WILDWAKE_QA__.nearby))?.id,"crash-radio","Previously inspected story props should remain available.");
  await page.keyboard.press("e");
  assert.equal(await page.evaluate(()=>window.__WILDWAKE_QA__.storyProgress),2,"Reinspection must not change completed story progress.");
  assert.equal(await page.evaluate(()=>window.__WILDWAKE_QA__.xp),xpBeforeReinspection,"Reinspection must not repeatedly award first-visit XP.");

  const safePath=await page.evaluate(()=>window.__WILDWAKE_QA__.findClearWPath());
  assert.ok(safePath,"The test scene should contain at least one clear movement route.");
  await page.evaluate(({x,z})=>window.__WILDWAKE_QA__.moveTo(x,z),safePath);
  await page.waitForFunction(()=>window.__WILDWAKE_QA__.frameCount>0,null,{timeout:10000,polling:100});
  const before=await page.evaluate(()=>window.__WILDWAKE_QA__.position);
  const countersBefore=await page.evaluate(()=>({frames:window.__WILDWAKE_QA__.frameCount,ticks:window.__WILDWAKE_QA__.gameTickCount}));
  const directionBefore=await page.evaluate(()=>window.__WILDWAKE_QA__.cameraDirection);
  await page.bringToFront();
  await page.keyboard.down("w");
  const inputRegistered=await page.evaluate(()=>({
    inputW:window.__WILDWAKE_QA__.inputW,
    paused:window.__WILDWAKE_QA__.paused,
    activePanel:window.__WILDWAKE_QA__.activePanel,
    visibility:document.visibilityState,
    focused:document.hasFocus()
  }));
  await page.evaluate(()=>window.__WILDWAKE_QA__.stepSimulation(6));
  const inputHeld=await page.evaluate(()=>window.__WILDWAKE_QA__.inputW);
  const after=await page.evaluate(()=>window.__WILDWAKE_QA__.position);
  const countersAfter=await page.evaluate(()=>({frames:window.__WILDWAKE_QA__.frameCount,ticks:window.__WILDWAKE_QA__.gameTickCount}));
  await page.keyboard.up("w");
  console.log("WASD diagnostic",JSON.stringify({safePath,before,after,inputRegistered,inputHeld,countersBefore,countersAfter,errors:failures}));
  assert.equal(inputRegistered.inputW,true,"The W keydown handler should reach the player controller.");
  assert.equal(inputHeld,true,"The W key should remain held throughout the test.");
  assert.equal(inputRegistered.paused,false,"The game should not be paused during movement QA.");
  assert.equal(inputRegistered.activePanel,null,"No panel should block movement QA.");
  assert.ok(countersAfter.ticks-countersBefore.ticks>=6,"The deterministic simulation step should advance six ticks.");
  const directionAfter=await page.evaluate(()=>window.__WILDWAKE_QA__.cameraDirection);
  assert.ok(Math.hypot(after.x-before.x,after.z-before.z)>0.8,"WASD should move the player. Start="+JSON.stringify(before)+" end="+JSON.stringify(after)+" path="+JSON.stringify(safePath));
  assert.deepEqual(directionAfter,directionBefore,"The camera bearing must not rotate while moving.");

  await page.keyboard.press("i");
  await page.waitForFunction(()=>!document.querySelector("#panel-layer").classList.contains("hidden"));
  assert.match(await page.locator("#panel-title").innerText(),/Inventory/i,"Inventory panel should open.");
  await page.keyboard.press("Escape");
  await page.waitForFunction(()=>document.querySelector("#panel-layer").classList.contains("hidden"));

  const campsite=await page.evaluate(()=>window.__WILDWAKE_QA__.prepareRestTest());
  assert.ok(campsite,"Browser QA should find a safe place to test a campfire.");
  const beforeRest=await page.evaluate(()=>({
    gameHours:window.__WILDWAKE_QA__.gameHours,
    warmth:window.__WILDWAKE_QA__.warmth,
    health:window.__WILDWAKE_QA__.health,
    hunger:window.__WILDWAKE_QA__.hunger,
    thirst:window.__WILDWAKE_QA__.thirst,
    stamina:window.__WILDWAKE_QA__.stamina,
    nearby:window.__WILDWAKE_QA__.nearby
  }));
  assert.equal(beforeRest.nearby?.kind,"build","The nearby E interaction should target the placed campfire.");
  assert.equal(beforeRest.nearby?.id,"campfire","The test campfire should be the closest interactable object.");
  await page.keyboard.press("e");
  const afterRest=await page.evaluate(()=>({
    gameHours:window.__WILDWAKE_QA__.gameHours,
    warmth:window.__WILDWAKE_QA__.warmth,
    health:window.__WILDWAKE_QA__.health,
    hunger:window.__WILDWAKE_QA__.hunger,
    thirst:window.__WILDWAKE_QA__.thirst,
    stamina:window.__WILDWAKE_QA__.stamina
  }));
  assert.ok(Math.abs(afterRest.gameHours-beforeRest.gameHours-0.5)<0.001,"Rest should advance the clock by 30 in-game minutes.");
  assert.ok(afterRest.warmth>beforeRest.warmth,"Resting beside a campfire should restore warmth.");
  assert.ok(afterRest.health>beforeRest.health,"Rest should restore some health when hunger and hydration are adequate.");
  assert.ok(afterRest.hunger<beforeRest.hunger&&afterRest.thirst<beforeRest.thirst,"Time spent resting should consume small amounts of food and water.");
  assert.equal(afterRest.stamina,100,"Rest should fully restore stamina.");
  await page.evaluate(()=>window.__WILDWAKE_QA__.save());
  const saved=await page.evaluate(()=>window.__WILDWAKE_QA__.saveState);
  assert.equal(saved.version,2,"The current save schema should be written.");
  assert.ok(saved.interacted.includes("crash-radio")&&saved.interacted.includes("ranger-map"),"Story inspections should persist in saves.");
  await page.screenshot({path:resolve(artifacts,"wildwake-gameplay.png")});

  await page.reload({waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__WILDWAKE_QA__?.ready===true,null,{timeout:60000});
  await page.locator("#continue-button").click();
  await page.waitForFunction(()=>window.__WILDWAKE_QA__?.gameStarted===true);
  await page.waitForTimeout(800);
  assert.equal(await page.evaluate(()=>window.__WILDWAKE_QA__.storyProgress),2,"Continue should restore story progress.");
  assert.ok((await page.evaluate(()=>window.__WILDWAKE_QA__.interacted)).includes("ranger-map"),"Continue should restore inspected story props.");

  assert.deepEqual(failures,[],"Browser must not emit JavaScript errors.");
  console.log("Browser smoke passed: title, WebGL scene, story prop interactions, quest progression, WASD movement, fixed camera bearing, inventory panel, local save and continue.");
}catch(error){
  console.error(error);
  if(browser){
    try{
      const pages=browser.contexts().flatMap(context=>context.pages());
      if(pages[0])await pages[0].screenshot({path:resolve(artifacts,"wildwake-failure.png")});
    }catch{}
  }
  process.exitCode=1;
}finally{
  if(browser)await browser.close();
  await new Promise(resolvePromise=>server.close(resolvePromise));
}
