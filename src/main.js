import * as THREE from "three";
import { buildWorld } from "./world.js";
import { createPlayer } from "./player.js";
import { createIsometricCamera } from "./camera.js";
import { ITEMS, ITEM_BY_ID, FEATURES, QUESTS, RECIPES, LANDMARKS } from "./content.js";
import { tickSurvival } from "./systems/survival.js";

const canvas = document.getElementById("game-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:"high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.65));
renderer.setSize(window.innerWidth,window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-window.innerWidth/100,window.innerWidth/100,18,-18,0.1,520);
const cameraRig = createIsometricCamera(THREE,camera);
const world = buildWorld(THREE,scene,null);
const player = createPlayer(THREE,scene,world);
cameraRig.update(1,player.getPosition(),1.0);

const $ = (id) => document.getElementById(id);
const titleScreen = $("title-screen");
const loadingScreen = $("loading-screen");
const hud = $("hud");
const panelLayer = $("panel-layer");
const pauseScreen = $("pause-screen");
const panelContent = $("panel-content");
const panelTabs = $("panel-tabs");
const panelTitle = $("panel-title");
const panelKicker = $("panel-kicker");
const toastStack = $("toast-stack");

let gameStarted = false;
let paused = false;
let activePanel = null;
let activeTab = "All";
let currentNearby = null;
let lastFrame = 0;
let qaFrameCount = 0;
let qaGameTickCount = 0;
let elapsed = 0;
let gameHours = 9.5;
let gameDay = 1;
let weatherClock = 0;
let currentWeather = "Clear";
let xp = 0;
let storyProgress = 0;
let trackedQuestId = "story-01";
let inventory = {
  branch:2, stone:2, berry:2, cloth:1, fiber:2, clean_water:1
};
let questProgress = {};
let completedQuests = [];
let discovered = [];
let built = [];
let interacted = [];
let equipped = { pack:null, warmth:null, boots:null };
let health = 100, hunger = 100, thirst = 100, warmth = 84;
let saveTimer = 0;
let toastTimer = null;
let worldTimeSeconds = 0;
let firePositions = [];

const countItem = (id) => inventory[id] || 0;
const addItem = (id,amount=1) => {
  inventory[id] = Math.max(0,(inventory[id] || 0) + amount);
  if (inventory[id] === 0) delete inventory[id];
};
const itemName = (id) => ITEM_BY_ID[id]?.name || id.replaceAll("_"," ");
const escapeHTML = (text) => String(text).replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
const distance2 = (x1,z1,x2,z2) => Math.hypot(x1-x2,z1-z2);

function toast(message,accent="") {
  const node = document.createElement("div");
  node.className = "toast";
  node.innerHTML = accent ? escapeHTML(message).replace(escapeHTML(accent),"<em>"+escapeHTML(accent)+"</em>") : escapeHTML(message);
  toastStack.appendChild(node);
  while (toastStack.children.length > 3) toastStack.removeChild(toastStack.firstChild);
  setTimeout(() => node.remove(),3500);
}
function setLoading(percent,label) {
  $("loading-progress").style.width = percent + "%";
  $("loading-label").textContent = label;
}

function getQuest(id) { return QUESTS.find((q) => q.id === id); }
function questUnlocked(q) { return q.requiresStory <= storyProgress; }
function questDone(q) { return completedQuests.includes(q.id); }
function questCount() { return completedQuests.length; }
function recordProgress(type,target,amount=1) {
  for (const q of QUESTS) {
    if (questDone(q) || !questUnlocked(q)) continue;
    if (q.objectiveType !== type || q.target !== target) continue;
    const old = questProgress[q.id] || 0;
    const next = Math.min(q.amount,old + amount);
    questProgress[q.id] = next;
    if (next >= q.amount) completeQuest(q);
  }
}
function completeQuest(q) {
  if (questDone(q)) return;
  completedQuests.push(q.id);
  xp += q.rewardXP;
  toast("Quest complete: " + q.title);
  if (q.type === "story") {
    storyProgress = Math.max(storyProgress,q.chapter);
    const nextStory = QUESTS.find((entry) => entry.type === "story" && entry.chapter === storyProgress + 1);
    trackedQuestId = nextStory ? nextStory.id : trackedQuestId;
    if (storyProgress === 12) toast("The valley's final signal is within reach.");
  }
  renderTracker();
  updateHUD();
  saveGame(false);
}
function renderTracker() {
  let q = getQuest(trackedQuestId);
  if (!q || questDone(q)) q = QUESTS.find((entry) => entry.type === "story" && !questDone(entry)) || null;
  if (!q) {
    $("tracked-title").textContent = "The Valley Is Yours";
    $("tracked-description").textContent = "Explore, build, and discover what remains hidden in Greywake.";
    $("tracked-progress").style.width = "100%";
    $("tracked-count").textContent = "STORY COMPLETE";
    return;
  }
  trackedQuestId = q.id;
  const value = questProgress[q.id] || 0;
  $("tracked-title").textContent = q.title;
  $("tracked-description").textContent = q.description;
  $("tracked-progress").style.width = (100 * value / q.amount) + "%";
  $("tracked-count").textContent = Math.floor(value) + " / " + q.amount;
}

