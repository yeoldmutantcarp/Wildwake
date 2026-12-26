export function createPlayer(THREE, scene, world) {
  const mats = {
    jacket: new THREE.MeshStandardMaterial({ color: 0x526c58, roughness: 0.88 }),
    jacketLight: new THREE.MeshStandardMaterial({ color: 0x718368, roughness: 0.9 }),
    trousers: new THREE.MeshStandardMaterial({ color: 0x363e3a, roughness: 0.95 }),
    boots: new THREE.MeshStandardMaterial({ color: 0x332f29, roughness: 0.96 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xc69b79, roughness: 0.92 }),
    hair: new THREE.MeshStandardMaterial({ color: 0x392f2a, roughness: 0.95 }),
    pack: new THREE.MeshStandardMaterial({ color: 0x8b6846, roughness: 0.95 }),
    strap: new THREE.MeshStandardMaterial({ color: 0x2d3731, roughness: 0.85 }),
    trim: new THREE.MeshStandardMaterial({ color: 0xb79c69, roughness: 0.65, metalness: 0.2 })
  };
  const root = new THREE.Group();
  const torsoPivot = new THREE.Group();
  root.add(torsoPivot);
  const capsule = (radius, length, material, x, y, z, parent = torsoPivot) => {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 5, 9), material);
    mesh.position.set(x,y,z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w,h,d,material,x,y,z,parent=torsoPivot) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const sphere = (r,material,x,y,z,parent=torsoPivot) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r,16,12),material);
    mesh.position.set(x,y,z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // A readable expedition silhouette: layered jacket, pack, hood, sleeves and trail boots.
  capsule(0.36,0.72,mats.jacket,0,1.48,0);
  box(0.73,0.22,0.38,mats.strap,0,1.2,0);
  sphere(0.25,mats.skin,0,2.32,0);
  sphere(0.27,mats.hair,0,2.48,0.035);
  box(0.58,0.16,0.42,mats.hair,0,2.57,0.015);
  box(0.48,0.43,0.27,mats.pack,0,1.64,0.39);
  box(0.12,0.8,0.1,mats.strap,-0.22,1.55,-0.1);
  box(0.12,0.8,0.1,mats.strap,0.22,1.55,-0.1);
  box(0.09,0.36,0.06,mats.trim,0.17,1.7,-0.18);
  const armL = new THREE.Group();
  armL.position.set(-0.42,1.94,0);
  torsoPivot.add(armL);
  capsule(0.14,0.52,mats.jacket,0,-0.3,0,armL);
  sphere(0.15,mats.skin,0,-0.65,0,armL);
  const armR = new THREE.Group();
  armR.position.set(0.42,1.94,0);
  torsoPivot.add(armR);
  capsule(0.14,0.52,mats.jacket,0,-0.3,0,armR);
  sphere(0.15,mats.skin,0,-0.65,0,armR);
  const legL = new THREE.Group();
  legL.position.set(-0.19,0.98,0);
  root.add(legL);
  capsule(0.17,0.58,mats.trousers,0,-0.26,0,legL);
  box(0.34,0.18,0.54,mats.boots,0,-0.66,-0.09,legL);
  const legR = new THREE.Group();
  legR.position.set(0.19,0.98,0);
  root.add(legR);
  capsule(0.17,0.58,mats.trousers,0,-0.26,0,legR);
  box(0.34,0.18,0.54,mats.boots,0,-0.66,-0.09,legR);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.28,0.09,8,16),mats.trim);
  scarf.rotation.x = Math.PI/2;
  scarf.position.y = 2.04;
  torsoPivot.add(scarf);

  root.position.set(0,world.getGroundHeight(0,32),32);
  root.traverse((obj) => { if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; } });
  scene.add(root);

  const keys = {};
  let yaw = 0;
  let pitch = 0.22;
  let cameraDistance = 8.6;
  let verticalVelocity = 0;
  let grounded = true;
  let stamina = 100;
  let animationTime = 0;
  let isMoving = false;
  let sprinting = false;
  let useAnimation = 0;
  let lastMove = new THREE.Vector3(0,0,-1);
  const position = { x:0, z:32 };
  const cameraTarget = new THREE.Vector3();
  const desiredCamera = new THREE.Vector3();
  const cameraRay = new THREE.Raycaster();

  const setInput = (code, down) => { keys[code.toLowerCase()] = down; };
  const keyDown = (...codes) => codes.some((code) => !!keys[code]);
  function look(deltaX, deltaY) {
    yaw -= deltaX * 0.0022;
    pitch = Math.max(-0.12,Math.min(0.58,pitch - deltaY * 0.0018));
  }
  function zoom(delta) {
    cameraDistance = Math.max(5.6,Math.min(12.5,cameraDistance + delta * 0.006));
  }
  function canOccupy(x,z) {
    const bounds = world.bounds - 3;
    if (Math.abs(x) > bounds || Math.abs(z) > bounds) return false;
    for (const c of world.colliders) {
      const dx = x - c.x, dz = z - c.z;
      const min = c.radius + 0.56;
      if (dx*dx + dz*dz < min*min) return false;
    }
    return true;
  }
  function resolvePosition(nextX,nextZ) {
    let x = nextX, z = nextZ;
    const bounds = world.bounds - 2.5;
    x = Math.max(-bounds,Math.min(bounds,x));
    z = Math.max(-bounds,Math.min(bounds,z));
    for (let pass = 0; pass < 3; pass++) {
      for (const c of world.colliders) {
        const dx = x-c.x, dz=z-c.z;
        const dist = Math.hypot(dx,dz);
        const min = c.radius + 0.56;
        if (dist < min) {
          const nx = dist > 0.001 ? dx/dist : 1;
          const nz = dist > 0.001 ? dz/dist : 0;
          const push = min - dist + 0.012;
          x += nx * push;
          z += nz * push;
        }
      }
    }
    return {x:Math.max(-bounds,Math.min(bounds,x)),z:Math.max(-bounds,Math.min(bounds,z))};
  }
  function update(dt,camera,worldTime) {
    dt = Math.min(dt,0.05);
    animationTime += dt;
    const forwardInput = (keyDown("w","arrowup") ? 1 : 0) - (keyDown("s","arrowdown") ? 1 : 0);
    const sideInput = (keyDown("d","arrowright") ? 1 : 0) - (keyDown("a","arrowleft") ? 1 : 0);
    const inputLength = Math.hypot(forwardInput,sideInput);
    const moving = inputLength > 0.05;
    sprinting = moving && (keyDown("shift","shiftleft","shiftright")) && stamina > 1;
    const speed = sprinting ? 8.8 : 5.2;
    let moveX = 0, moveZ = 0;
    if (moving) {
      const f = forwardInput / inputLength;
      const s = sideInput / inputLength;
      const forwardX = -Math.sin(yaw), forwardZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
      moveX = (forwardX*f + rightX*s) * speed * dt;
      moveZ = (forwardZ*f + rightZ*s) * speed * dt;
      const len = Math.hypot(moveX,moveZ) || 1;
      lastMove.set(moveX/len,0,moveZ/len);
      const next = resolvePosition(position.x+moveX,position.z+moveZ);
      position.x = next.x; position.z = next.z;
    }
    if (sprinting) stamina = Math.max(0,stamina - 24*dt);
    else stamina = Math.min(100,stamina + (moving ? 8 : 15)*dt);

    if (keyDown(" ") && grounded) {
      verticalVelocity = 7.6;
      grounded = false;
      keys[" "] = false;
    }
    const groundY = world.getGroundHeight(position.x,position.z);
    verticalVelocity -= 19.5 * dt;
    root.position.y += verticalVelocity * dt;
    if (root.position.y <= groundY) {
      root.position.y = groundY;
      verticalVelocity = 0;
      grounded = true;
    }
    root.position.x = position.x;
    root.position.z = position.z;

    isMoving = moving;
    const gait = moving ? (sprinting ? 11.5 : 8.3) : 1.8;
    const swing = moving ? Math.sin(animationTime*gait) * (sprinting ? 0.72 : 0.48) : 0;
    legL.rotation.x = swing;
    legR.rotation.x = -swing;
    armL.rotation.x = -swing * 0.7;
    armR.rotation.x = swing * 0.7 - useAnimation;
    torsoPivot.position.y = moving ? Math.abs(Math.sin(animationTime*gait*2))*0.055 : Math.sin(worldTime*0.001)*0.018;
    torsoPivot.rotation.z = moving ? sideInput * -0.035 : 0;
    if (useAnimation > 0) useAnimation = Math.max(0,useAnimation-dt*4.5);
    if (moving) root.rotation.y = -Math.atan2(lastMove.x,-lastMove.z);

    // Camera follows a single yaw/pitch orbit; there is no roll or accumulated camera rotation.
    cameraTarget.set(position.x,root.position.y+1.65,position.z);
    const horizontal = cameraDistance * Math.cos(pitch);
    desiredCamera.set(
      position.x + Math.sin(yaw)*horizontal,
      root.position.y + 2.2 + Math.sin(pitch)*cameraDistance,
      position.z + Math.cos(yaw)*horizontal
    );
    const direction = desiredCamera.clone().sub(cameraTarget);
    const rayLength = direction.length();
    direction.normalize();
    cameraRay.set(cameraTarget,direction);
    cameraRay.far = rayLength;
    const hit = cameraRay.intersectObject(world.terrain,false)[0];
    if (hit && hit.distance < rayLength) desiredCamera.copy(hit.point).addScaledVector(hit.face.normal,0.8);
    camera.position.lerp(desiredCamera,1-Math.exp(-dt*8.5));
    camera.lookAt(cameraTarget);
    camera.rotation.z = 0;

    return {
      x:position.x,z:position.z,y:root.position.y, moving, sprinting, grounded,
      stamina, speed, forward: lastMove, use: () => { useAnimation = 1.15; }
    };
  }

  function setStamina(value) { stamina = Math.max(0,Math.min(100,value)); }
  function getPosition() { return {x:position.x,z:position.z,y:root.position.y}; }
  function setPosition(x,z) { position.x=x; position.z=z; root.position.set(x,world.getGroundHeight(x,z),z); verticalVelocity=0; grounded=true; }
  function reset() {
    position.x=0;position.z=32;root.position.set(0,world.getGroundHeight(0,32),32);
    verticalVelocity=0;stamina=100;grounded=true;
  }
  return {
    root, update, setInput, look, zoom, setStamina, getPosition, setPosition,
    get stamina(){return stamina;},
    get yaw(){return yaw;},
    canOccupy, reset,
    use(){useAnimation=1.15;}
  };
}
