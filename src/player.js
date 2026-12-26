export function createPlayer(THREE,scene,world) {
  const materials={
    jacket:new THREE.MeshStandardMaterial({color:0x596f5d,roughness:.92}),
    jacketShade:new THREE.MeshStandardMaterial({color:0x384b40,roughness:.96}),
    jacketSeam:new THREE.MeshStandardMaterial({color:0x9eaa86,roughness:.85}),
    trousers:new THREE.MeshStandardMaterial({color:0x404943,roughness:.95}),
    trousersDark:new THREE.MeshStandardMaterial({color:0x2d3732,roughness:.96}),
    boots:new THREE.MeshStandardMaterial({color:0x44382b,roughness:.92}),
    bootSole:new THREE.MeshStandardMaterial({color:0x1e2420,roughness:1}),
    skin:new THREE.MeshStandardMaterial({color:0xc79a78,roughness:.92}),
    hair:new THREE.MeshStandardMaterial({color:0x382e28,roughness:.96}),
    pack:new THREE.MeshStandardMaterial({color:0x856747,roughness:.96}),
    packDark:new THREE.MeshStandardMaterial({color:0x594733,roughness:.95}),
    brass:new THREE.MeshStandardMaterial({color:0xb8a06a,metalness:.48,roughness:.45}),
    canvas:new THREE.MeshStandardMaterial({color:0xb5b092,roughness:1})
  };
  const root=new THREE.Group();
  const body=new THREE.Group();
  root.add(body);

  const addCapsule=(parent,radius,length,material,x,y,z,segments=8)=>{
    const mesh=new THREE.Mesh(new THREE.CapsuleGeometry(radius,length,4,segments),material);
    mesh.position.set(x,y,z);
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  };
  const addBox=(parent,width,height,depth,material,x,y,z)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),material);
    mesh.position.set(x,y,z);
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  };
  const addSphere=(parent,radius,material,x,y,z)=>{
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(radius,18,14),material);
    mesh.position.set(x,y,z);
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  };
  const addCylinder=(parent,radiusTop,radiusBottom,height,material,x,y,z,radial=10)=>{
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radiusTop,radiusBottom,height,radial),material);
    mesh.position.set(x,y,z);
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  };

  // The expedition figure is deliberately readable from the elevated fixed camera.
  addCapsule(body,.34,.72,materials.jacket,0,1.46,0,12);
  addBox(body,.67,.12,.48,materials.jacketShade,0,1.78,0);
  addBox(body,.54,.09,.43,materials.jacketSeam,0,1.82,-.01);
  addSphere(body,.245,materials.skin,0,2.27,-.02);
  addSphere(body,.26,materials.hair,0,2.44,-.035);
  addBox(body,.48,.12,.34,materials.hair,0,2.49,-.02);
  addBox(body,.47,.52,.32,materials.pack,0,1.56,.37);
  addBox(body,.5,.12,.34,materials.packDark,0,1.82,.39);
  addBox(body,.44,.13,.36,materials.packDark,0,1.31,.4);
  addBox(body,.1,.56,.1,materials.packDark,-.16,1.58,.57);
  addBox(body,.1,.56,.1,materials.packDark,.16,1.58,.57);
  addBox(body,.12,.22,.07,materials.brass,0,1.63,.58);
  addBox(body,.08,.06,.08,materials.brass,0,1.35,.59);

  const armLeft=new THREE.Group();
  armLeft.position.set(-.4,1.88,0);
  body.add(armLeft);
  addCapsule(armLeft,.13,.49,materials.jacket,0,-.29,0,8);
  addCapsule(armLeft,.105,.12,materials.skin,0,-.61,0,8);
  addBox(armLeft,.25,.06,.23,materials.jacketShade,0,-.03,0);

  const armRight=new THREE.Group();
  armRight.position.set(.4,1.88,0);
  body.add(armRight);
  addCapsule(armRight,.13,.49,materials.jacket,0,-.29,0,8);
  addCapsule(armRight,.105,.12,materials.skin,0,-.61,0,8);
  addBox(armRight,.25,.06,.23,materials.jacketShade,0,-.03,0);

  const legLeft=new THREE.Group();
  legLeft.position.set(-.18,.96,0);
  root.add(legLeft);
  addCapsule(legLeft,.16,.56,materials.trousers,0,-.28,0,9);
  addBox(legLeft,.32,.11,.48,materials.trousersDark,0,-.56,.025);
  addBox(legLeft,.34,.18,.52,materials.boots,0,-.67,-.05);
  addBox(legLeft,.35,.045,.53,materials.bootSole,0,-.77,-.05);

  const legRight=new THREE.Group();
  legRight.position.set(.18,.96,0);
  root.add(legRight);
  addCapsule(legRight,.16,.56,materials.trousers,0,-.28,0,9);
  addBox(legRight,.32,.11,.48,materials.trousersDark,0,-.56,.025);
  addBox(legRight,.34,.18,.52,materials.boots,0,-.67,-.05);
  addBox(legRight,.35,.045,.53,materials.bootSole,0,-.77,-.05);

  const hood=new THREE.Mesh(new THREE.TorusGeometry(.265,.075,8,22),materials.jacketShade);
  hood.rotation.x=Math.PI/2;
  hood.position.set(0,2.23,.035);
  body.add(hood);
  const scarf=new THREE.Mesh(new THREE.TorusGeometry(.29,.055,8,24),materials.jacketSeam);
  scarf.rotation.x=Math.PI/2;
  scarf.position.y=2.02;
  body.add(scarf);

  const shoulderPatches=[
    addBox(body,.12,.19,.025,materials.canvas,-.28,1.63,-.31),
    addBox(body,.12,.19,.025,materials.canvas,.28,1.63,-.31)
  ];
  shoulderPatches.forEach((patch)=>patch.rotation.z=-.12);

  root.traverse((object)=>{
    if(object.isMesh){
      object.castShadow=true;
      object.receiveShadow=true;
    }
  });
  root.position.set(0,world.getGroundHeight(0,32),32);
  scene.add(root);

  const keys=Object.create(null);
  const diagonal=1/Math.sqrt(2);
  const isoForward=new THREE.Vector2(-diagonal,-diagonal);
  const isoRight=new THREE.Vector2(diagonal,-diagonal);
  const velocity=new THREE.Vector2();
  const position={x:0,z:32};
  let stamina=100;
  let verticalVelocity=0;
  let grounded=true;
  let animationClock=0;
  let toolMotion=0;
  let moving=false;
  let sprinting=false;
  let heading=0;
  let lastGroundHeight=root.position.y;

  const setInput=(code,down)=>{keys[code.toLowerCase()]=down;};
  const pressed=(...codes)=>codes.some((code)=>!!keys[code]);
  const setPosition=(x,z)=>{
    position.x=x;
    position.z=z;
    root.position.set(x,world.getGroundHeight(x,z),z);
    verticalVelocity=0;
    grounded=true;
  };
  const withinBounds=(x,z)=>Math.abs(x)<world.bounds-3&&Math.abs(z)<world.bounds-3;
  const canOccupy=(x,z)=>{
    if(!withinBounds(x,z))return false;
    for(const obstacle of world.colliders){
      const dx=x-obstacle.x;
      const dz=z-obstacle.z;
      const clearance=obstacle.radius+.58;
      if(dx*dx+dz*dz<clearance*clearance)return false;
    }
    return true;
  };
  const resolveCollisions=(nextX,nextZ)=>{
    const limit=world.bounds-3;
    let x=Math.max(-limit,Math.min(limit,nextX));
    let z=Math.max(-limit,Math.min(limit,nextZ));
    for(let pass=0;pass<4;pass++){
      for(const obstacle of world.colliders){
        const dx=x-obstacle.x;
        const dz=z-obstacle.z;
        const distance=Math.hypot(dx,dz);
        const minimum=obstacle.radius+.58;
        if(distance>=minimum)continue;
        const normalX=distance>.001?dx/distance:1;
        const normalZ=distance>.001?dz/distance:0;
        const push=minimum-distance+.015;
        x+=normalX*push;
        z+=normalZ*push;
      }
    }
    return {x:Math.max(-limit,Math.min(limit,x)),z:Math.max(-limit,Math.min(limit,z))};
  };

  function animateBody(dt,worldTime){
    animationClock+=dt;
    const pace=sprinting?11.7:8.3;
    const amount=moving?Math.sin(animationClock*pace):0;
    const stride=moving?Math.abs(amount):0;
    legLeft.rotation.x=amount*(sprinting?.66:.43);
    legRight.rotation.x=-amount*(sprinting?.66:.43);
    armLeft.rotation.x=-amount*(sprinting?.5:.32);
    armRight.rotation.x=amount*(sprinting?.5:.32)-toolMotion;
    body.position.y=moving?stride*.055:Math.sin(worldTime*.001)*.012;
    body.rotation.z=moving?velocity.x*-.022:0;
    if(toolMotion>0)toolMotion=Math.max(0,toolMotion-dt*3.8);
  }

  function update(delta,camera,worldTime,cameraRig){
    const dt=Math.min(delta,.05);
    const forwardInput=(pressed("w","arrowup")?1:0)-(pressed("s","arrowdown")?1:0);
    const sideInput=(pressed("d","arrowright")?1:0)-(pressed("a","arrowleft")?1:0);
    const inputMagnitude=Math.hypot(forwardInput,sideInput);
    moving=inputMagnitude>.04;
    sprinting=moving&&pressed("shift","shiftleft","shiftright")&&stamina>1;

    velocity.set(0,0);
    if(moving){
      const forward=forwardInput/inputMagnitude;
      const side=sideInput/inputMagnitude;
      velocity.x=isoForward.x*forward+isoRight.x*side;
      velocity.y=isoForward.y*forward+isoRight.y*side;
      const speed=sprinting?8.5:5.05;
      const displacementX=velocity.x*speed*dt;
      const displacementZ=velocity.y*speed*dt;
      const resolved=resolveCollisions(position.x+displacementX,position.z+displacementZ);
      position.x=resolved.x;
      position.z=resolved.z;
      heading=Math.atan2(velocity.x,-velocity.y);
      root.rotation.y=heading;
    }

    if(sprinting)stamina=Math.max(0,stamina-dt*23);
    else stamina=Math.min(100,stamina+dt*(moving?9.5:16));

    if(pressed(" ")&&grounded){
      verticalVelocity=7.25;
      grounded=false;
      keys[" "]=false;
    }

    const terrainHeight=world.getGroundHeight(position.x,position.z);
    verticalVelocity-=18.5*dt;
    root.position.y+=verticalVelocity*dt;
    if(root.position.y<=terrainHeight){
      root.position.y=terrainHeight;
      verticalVelocity=0;
      grounded=true;
    }
    root.position.x=position.x;
    root.position.z=position.z;
    const slope=Math.max(-.28,Math.min(.28,(terrainHeight-lastGroundHeight)/Math.max(dt,.001)));
    root.rotation.z=moving?-slope*.08:0;
    lastGroundHeight=terrainHeight;

    animateBody(dt,worldTime);
    if(cameraRig)cameraRig.update(dt,{x:position.x,y:root.position.y,z:position.z},1.0);

    return {
      x:position.x,z:position.z,y:root.position.y,
      moving,sprinting,grounded,stamina,
      velocity:velocity.clone(),
      speed:sprinting?8.5:5.05,
      warmthFactor:1,
      forward:velocity.clone(),
      use:()=>{toolMotion=1.05;}
    };
  }

  function reset(){
    setPosition(0,32);
    stamina=100;
    grounded=true;
  }
  const getPosition=()=>({x:position.x,z:position.z,y:root.position.y});
  return {
    root,update,setInput,setPosition,getPosition,canOccupy,reset,
    get stamina(){return stamina;},
    isInputDown(code){return !!keys[String(code).toLowerCase()];},
    get yaw(){return heading;},
    setStamina(value){stamina=Math.max(0,Math.min(100,value));},
    use(){toolMotion=1.05;}
  };
}
