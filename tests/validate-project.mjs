import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  ITEMS, ITEM_BY_ID, FEATURES, QUESTS, RECIPES, LANDMARKS
} from "../src/content.js";
import { tickSurvival } from "../src/systems/survival.js";

const unique=(values,label)=>assert.equal(new Set(values).size,values.length,label+" must be unique");

unique(ITEMS.map((item)=>item.id),"Item IDs");
unique(FEATURES.map((feature)=>feature.id),"Feature IDs");
unique(QUESTS.map((quest)=>quest.id),"Quest IDs");
unique(QUESTS.map((quest)=>quest.title),"Quest titles");
unique(QUESTS.map((quest)=>quest.description),"Quest descriptions");
unique(RECIPES.map((recipe)=>recipe.id),"Recipe IDs");
unique(LANDMARKS.map((landmark)=>landmark.id),"Landmark IDs");

assert.equal(ITEMS.length,81,"Expected 81 catalogue items.");
assert.equal(FEATURES.length,100,"Expected 100 feature catalogue entries.");
assert.equal(QUESTS.length,100,"Expected 100 authored quest entries.");
assert.equal(QUESTS.filter((quest)=>quest.type==="story").length,12,"Expected twelve story chapters.");
assert.equal(QUESTS.filter((quest)=>quest.type==="side").length,88,"Expected 88 side quests.");
assert.ok(ITEMS.length+FEATURES.length+QUESTS.length>=250,"Catalogue should exceed 250 entries.");
assert.ok(FEATURES.some((feature)=>feature.status==="planned"),"Roadmap items must be visibly distinguished from implemented systems.");
assert.ok(FEATURES.some((feature)=>feature.status==="available"),"Implemented systems must be marked as available.");
for(const feature of FEATURES){
  assert.ok(["available","planned"].includes(feature.status),"Feature status must be explicit.");
  assert.ok(feature.description.trim().length>0,"Features require a description.");
}
for(const item of ITEMS){
  assert.ok(item.name.trim()&&item.description.trim(),"Every item needs a name and description.");
}
for(const quest of QUESTS){
  assert.ok(quest.amount>0&&quest.rewardXP>=0,"Quest amounts and rewards must be valid.");
  assert.ok(quest.description.trim(),"Quest descriptions are required.");
}
for(const recipe of RECIPES){
  assert.ok(ITEM_BY_ID[recipe.output],"Unknown recipe output: "+recipe.id);
  assert.ok(recipe.amount>0,"Recipe output amount must be positive.");
  for(const [ingredient,amount] of Object.entries(recipe.ingredients)){
    assert.ok(ITEM_BY_ID[ingredient],"Unknown ingredient "+ingredient+" in "+recipe.id);
    assert.ok(amount>0,"Recipe ingredient amounts must be positive.");
  }
}
for(const landmark of LANDMARKS){
  assert.ok(Number.isFinite(landmark.x)&&Number.isFinite(landmark.z),"Landmark coordinates must be finite.");
  assert.ok(landmark.radius>0,"Landmark radius must be positive.");
}
const story=QUESTS.filter((quest)=>quest.type==="story");
assert.deepEqual(story.filter((quest)=>quest.chapter===1||quest.chapter===2||quest.chapter===11).map((quest)=>quest.objectiveType),["interact","interact","interact"]);
assert.deepEqual(story.filter((quest)=>quest.objectiveType==="interact").map((quest)=>quest.target),["crash-radio","ranger-map","relay-console"]);
for(const quest of QUESTS){
  if(quest.objectiveType==="collect")assert.ok(ITEM_BY_ID[quest.target],"Missing collect item for "+quest.id);
  if(quest.objectiveType==="craft")assert.ok(RECIPES.some((recipe)=>recipe.output===quest.target),"Missing recipe for "+quest.id);
  if(quest.objectiveType==="discover")assert.ok(LANDMARKS.some((landmark)=>landmark.id===quest.target)||quest.target==="north-ridge","Missing landmark for "+quest.id);
  if(quest.objectiveType==="build")assert.ok(["campfire","lean_to","workbench","rain_collector"].includes(quest.target),"Unknown structure for "+quest.id);
  if(quest.objectiveType==="survive")assert.equal(quest.target,"minutes","Survival objectives must use minutes.");
  if(quest.objectiveType==="interact")assert.ok(["crash-radio","ranger-map","relay-console"].includes(quest.target),"Unknown story prop for "+quest.id);
}

const stable={health:100,hunger:100,thirst:100,warmth:50};
const ordinary=tickSurvival(stable,{weather:"Clear",hour:12},1);
assert.ok(ordinary.hunger<stable.hunger&&ordinary.thirst<stable.thirst,"Hunger and hydration must decrease over time.");
assert.equal(stable.hunger,100,"Survival simulation must not mutate its input.");
const rainShelter=tickSurvival({health:100,hunger:50,thirst:50,warmth:30},{weather:"Rain",hour:23,inShelter:true},1);
const rainOpen=tickSurvival({health:100,hunger:50,thirst:50,warmth:30},{weather:"Rain",hour:23},1);
assert.ok(rainShelter.warmth>rainOpen.warmth,"A lean-to should moderate warmth loss.");
const fire=tickSurvival({health:100,hunger:50,thirst:50,warmth:30},{weather:"Rain",hour:23,nearFire:true},1);
assert.ok(fire.warmth>rainShelter.warmth,"A nearby fire should restore warmth faster than a shelter.");
const collapse=tickSurvival({health:0,hunger:2,thirst:2,warmth:2},{weather:"Rain",hour:1},1);
assert.equal(collapse.knockedOut,true,"Critical survival failure should trigger recovery.");
assert.equal(collapse.health,55,"Recovery should restore the documented baseline health.");