function updateHUD() {
  const setBar = (name,value) => {
    $(name+"-bar").style.width = clamp(value,0,100) + "%";
    $(name+"-value").textContent = Math.round(clamp(value,0,100));
  };
  setBar("health",health);
  setBar("stamina",player.stamina);
  setBar("hunger",hunger);
  setBar("thirst",thirst);
  $("warmth-bar").style.width = clamp(warmth,0,100) + "%";
  $("warmth-value").textContent = warmth < 25 ? "COLD" : warmth > 72 ? "WARM" : "COOL";
  const hour = Math.floor(gameHours);
  const minute = Math.floor((gameHours - hour) * 60);
  $("time-label").textContent = String(hour).padStart(2,"0") + ":" + String(minute).padStart(2,"0");
  $("day-label").textContent = "DAY " + gameDay;
  $("weather-label").textContent = currentWeather.toUpperCase();
  $("weather-icon").textContent = currentWeather === "Rain" ? "☂" : currentWeather === "Overcast" ? "☁" : "☀";
}

function saveGame(show=true) {
  const state = {
    version:2, savedAt:Date.now(), inventory, questProgress, completedQuests, discovered,
    storyProgress, trackedQuestId, xp, health, hunger, thirst, warmth, gameHours, gameDay,
    currentWeather, weatherClock, worldTimeSeconds, interacted:world.getInteracted(),
    player:player.getPosition(),
    built:built.map((entry)=>{
      const piece=world.buildPieces.find((item)=>item.type===entry.type&&Math.abs(item.x-entry.x)<0.001&&Math.abs(item.z-entry.z)<0.001);
      return {type:entry.type,x:entry.x,z:entry.z,water:piece?.water||0};
    }),
    equipped
  };
  try {
    localStorage.setItem("wildwake-save",JSON.stringify(state));
    if (show) {
      $("save-indicator").classList.add("show");
      setTimeout(() => $("save-indicator").classList.remove("show"),1800);
      toast("Journey saved locally.");
    }
  } catch (error) {
    toast("This browser could not save the journey.");
  }
}
function loadGame() {
  try {
    const raw = localStorage.getItem("wildwake-save");
    if (!raw) return false;
    const state = JSON.parse(raw);
    if (!state || ![1,2].includes(state.version)) return false;
    inventory = state.inventory || inventory;
    questProgress = state.questProgress || {};
    completedQuests = state.completedQuests || [];
    discovered = state.discovered || [];
    storyProgress = state.storyProgress || 0;
    trackedQuestId = state.trackedQuestId || "story-01";
    xp = state.xp || 0;
    health = state.health ?? 100;
    hunger = state.hunger ?? 100;
    thirst = state.thirst ?? 100;
    warmth = state.warmth ?? 84;
    gameHours = state.gameHours ?? 9.5;
    gameDay = state.gameDay ?? 1;
    equipped = state.equipped || equipped;
    interacted = Array.isArray(state.interacted)?state.interacted:[];
    world.setInteracted(interacted);
    worldTimeSeconds = Number.isFinite(state.worldTimeSeconds)?state.worldTimeSeconds:0;
    weatherClock = Number.isFinite(state.weatherClock)?state.weatherClock:0;
    if(state.currentWeather){
      currentWeather=state.currentWeather;
      world.setWeather(currentWeather);
      rain.visible=currentWeather==="Rain";
    }
    if (state.player) {
      const x = clamp(state.player.x,-world.bounds+4,world.bounds-4);
      const z = clamp(state.player.z,-world.bounds+4,world.bounds-4);
      player.root.position.set(x,world.getGroundHeight(x,z),z);
      // The player module maintains its own movement coordinates; reset and walk state are used
      // when no saved location is available. The load coordinate is applied by the setter below.
      player.setPosition?.(x,z);
    }
    if (Array.isArray(state.built)) {
      for (const piece of state.built) {
        const mesh = world.addBuilt(piece.type,piece.x,piece.z,piece.water||0);
        built.push({type:piece.type,x:piece.x,z:piece.z,mesh});
        if (piece.type === "campfire") firePositions.push({x:piece.x,z:piece.z});
      }
    }
    return true;
  } catch (error) {
    console.warn("Wildwake save could not be read",error);
    return false;
  }
}
const hasSave = (() => { try { return !!localStorage.getItem("wildwake-save"); } catch { return false; } })();
if (hasSave) $("continue-button").hidden = false;

