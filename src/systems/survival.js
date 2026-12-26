const clamp=(value,min=0,max=100)=>Math.max(min,Math.min(max,value));

/**
 * Advance the survival simulation by deltaSeconds.
 * The input state is never mutated, so the caller can apply the returned state atomically.
 */
export function tickSurvival(state,environment,deltaSeconds){
  const dt=Math.max(0,Math.min(Number.isFinite(deltaSeconds)?deltaSeconds:0,1));
  let hunger=clamp(state.hunger-dt*0.055);
  let thirst=clamp(state.thirst-dt*0.085);
  let warmth=clamp(state.warmth);
  let health=clamp(state.health);

  if(environment.nearFire||environment.inCabin){
    warmth=clamp(warmth+dt*5.8);
  }else if(environment.inShelter){
    warmth=clamp(warmth+dt*1.35);
  }else if(environment.weather==="Rain"){
    warmth=clamp(warmth-dt*0.62);
  }else if(environment.hour<6||environment.hour>19){
    warmth=clamp(warmth-dt*0.24);
  }else{
    warmth=clamp(warmth+dt*0.12);
  }

  if(environment.hasWarmLayer)warmth=clamp(warmth+dt*0.08);
  if(hunger<8)health=clamp(health-dt*0.38);
  if(thirst<8)health=clamp(health-dt*0.72);
  if(warmth<9)health=clamp(health-dt*0.5);
  if(health<100&&hunger>65&&thirst>65&&warmth>45)health=clamp(health+dt*0.12);

  if(health<=0)return {health:55,hunger:48,thirst:42,warmth:55,knockedOut:true};
  return {health,hunger,thirst,warmth,knockedOut:false};
}