const main=await readFile(new URL("../src/main.js",import.meta.url),"utf8");
const player=await readFile(new URL("../src/player.js",import.meta.url),"utf8");
const camera=await readFile(new URL("../src/camera.js",import.meta.url),"utf8");
const world=await readFile(new URL("../src/world.js",import.meta.url),"utf8");
const materials=await readFile(new URL("../src/graphics/materials.js",import.meta.url),"utf8");

assert.ok(main.includes("OrthographicCamera")&&main.includes("createIsometricCamera"),"Game must instantiate the fixed orthographic camera.");
assert.ok(!main.includes("PerspectiveCamera")&&!main.includes("player.look("),"Mouse orbit and perspective camera must not return.");
assert.ok(player.includes("isoForward")&&player.includes("isoRight"),"Movement must match isometric screen axes.");
assert.ok(player.includes("resolveCollisions"),"Player movement must retain obstacle collision.");
assert.ok(camera.includes("camera.lookAt"),"Camera must keep a stable focus target.");
assert.ok(world.includes("createWorldMaterials")&&world.includes("InstancedMesh"),"World should use material library and instanced ground cover.");
assert.ok(world.includes("Greywake creek ribbon"),"Creek should be a terrain-following ribbon, not a floating tube.");
assert.ok(world.includes("Greywake instanced foliage")&&world.includes("addCanopyCluster")&&world.includes("createFoliageSprayGeometry"),"Tree foliage should use shared instanced tapered leaf sprays.");
assert.ok(!world.includes("new THREE.IcosahedronGeometry(0.9,1)"),"Round icosahedron canopy clumps must not return.");
assert.ok(!world.includes("pineTierGeo")&&!world.includes("new THREE.Mesh(pineTierGeo"),"The old single-mesh cone tier tree implementation should not remain.");
assert.ok(camera.includes("const offset=new THREE.Vector3(30,26,30)"),"The 2.5D view should remain low enough to reveal tree trunks.");
assert.ok(camera.includes("let zoom=1.12"),"The fixed camera should start at a useful gameplay framing zoom.");

assert.ok(world.includes('tuftGeometry.setAttribute("color"'),"Instanced grass vertex colours must have a matching geometry attribute.");
assert.ok(world.includes("new THREE.HemisphereLight(0xd3e1d9, 0x46513d, 1.48)"),"Forest fill lighting should avoid near-black ground detail.");
assert.ok(world.includes("addInteractable")&&world.includes("relay-console"),"Story props must exist as world interactions.");
assert.ok(world.includes("collectRainwater")&&world.includes('piece.type==="rain_collector"'),"Rain collectors must accumulate and release water.");
assert.ok(main.includes('target.kind==="interactable"')&&main.includes("world.getInteracted()"),"Story interactions must affect quest state and saves.");
assert.ok(world.includes("const firstVisit=!found.used"),"Story props must allow safe reinspection.");
assert.ok(main.includes("if(result.firstVisit)xp+=24"),"Story reinspection must not repeat first-visit rewards.");
assert.ok(main.includes("version:2")&&main.includes("piece.water"),"Save schema must retain story interactions and collector contents.");
assert.ok(main.includes("dt/60"),"Minute-based quests must progress in minutes, not seconds.");
assert.ok(main.includes("function restAtCampsite")&&main.includes("durationMinutes=30"),"Campsite rest must be a real timed action.");
assert.ok(main.includes("player.setStamina(100)")&&main.includes("world.updateDaylight(gameHours)"),"Rest must restore stamina and update the day/night lighting.");
assert.ok(main.includes('recordProgress("survive","minutes",durationMinutes)'),"Rest time must count toward survival-duration quests.");
assert.ok(player.includes("setStamina(value)"),"The player controller must expose a bounded stamina restoration method.");
const campsiteFeature=FEATURES.find((feature)=>feature.name==="Campsite rest");
assert.ok(campsiteFeature&&campsiteFeature.status==="available","Campsite rest must be listed as an available feature.");
assert.ok(materials.includes("bumpMap")&&materials.includes("normalMap"),"Material library must include bump and water normal maps.");

console.log("Wildwake validation passed.");
console.log("Catalogue:",ITEMS.length,"items,",QUESTS.length,"authored quests,",FEATURES.length,"feature/roadmap entries.");
console.log("Implemented features:",FEATURES.filter((feature)=>feature.status==="available").length,"; roadmap:",FEATURES.filter((feature)=>feature.status==="planned").length);
console.log("Survival simulation, authored side quests, fixed camera, interaction props, collector storage and creek geometry contracts passed.");