function startGame(continueSaved=false) {
  if (gameStarted) return;
  gameStarted = true;
  titleScreen.classList.remove("screen-visible");
  loadingScreen.classList.add("screen-visible");
  setLoading(12,"Preparing the forest…");
  if (continueSaved) loadGame();
  setTimeout(() => setLoading(40,"Placing landmarks…"),140);
  setTimeout(() => setLoading(72,"Waking the wildlife…"),320);
  setTimeout(() => {
    setLoading(100,"The valley is ready.");
    loadingScreen.classList.remove("screen-visible");
    hud.classList.remove("hidden");
    renderTracker();
    updateHUD();
    toast("You are awake. Look around and find the wreckage.");
  },580);
}
function pauseGame() {
  if (!gameStarted || paused) return;
  paused = true;
  pauseScreen.classList.add("screen-visible");

}
function resumeGame() {
  paused = false;
  pauseScreen.classList.remove("screen-visible");

}
function openPanel(type) {
  if (!gameStarted || paused) return;
  activePanel = type;
  activeTab = type === "inventory" ? "All" : type === "journal" ? "All" : type === "crafting" ? "Recipes" : type === "build" ? "Structures" : type === "map" ? "Map" : "Features";
  panelLayer.classList.remove("hidden");
  renderPanel();
}
function closePanel() {
  panelLayer.classList.add("hidden");
  activePanel = null;
}
function canCraft(recipe) {
  return Object.entries(recipe.ingredients).every(([id,amount]) => countItem(id) >= amount);
}
function craft(recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return;
  if (!canCraft(recipe)) {
    toast("Not enough ingredients for " + recipe.name + ".");
    return;
  }
  for (const [id,amount] of Object.entries(recipe.ingredients)) addItem(id,-amount);
  addItem(recipe.output,recipe.amount);
  player.use();
  recordProgress("craft",recipe.output,recipe.amount);
  toast("Crafted " + recipe.name + ".");
  renderPanel();
  updateHUD();
  saveGame(false);
}
function useItem(id) {
  if (countItem(id) < 1) return;
  const item = ITEM_BY_ID[id];
  if (!item) return;
  let used = false;
  if (id === "clean_water" || id === "berry_tonic" || id === "herbal_tea") {
    thirst = clamp(thirst + (id === "clean_water" ? 34 : 22),0,100);
    if (id !== "clean_water") warmth = clamp(warmth + 8,0,100);
    used = true;
  } else if (item.type === "food") {
    hunger = clamp(hunger + (id === "mushroom_stew" || id === "cooked_meat" ? 42 : 18),0,100);
    used = true;
  } else if (id === "bandage" || id === "first_aid_kit" || id === "salve") {
    health = clamp(health + (id === "first_aid_kit" ? 60 : 28),0,100);
    used = true;
  } else if (id === "warm_cloak") {
    equipped.warmth = id;
    warmth = clamp(warmth + 8,0,100);
    used = true;
  } else if (id === "boots" || id === "backpack" || id === "gloves" || id === "raincoat") {
    equipped[item.type] = id;
    used = true;
    toast("Equipped " + item.name + ".");
  } else if (item.type === "tool" || item.type === "gear") {
    equipped.tool = id;
    used = true;
    toast(item.name + " is ready in your field kit.");
  }
  if (used) {
    if (id !== "boots" && id !== "backpack" && id !== "gloves" && id !== "raincoat" && id !== "warm_cloak" && item.type !== "tool" && item.type !== "gear") addItem(id,-1);
    updateHUD();
    renderPanel();
    saveGame(false);
  }
}
function restAtCampsite(piece){
  if(!piece||!["campfire","lean_to"].includes(piece.type))return false;
  const p=player.getPosition();
  const distance=distance2(p.x,p.z,piece.x,piece.z);
  if(distance>5.2){
    toast("Move closer to the campsite to rest.");
    return false;
  }

  const byFire=piece.type==="campfire";
  const durationMinutes=30;
  const wellSupplied=hunger>=35&&thirst>=35;
  player.setStamina(100);
  warmth=clamp(warmth+(byFire?32:20),0,100);
  hunger=clamp(hunger-2.5,0,100);
  thirst=clamp(thirst-3.5,0,100);
  if(wellSupplied)health=clamp(health+(byFire?6:4),0,100);

  gameHours+=durationMinutes/60;
  if(gameHours>=24){
    gameHours-=24;
    gameDay++;
    toast("A new day begins in Greywake.");
  }
  world.updateDaylight(gameHours);
  recordProgress("survive","minutes",durationMinutes);
  xp+=3;
  player.use();
  updateHUD();
  renderTracker();
  saveGame(false);

  const place=byFire?"beside the campfire":"under the lean-to";
  toast("You rest for 30 minutes "+place+". Stamina restored and warmth recovered.");
  return true;
}

function collectNearby() {
  const p = player.getPosition();
  const target = world.nearby(p,5.2);
  if (!target) {
    toast("Nothing close enough to interact with.");
    return;
  }
  if (target.kind === "node") {
    const node = target.data;
    if (!world.collectNode(node,worldTimeSeconds)) return;
    addItem(node.type,node.amount);
    recordProgress("collect",node.type,node.amount);
    if (node.type === "branch" || node.type === "log") recordProgress("collect","wood",node.amount);
    if (node.type === "clean_water") toast("Collected " + node.amount + " clean water.");
    else toast("Collected " + node.amount + " " + itemName(node.type) + ".");
    xp += 2;
    player.use();
    updateHUD();
    renderTracker();
    saveGame(false);
  } else if (target.kind === "landmark") {
    const l = target.data;
    discoverLandmark(l,true);
  } else if(target.kind==="interactable"){
    const result=world.interact(target.data);
    if(!result)return;
    interacted=world.getInteracted();
    recordProgress("interact",result.id,1);
    if(result.firstVisit)xp+=24;
    toast(result.firstVisit?result.message:"You check the notes again, but find nothing new.");
    updateHUD();
    renderTracker();
    saveGame(false);
  } else if (target.kind === "build") {
    const piece=target.data;
    if(piece.type==="rain_collector"){
      const amount=world.collectRainwater(piece);
      if(amount>0){
        addItem("clean_water",amount);
        recordProgress("collect","clean_water",amount);
        toast("Collected "+amount+" clean water from the rain collector.");
        updateHUD();
        saveGame(false);
      }else{
        toast(currentWeather==="Rain"?"The collector is filling. Check it again shortly.":"The collector is empty. It needs rainfall.");
      }
    }else if(piece.type==="workbench"){
      toast("The workbench is ready. Open Crafting to prepare field equipment.");
      openPanel("crafting");
    }else if(piece.type==="campfire"||piece.type==="lean_to"){
      restAtCampsite(piece);
    }
  }
}
function discoverLandmark(landmark,manual=false) {
  if (!discovered.includes(landmark.id)) {
    discovered.push(landmark.id);
    recordProgress("discover",landmark.id,1);
    if (landmark.id === "north-marker") recordProgress("discover","north-ridge",1);
    xp += 12;
    toast("Landmark discovered: " + landmark.name);
  } else if (manual) toast(landmark.description);
  if (manual) renderPanel();
}
function scanDiscoveries() {
  const p = player.getPosition();
  for (const landmark of world.landmarks) {
    if (distance2(p.x,p.z,landmark.x,landmark.z) < landmark.radius) discoverLandmark(landmark,false);
  }
}

