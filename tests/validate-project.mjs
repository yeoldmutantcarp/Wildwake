import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  ITEMS,
  ITEM_BY_ID,
  FEATURES,
  QUESTS,
  RECIPES,
  LANDMARKS
} from "../src/content.js";

const unique = (values,label) => {
  assert.equal(new Set(values).size,values.length,label+" must have unique IDs");
};

unique(ITEMS.map((item)=>item.id),"Item catalogue");
unique(FEATURES.map((feature)=>feature.id),"Feature catalogue");
unique(QUESTS.map((quest)=>quest.id),"Quest catalogue");
unique(RECIPES.map((recipe)=>recipe.id),"Recipe catalogue");
unique(LANDMARKS.map((landmark)=>landmark.id),"Landmark catalogue");

assert.equal(ITEMS.length,81,"The item catalogue should contain 81 entries.");
assert.equal(FEATURES.length,100,"The feature catalogue should contain 100 entries.");
assert.equal(QUESTS.length,100,"The quest catalogue should contain 100 entries.");
assert.equal(QUESTS.filter((quest)=>quest.type==="story").length,12,"The story should contain 12 chapters.");
assert.equal(QUESTS.filter((quest)=>quest.type==="side").length,88,"The side catalogue should contain 88 entries.");
assert.ok(ITEMS.length+FEATURES.length+QUESTS.length>=250,"The catalogue should exceed 250 entries.");

for(const item of ITEMS){
  assert.ok(item.name.trim().length>0,"Every item requires a readable name.");
  assert.ok(item.description.trim().length>0,"Every item requires a description.");
}
for(const quest of QUESTS){
  assert.ok(quest.amount>0,"Quest amounts must be positive.");
  assert.ok(quest.rewardXP>=0,"Quest rewards cannot be negative.");
  assert.ok(quest.description.trim().length>0,"Every quest requires a description.");
}
for(const recipe of RECIPES){
  assert.ok(ITEM_BY_ID[recipe.output],"Recipe output must exist in the item catalogue: "+recipe.id);
  assert.ok(recipe.amount>0,"Recipe output amount must be positive.");
  for(const [ingredient,amount] of Object.entries(recipe.ingredients)){
    assert.ok(ITEM_BY_ID[ingredient],"Unknown recipe ingredient: "+ingredient);
    assert.ok(amount>0,"Ingredient amounts must be positive.");
  }
}
for(const landmark of LANDMARKS){
  assert.ok(Number.isFinite(landmark.x)&&Number.isFinite(landmark.z),"Landmarks require finite world coordinates.");
  assert.ok(landmark.radius>0,"Landmarks require a positive discovery radius.");
}

const main=await readFile(new URL("../src/main.js",import.meta.url),"utf8");
const player=await readFile(new URL("../src/player.js",import.meta.url),"utf8");
const camera=await readFile(new URL("../src/camera.js",import.meta.url),"utf8");
const world=await readFile(new URL("../src/world.js",import.meta.url),"utf8");
const materials=await readFile(new URL("../src/graphics/materials.js",import.meta.url),"utf8");

assert.ok(main.includes("OrthographicCamera"),"The game must use an orthographic camera.");
assert.ok(main.includes("createIsometricCamera"),"The game must use the fixed camera rig.");
assert.ok(!main.includes("PerspectiveCamera"),"The previous perspective camera must not return.");
assert.ok(!main.includes("player.look("),"Mouse-look should not spin the 2.5D world.");
assert.ok(player.includes("isoForward")&&player.includes("isoRight"),"Movement must follow isometric screen axes.");
assert.ok(player.includes("resolveCollisions"),"Player movement must retain obstacle collision.");
assert.ok(camera.includes("Orthographic")===false,"The camera rig should remain engine-version independent.");
assert.ok(camera.includes("camera.lookAt"),"The camera must keep a stable focus target.");
assert.ok(world.includes("createWorldMaterials"),"World rendering must use the material library.");
assert.ok(world.includes("InstancedMesh"),"Ground cover should use instanced rendering.");
assert.ok(materials.includes("bumpMap"),"The material library should include surface relief maps.");
assert.ok(materials.includes("normalMap"),"The water material should include a normal map.");

console.log("Wildwake project validation passed.");
console.log("Catalogue:",ITEMS.length,"items,",QUESTS.length,"quests,",FEATURES.length,"features.");
console.log("World:",LANDMARKS.length,"landmarks,",RECIPES.length,"crafting recipes.");
console.log("Camera: fixed isometric orthographic rig and screen-relative movement.");