const buildItems = [
  {type:"campfire",kit:"campfire_kit",name:"Campfire",desc:"A contained fire that restores warmth nearby."},
  {type:"lean_to",kit:"lean_to_kit",name:"Lean-to Shelter",desc:"A simple shelter for wet or cold weather."},
  {type:"workbench",kit:"workbench_kit",name:"Field Workbench",desc:"A sturdy surface for the expedition's crafting work."},
  {type:"rain_collector",kit:"rain_collector_kit",name:"Rain Collector",desc:"A small collector for catching rainfall."}
];
function placeBuild(type) {
  const entry = buildItems.find((b) => b.type === type);
  if (!entry) return;
  if (countItem(entry.kit) < 1) {
    toast("Craft a " + entry.name + " kit first.");
    return;
  }
  const p = player.getPosition();
  const forwardX = -Math.sin(player.yaw), forwardZ = -Math.cos(player.yaw);
  const x = p.x + forwardX * 4.4;
  const z = p.z + forwardZ * 4.4;
  if (Math.abs(x) > world.bounds-5 || Math.abs(z) > world.bounds-5) {
    toast("There is not enough room here.");
    return;
  }
  if (Math.hypot(x+17,z+45) < 31) {
    toast("Choose a dry, stable place away from the lake.");
    return;
  }
  if (world.colliders.some((c) => distance2(x,z,c.x,c.z) < c.radius + 2.5)) {
    toast("The ground is obstructed. Find a clearer spot.");
    return;
  }
  const mesh = world.addBuilt(type,x,z);
  addItem(entry.kit,-1);
  built.push({type,x,z,mesh});
  if (type === "campfire") firePositions.push({x,z});
  recordProgress("build",type,1);
  toast("Built " + entry.name + ".");
  player.use();
  renderPanel();
  saveGame(false);
}
function renderTabs(tabs) {
  panelTabs.innerHTML = tabs.map((tab) => '<button class="panel-tab '+(activeTab===tab?'active':'')+'" data-tab="'+escapeHTML(tab)+'">'+escapeHTML(tab.toUpperCase())+'</button>').join("");
  panelTabs.querySelectorAll("[data-tab]").forEach((button) => button.addEventListener("click",() => {
    activeTab = button.dataset.tab;
    renderPanel();
  }));
}
function renderInventory() {
  const categories = ["All","Resources","Food","Gear","Tools","Quest"];
  renderTabs(categories);
  const visible = Object.entries(inventory).filter(([id,count]) => {
    const item = ITEM_BY_ID[id];
    if (!item || count < 1) return false;
    if (activeTab === "All") return true;
    if (activeTab === "Resources") return item.type === "resource";
    if (activeTab === "Food") return item.type === "food" || item.type === "supply" || item.type === "medical";
    if (activeTab === "Gear") return item.type === "gear";
    if (activeTab === "Tools") return item.type === "tool" || item.type === "build";
    if (activeTab === "Quest") return item.type === "quest" || item.type === "collectible";
    return true;
  });
  if (!visible.length) {
    panelContent.innerHTML = '<div class="empty-state">Your field kit is quiet in this category.<br>Explore the valley and gather supplies to fill it.</div>';
    return;
  }
  panelContent.innerHTML = '<p class="section-label">FIELD KIT · '+visible.length+' STACKS</p><div class="item-grid">'+visible.map(([id,count]) => {
    const item = ITEM_BY_ID[id];
    const usable = item.type === "food" || item.type === "medical" || id === "clean_water" || id === "warm_cloak" || item.type === "tool" || item.type === "gear";
    return '<div class="item-card"><span class="item-count">×'+count+'</span><span class="item-icon">'+item.icon+'</span><strong>'+escapeHTML(item.name)+'</strong><small>'+escapeHTML(item.description)+'</small>'+(usable?'<button class="item-action" data-use="'+id+'">'+(item.type==="tool"||item.type==="gear"?"EQUIP / READY":"USE")+'</button>':'')+'</div>';
  }).join("")+'</div>';
  panelContent.querySelectorAll("[data-use]").forEach((button) => button.addEventListener("click",() => useItem(button.dataset.use)));
}
function questCard(q) {
  const locked = !questUnlocked(q);
  const done = questDone(q);
  const amount = q.amount;
  const value = questProgress[q.id] || 0;
  const pct = Math.min(100,value/amount*100);
  const label = q.type === "story" ? "STORY · CHAPTER "+q.chapter : "SIDE EXPEDITION";
  return '<div class="list-card"><div class="list-card-top"><strong>'+escapeHTML(q.title)+'</strong><span class="pill '+(done?'complete':'')+'">'+(done?'COMPLETE':locked?'LOCKED':label)+'</span></div><p>'+escapeHTML(q.description)+'</p><small>'+escapeHTML(q.objectiveType.toUpperCase())+' · '+Math.floor(value)+' / '+amount+' · '+q.rewardXP+' XP</small><div class="quest-progress"><span style="width:'+pct+'%"></span></div><div style="display:flex;justify-content:flex-end;margin-top:9px"><button data-track="'+q.id+'" '+(locked||done?'disabled':'')+'>'+(trackedQuestId===q.id?'TRACKING':'TRACK QUEST')+'</button></div></div>';
}
function renderJournal() {
  renderTabs(["All","Story","Side","Discoveries","Field Guide"]);
  if (activeTab === "Discoveries") {
    const places = world.landmarks.filter((l) => discovered.includes(l.id));
    panelContent.innerHTML = '<div class="journal-summary"><div class="summary-stat"><b>'+discovered.length+'</b><small>DISCOVERED</small></div><div class="summary-stat"><b>'+world.landmarks.length+'</b><small>LANDMARKS</small></div><div class="summary-stat"><b>'+xp+'</b><small>FIELD XP</small></div></div><p class="section-label">PLACES RECORDED</p>'+(places.length?'<div class="discovery-list">'+places.map((p)=>'<div class="list-card"><strong>⌖ '+escapeHTML(p.name)+'</strong><p>'+escapeHTML(p.description)+'</p></div>').join("")+'</div>':'<div class="empty-state">No landmarks recorded yet. Follow the trails and explore the marked valley.</div>');
  } else if (activeTab === "Field Guide") {
    const availableFeatures=FEATURES.filter((feature)=>feature.status==="available").length;
    panelContent.innerHTML = '<div class="journal-summary"><div class="summary-stat"><b>'+ITEMS.length+'</b><small>ITEMS</small></div><div class="summary-stat"><b>'+QUESTS.length+'</b><small>QUESTS</small></div><div class="summary-stat"><b>'+availableFeatures+'/100</b><small>AVAILABLE FEATURES</small></div></div><p class="section-label">FIELD GUIDE · '+(ITEMS.length+QUESTS.length+FEATURES.length)+' CATALOGUE ENTRIES</p><div class="recipe-list">'+FEATURES.map((f)=>'<div class="list-card"><div class="list-card-top"><strong>'+escapeHTML(f.id.slice(-3))+' · '+escapeHTML(f.name)+'</strong><span class="pill '+(f.status==="available"?"complete":"")+'">'+(f.status==="available"?"AVAILABLE":"ROADMAP")+'</span></div><p>'+escapeHTML(f.description)+'</p></div>').join("")+'</div>';
  } else {
    const quests = QUESTS.filter((q) => activeTab === "All" || (activeTab === "Story" ? q.type === "story" : q.type === "side"));
    const storyDone = QUESTS.filter((q) => q.type === "story" && questDone(q)).length;
    const sideDone = QUESTS.filter((q) => q.type === "side" && questDone(q)).length;
    panelContent.innerHTML = '<div class="journal-summary"><div class="summary-stat"><b>'+storyDone+'/12</b><small>STORY</small></div><div class="summary-stat"><b>'+sideDone+'/88</b><small>SIDE QUESTS</small></div><div class="summary-stat"><b>'+xp+'</b><small>FIELD XP</small></div></div><p class="section-label">'+(activeTab==="All"?"EXPEDITION ARCHIVE":activeTab.toUpperCase()+" JOURNAL")+' · '+quests.length+' ENTRIES</p><div class="quest-list">'+quests.map(questCard).join("")+'</div>';
    panelContent.querySelectorAll("[data-track]").forEach((button) => button.addEventListener("click",() => {
      trackedQuestId=button.dataset.track;
      renderTracker();
      renderPanel();
      toast("Quest tracking updated.");
    }));
  }
}
function renderCrafting() {
  renderTabs(["Recipes"]);
  panelContent.innerHTML = '<p class="section-label">FIELD CRAFTING · '+RECIPES.length+' RECIPES</p><div class="recipe-list">'+RECIPES.map((r) => {
    const ready = canCraft(r);
    const ingredients = Object.entries(r.ingredients).map(([id,n]) => itemName(id)+" ×"+n+" <span style=\"color:"+(countItem(id)>=n?"#b8d795":"#d88d78")+"\">("+countItem(id)+")</span>").join(" · ");
    const item = ITEM_BY_ID[r.output];
    return '<div class="list-card"><div class="list-card-top"><strong>'+(item?.icon||"⚒")+' '+escapeHTML(r.name)+'</strong><span class="pill">'+(ready?'READY':'NEEDS SUPPLIES')+'</span></div><p>'+escapeHTML(r.description)+'</p><small>'+ingredients+'</small><div style="display:flex;justify-content:flex-end;margin-top:10px"><button data-craft="'+r.id+'" '+(ready?'':'disabled')+'>CRAFT ×'+r.amount+'</button></div></div>';
  }).join("")+'</div>';
  panelContent.querySelectorAll("[data-craft]").forEach((button) => button.addEventListener("click",() => craft(button.dataset.craft)));
}
function renderBuild() {
  renderTabs(["Structures"]);
  panelContent.innerHTML = '<p class="section-label">CAMPSITE CONSTRUCTION · BUILT '+built.length+'</p><div class="recipe-list">'+buildItems.map((b) => {
    const ready = countItem(b.kit)>0;
    const icon = ITEM_BY_ID[b.kit]?.icon || "⌂";
    return '<div class="list-card"><div class="list-card-top"><strong>'+icon+' '+escapeHTML(b.name)+'</strong><span class="pill">'+(ready?'KIT READY':'KIT REQUIRED')+'</span></div><p>'+escapeHTML(b.desc)+'</p><small>'+escapeHTML(itemName(b.kit))+' · OWNED '+countItem(b.kit)+'</small><div style="display:flex;justify-content:flex-end;margin-top:10px"><button data-build="'+b.type+'" '+(ready?'':'disabled')+'>PLACE AHEAD</button></div></div>';
  }).join("")+'</div><p class="section-label" style="margin-top:22px">PLACEMENT TIP</p><p style="font-size:11px;line-height:1.7;color:#aebdb1">Move to a clear, dry patch and face the direction where you want to build. Structures have collision and cannot be placed on top of trees, rocks, or other obstacles.</p>';
  panelContent.querySelectorAll("[data-build]").forEach((button) => button.addEventListener("click",() => placeBuild(button.dataset.build)));
}
function renderMap() {
  renderTabs(["Map"]);
  const p=player.getPosition();
  const px=clamp((p.x+140)/280*100,0,100);
  const pz=clamp((p.z+140)/280*100,0,100);
  const markers=world.landmarks.map((l)=>{
    const left=(l.x+140)/280*100, top=(l.z+140)/280*100;
    return '<span class="map-marker" title="'+escapeHTML(l.name)+'" style="left:'+left+'%;top:'+top+'%;opacity:'+(discovered.includes(l.id)?1:0.42)+'"></span>';
  }).join("");
  panelContent.innerHTML = '<p class="section-label">GREYWAKE VALLEY · EXPEDITION MAP</p><div class="map-card"><div class="map-lake"></div>'+markers+'<span class="map-marker player" title="Your position" style="left:'+px+'%;top:'+pz+'%"></span></div><div class="map-legend"><span>YOU</span><span>LANDMARKS</span></div><p style="font-size:10px;color:#a7b7aa;line-height:1.7;margin-top:18px">The map fills in as you discover the valley. Your current position is shown in white; discovered points are highlighted in gold.</p><p class="section-label" style="margin-top:18px">DISCOVERED LOCATIONS · '+discovered.length+'/'+world.landmarks.length+'</p><div class="discovery-list">'+world.landmarks.filter((l)=>discovered.includes(l.id)).map((l)=>'<div class="list-card"><strong>⌖ '+escapeHTML(l.name)+'</strong><small>'+Math.round(distance2(p.x,p.z,l.x,l.z))+' m from here</small></div>').join("")+'</div>';
}
function renderPanel() {
  if (!activePanel) return;
  const settings = {
    inventory:["FIELD KIT","Inventory"],
    journal:["FIELD ARCHIVE","Journal"],
    crafting:["FIELD WORKSHOP","Crafting"],
    build:["CAMPSITE","Build"],
    map:["GREYWAKE ATLAS","Map"],
    "field-guide":["EXPEDITION ARCHIVE","Field Guide"]
  };
  panelKicker.textContent=settings[activePanel]?.[0]||"FIELD ARCHIVE";
  panelTitle.textContent=settings[activePanel]?.[1]||activePanel;
  if (activePanel === "inventory") renderInventory();
  else if (activePanel === "journal" || activePanel==="field-guide") {
    if (activePanel==="field-guide") activeTab="Field Guide";
    renderJournal();
  } else if (activePanel === "crafting") renderCrafting();
  else if (activePanel === "build") renderBuild();
  else if (activePanel === "map") renderMap();
}

function makeRain() {
  const count=720;
  const geo=new THREE.BufferGeometry();
  const data=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    data[i*3]=(Math.random()-0.5)*55;
    data[i*3+1]=Math.random()*28;
    data[i*3+2]=(Math.random()-0.5)*55;
  }
  geo.setAttribute("position",new THREE.BufferAttribute(data,3));
  const mat=new THREE.PointsMaterial({color:0xd4e6e8,size:0.085,transparent:true,opacity:0.5,depthWrite:false});
  const points=new THREE.Points(geo,mat);
  points.visible=false;
  scene.add(points);
  return points;
}
const rain = makeRain();
function setWeather(next) {
  currentWeather=next;
  world.setWeather(next);
  rain.visible=next==="Rain";
  toast("Weather shifting: "+next.toLowerCase()+".");
  updateHUD();
}
function updateRain(dt) {
  if (!rain.visible) return;
  const p=player.getPosition();
  rain.position.set(p.x,0,p.z);
  const a=rain.geometry.attributes.position;
  for(let i=0;i<a.count;i++){
    let y=a.getY(i)-dt*25;
    let x=a.getX(i),z=a.getZ(i);
    if(y<0){y=20+Math.random()*10;x=(Math.random()-0.5)*55;z=(Math.random()-0.5)*55;}
    a.setXYZ(i,x,y,z);
  }
  a.needsUpdate=true;
}
function nearestFireDistance(p) {
  if (!firePositions.length) return Infinity;
  return Math.min(...firePositions.map((f)=>distance2(p.x,p.z,f.x,f.z)));
}
function updateSurvival(dt) {
  const p=player.getPosition();
  const nearFire=nearestFireDistance(p)<8;
  const inCabin=distance2(p.x,p.z,26,8)<7.5;
  const inShelter=world.buildPieces.some((piece)=>piece.type==="lean_to"&&distance2(p.x,p.z,piece.x,piece.z)<7);
  const result=tickSurvival(
    {health,hunger,thirst,warmth},
    {nearFire,inCabin,inShelter,weather:currentWeather,hour:gameHours,hasWarmLayer:equipped.warmth==="warm_cloak"},
    dt
  );
  ({health,hunger,thirst,warmth}=result);
  recordProgress("survive","minutes",dt/60);
  if(result.knockedOut){
    player.reset();
    toast("You wake at the ranger cabin after a difficult night.");
  }
}

function startOrContinue() {
  if(gameStarted)return;
  startGame(false);
}
$("play-button").addEventListener("click",startOrContinue);
$("continue-button").addEventListener("click",() => { if(gameStarted)return; startGame(true); });
$("pause-button").addEventListener("click",pauseGame);
$("resume-button").addEventListener("click",resumeGame);
$("save-button").addEventListener("click",() => saveGame(true));
$("panel-close").addEventListener("click",closePanel);
panelLayer.querySelector(".panel-scrim").addEventListener("click",closePanel);
document.querySelectorAll("[data-panel]").forEach((button)=>button.addEventListener("click",()=>openPanel(button.dataset.panel)));

function onKeyDown(event) {
  const key=event.key.toLowerCase();
  if([" ","arrowup","arrowdown","arrowleft","arrowright"].includes(key)) event.preventDefault();
  if(key==="escape"){
    if(activePanel){closePanel();return;}
    if(!paused){pauseGame();return;}
    resumeGame();return;
  }
  if(!gameStarted||paused)return;
  if(activePanel)return;
  player.setInput(key,true);
  if(event.repeat)return;
  if(key==="e")collectNearby();
  else if(key==="i")openPanel("inventory");
  else if(key==="j")openPanel("journal");
  else if(key==="c")openPanel("crafting");
  else if(key==="b")openPanel("build");
  else if(key==="m")openPanel("map");
  else if(key==="p")pauseGame();
}
function onKeyUp(event) {
  player.setInput(event.key.toLowerCase(),false);
}
window.addEventListener("keydown",onKeyDown);
window.addEventListener("keyup",onKeyUp);
window.addEventListener("blur",()=>{for(const k of Object.keys({w:1,a:1,s:1,d:1,shift:1," ":1}))player.setInput(k,false);});
canvas.addEventListener("contextmenu",(event)=>event.preventDefault());
window.addEventListener("wheel",(event)=>{
  if(gameStarted&&!activePanel)cameraRig.changeZoom(event.deltaY>0?-.045:.045);
},{passive:true});

window.addEventListener("resize",()=>{
  cameraRig.resize(window.innerWidth,window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.65));
  renderer.setSize(window.innerWidth,window.innerHeight);
});

function updateGame(dt) {
  if(!gameStarted||paused||activePanel)return;
  qaGameTickCount++;
  elapsed+=dt;
  worldTimeSeconds+=dt;
  const playerState=player.update(dt,camera,elapsed*1000,cameraRig);
  gameHours+=dt*0.035;
  if(gameHours>=24){gameHours-=24;gameDay++;toast("Day "+gameDay+" in Greywake.");}
  world.updateDaylight(gameHours);
  world.update(dt,elapsed*1000,player.getPosition());
  world.respawnNodes(worldTimeSeconds);
  updateRain(dt);
  weatherClock+=dt;
  if(weatherClock>210){
    weatherClock=0;
    const roll=Math.random();
    setWeather(roll<0.22?"Rain":roll<0.48?"Overcast":"Clear");
  }
  updateSurvival(dt);
  scanDiscoveries();
  const p=player.getPosition();
  currentNearby=world.nearby(p,5.2);
  const prompt=$("interaction-prompt");
  if(currentNearby){
    prompt.classList.remove("hidden");
    $("interaction-label").textContent=currentNearby.label;
  } else prompt.classList.add("hidden");
  saveTimer+=dt;
  if(saveTimer>50){saveTimer=0;saveGame(false);}
  if(Math.floor(elapsed)%4===0&&Math.floor(elapsed)!==Math.floor(elapsed-dt))updateHUD();
  if(activePanel)renderPanel();
}

if(new URLSearchParams(window.location.search).has("qa")){
  Object.defineProperty(window,"__WILDWAKE_QA__",{
    configurable:false,
    enumerable:false,
    value:Object.freeze({
      get ready(){return camera.isOrthographicCamera&&world.interactables.length===3;},
      get gameStarted(){return gameStarted;},
      get paused(){return paused;},
      get activePanel(){return activePanel;},
      get inputW(){return player.isInputDown("w");},
      get frameCount(){return qaFrameCount;},
      get gameTickCount(){return qaGameTickCount;},
      get gameHours(){return gameHours;},
      get warmth(){return warmth;},
      get health(){return health;},
      get hunger(){return hunger;},
      get thirst(){return thirst;},
      get stamina(){return player.stamina;},
      prepareRestTest(){
        const origin=player.getPosition();
        const directions=[[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]];
        for(const [dx,dz] of directions){
          for(const distance of [7,9,11,13]){
            const fireX=origin.x+dx*distance;
            const fireZ=origin.z+dz*distance;
            const playerX=fireX-dx*2.7;
            const playerZ=fireZ-dz*2.7;
            if(!player.canOccupy(fireX,fireZ)||!player.canOccupy(playerX,playerZ))continue;
            const existing=world.nearby({x:playerX,z:playerZ},5.2);
            if(existing&&existing.distance<2.55)continue;
            const mesh=world.addBuilt("campfire",fireX,fireZ);
            built.push({type:"campfire",x:fireX,z:fireZ,mesh});
            firePositions.push({x:fireX,z:fireZ});
            player.setPosition(playerX,playerZ);
            player.setStamina(12);
            health=70;
            hunger=70;
            thirst=70;
            warmth=20;
            cameraRig.update(0.05,player.getPosition(),1.0);
            updateHUD();
            const target=world.nearby(player.getPosition(),5.2);
            if(target?.kind==="build"&&target.data.type==="campfire"){
              return {fire:{x:fireX,z:fireZ},player:{x:playerX,z:playerZ},nearby:target.label};
            }
          }
        }
        return null;
      },
      stepSimulation(count=1){
        const steps=Math.max(1,Math.min(12,Math.floor(count)||1));
        for(let index=0;index<steps;index++){
          updateGame(0.05);
          renderer.render(scene,camera);
        }
        return {position:player.getPosition(),ticks:qaGameTickCount};
      },
      probeGroundGrid(points=[]){
        camera.updateMatrixWorld(true);
        const rect=canvas.getBoundingClientRect();
        const gl=renderer.getContext();
        const raycaster=new THREE.Raycaster();
        renderer.render(scene,camera);
        return points.map(([clientX,clientY])=>{
          const ndc=new THREE.Vector2(
            ((clientX-rect.left)/rect.width)*2-1,
            -(((clientY-rect.top)/rect.height)*2-1)
          );
          raycaster.setFromCamera(ndc,camera);
          const hits=raycaster.intersectObject(world.terrain,false);
          const rayOrigin=raycaster.ray.origin.clone();
          const rayDirection=raycaster.ray.direction.clone();
          const flatPoint=raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),new THREE.Vector3());
          const gapAt=(distance)=>{
            const x=rayOrigin.x+rayDirection.x*distance;
            const y=rayOrigin.y+rayDirection.y*distance;
            const z=rayOrigin.z+rayDirection.z*distance;
            return y-world.heightAt(x,z);
          };
          let analyticGround=null;
          let previousDistance=0;
          let previousGap=gapAt(previousDistance);
          for(let distance=1;distance<=520;distance+=1){
            const currentGap=gapAt(distance);
            if(previousGap>=0&&currentGap<=0){
              let low=previousDistance,high=distance;
              for(let iteration=0;iteration<24;iteration++){
                const middle=(low+high)*0.5;
                if(gapAt(middle)>0)low=middle;else high=middle;
              }
              const hitDistance=(low+high)*0.5;
              analyticGround=[
                rayOrigin.x+rayDirection.x*hitDistance,
                rayOrigin.y+rayDirection.y*hitDistance,
                rayOrigin.z+rayDirection.z*hitDistance
              ].map(value=>Number(value.toFixed(2)));
              break;
            }
            previousDistance=distance;
            previousGap=currentGap;
          }
          const x=Math.max(0,Math.min(canvas.width-1,Math.floor((clientX-rect.left)/rect.width*canvas.width)));
          const y=Math.max(0,Math.min(canvas.height-1,Math.floor((rect.bottom-clientY)/rect.height*canvas.height)));
          const pixel=new Uint8Array(4);
          gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
          return {
            screen:[clientX,clientY],
            hit:hits[0]?hits[0].point.toArray().map(value=>Number(value.toFixed(2))):null,
            rayOrigin:rayOrigin.toArray().map(value=>Number(value.toFixed(2))),
            rayDirection:rayDirection.toArray().map(value=>Number(value.toFixed(3))),
            flatGround:flatPoint?flatPoint.toArray().map(value=>Number(value.toFixed(2))):null,
            analyticGround,
            terrainHalfExtent:world.terrainSize*0.5,
            pixel:Array.from(pixel)
          };
        });
      },
      get isOrthographic(){return camera.isOrthographicCamera;},
      get position(){return player.getPosition();},
      get cameraDirection(){return cameraRig.direction.toArray();},
      get storyProgress(){return storyProgress;},
      get xp(){return xp;},
      get interacted(){return world.getInteracted();},
      findClearWPath(){
        const step=0.3;
        for(let z=-76;z<=76;z+=4){
          for(let x=-76;x<=76;x+=4){
            let clear=true;
            for(let index=0;index<=10;index++){
              if(!player.canOccupy(x-step*index,z-step*index)){clear=false;break;}
            }
            if(clear)return {x,z};
          }
        }
        return null;
      },
      get nearby(){
        const target=world.nearby(player.getPosition(),5.2);
        return target?{kind:target.kind,id:target.data.id||target.data.type||target.data.id,label:target.label}:null;
      },
      moveTo(x,z){player.setPosition(x,z);cameraRig.update(0.05,player.getPosition(),1.0);},
      save(){saveGame(false);},
      get saveState(){try{return JSON.parse(localStorage.getItem("wildwake-save")||"null");}catch{return null;}}
    })
  });
}

function animate(now) {
  requestAnimationFrame(animate);
  qaFrameCount++;
  const dt=lastFrame?Math.min((now-lastFrame)/1000,0.05):0;
  lastFrame=now;
  if(gameStarted&&!paused&&!activePanel)updateGame(dt);
  renderer.render(scene,camera);
}
requestAnimationFrame(animate);

// Intro state is rendered behind the title overlay, so the start screen always has a live scene.
world.updateDaylight(gameHours);
updateHUD();
renderTracker();

const totalCatalog=ITEMS.length+QUESTS.length+FEATURES.length;
console.info("Wildwake ready",{
  items:ITEMS.length,quests:QUESTS.length,features:FEATURES.length,totalCatalog,
  landmarks:LANDMARKS.length,recipes:RECIPES.length
});
if(totalCatalog<251)console.warn("The content catalogue should exceed 250 entries.");
