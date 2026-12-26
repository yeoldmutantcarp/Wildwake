import { LANDMARKS } from "./content.js";
import { createWorldMaterials } from "./graphics/materials.js";

export function buildWorld(THREE, scene, game) {
  let seed = 702614;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const heightAt = (x, z) => {
    const base = 2.6 + Math.sin(x * 0.031) * 1.15 + Math.cos(z * 0.027) * 1.4
      + Math.sin((x + z) * 0.044) * 0.62 + Math.cos((x - z) * 0.018) * 0.55;
    const ridgeA = 8.5 * Math.exp(-(((x + 78) / 28) ** 2 + ((z - 62) / 35) ** 2));
    const ridgeB = 6.2 * Math.exp(-(((x - 82) / 36) ** 2 + ((z + 75) / 29) ** 2));
    const ridgeC = 4.5 * Math.exp(-(((x - 8) / 38) ** 2 + ((z + 105) / 24) ** 2));
    const lakeBlend = Math.exp(-(((x + 17) / 25) ** 2 + ((z + 45) / 29) ** 2));
    return base + ridgeA + ridgeB + ridgeC - lakeBlend * 4.5;
  };
  const pbr = createWorldMaterials(THREE);
  const groundMat = pbr.ground;
  const terrainSize = 280;
  const segments = 210;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let iz = 0; iz <= segments; iz++) {
    for (let ix = 0; ix <= segments; ix++) {
      const x = (ix / segments - 0.5) * terrainSize;
      const z = (iz / segments - 0.5) * terrainSize;
      const y = heightAt(x, z);
      positions.push(x, y, z);
      uvs.push(ix/segments,iz/segments);
      if (ix < segments && iz < segments) {
        const a = iz * (segments + 1) + ix;
        const b = a + 1;
        const c = a + segments + 1;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  terrainGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  terrainGeo.setIndex(indices);
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, groundMat);
  terrain.receiveShadow = true;
  terrain.name = "Greywake terrain";
  scene.add(terrain);

  const hemi = new THREE.HemisphereLight(0xd3e1d9, 0x46513d, 1.48);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe7c8, 2.05);
  sun.position.set(-62, 118, 54);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -105;
  sun.shadow.camera.right = 105;
  sun.shadow.camera.top = 105;
  sun.shadow.camera.bottom = -105;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 280;
  sun.shadow.bias = -0.00012;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 4;
  scene.add(sun);
  sun.target.position.set(0, 0, 0);
  scene.add(sun.target);
  const fillLight = new THREE.DirectionalLight(0xb6c8bd, 0.58);
  fillLight.position.set(72, 54, -78);
  scene.add(fillLight);
  scene.fog = new THREE.FogExp2(0x9aa99a, 0.0033);
  scene.background = new THREE.Color(0x9aa99a);

  const colliders = [];
  const nodes = [];
  const landmarks = LANDMARKS.map((l) => ({ ...l, y: heightAt(l.x, l.z), discovered: false }));
  const landmarkMeshes = {};
  const worldObjects = [];
  const interactables = [];
  const shared = {
    trunk: pbr.bark,
    trunkLight: pbr.bark.clone(),
    leafA: pbr.leaves.clone(),
    leafB: pbr.leaves.clone(),
    leafC: pbr.leaves.clone(),
    rock: pbr.rock,
    darkRock: pbr.rock.clone(),
    wood: pbr.wood,
    woodDark: pbr.wood.clone(),
    metal: new THREE.MeshStandardMaterial({ color:0x687a78,roughness:.48,metalness:.62 }),
    glass: new THREE.MeshPhysicalMaterial({ color:0x9fc5c2,roughness:.16,metalness:.08,transparent:true,opacity:.7,clearcoat:.55 }),
    water: pbr.water,
    cream: new THREE.MeshStandardMaterial({ color:0xc9b88e,roughness:.9 }),
    canvas: new THREE.MeshStandardMaterial({ color:0x8d9978,roughness:.95,side:THREE.DoubleSide })
  };
  shared.trunkLight.color.setHex(0xceb08a);
  shared.leafA.color.setHex(0xb5d19a);
  shared.leafB.color.setHex(0xd0dfaa);
  shared.leafC.color.setHex(0x9ab879);
  shared.darkRock.color.setHex(0x9ba69a);
  shared.woodDark.color.setHex(0x715b43);

  const windMaterials=[];
  function addWind(material,strength) {
    material.onBeforeCompile=(shader)=>{
      shader.uniforms.wildwakeTime={value:0};
      shader.vertexShader=shader.vertexShader.replace(
        "#include <common>",
        "#include <common>\nuniform float wildwakeTime;"
      );
      shader.vertexShader=shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float windPhase = wildwakeTime + position.x * 1.7 + position.y * 1.2 + position.z * 2.1;
        transformed.x += sin(windPhase) * position.y * ${strength.toFixed(4)};
        transformed.z += cos(windPhase * 0.83) * position.y * ${(strength*0.62).toFixed(4)};`
      );
      material.userData.windShader=shader;
    };
    material.customProgramCacheKey=()=> "wildwake-wind-v1-"+strength;
    windMaterials.push(material);
  }
  addWind(shared.leafA,0.035);
  addWind(shared.leafB,0.032);
  addWind(shared.leafC,0.038);
  const addCollider = (x, z, radius, label = "obstacle") => colliders.push({ x, z, radius, label });
  const addBox = (parent, w, h, d, material, x, y, z, rotY = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const addCylinder = (parent, rt, rb, h, material, x, y, z, radial = 10, rotZ = 0, rotX = 0) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, radial), material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, 0, rotZ);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const addSphere = (parent, radius, material, x, y, z, detail = 1) => {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, detail), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Stillwater Lake: an irregular shore, a shallow shelf, and a subtly moving surface.
  const lakeBed = new THREE.Mesh(
    new THREE.CircleGeometry(25, 64),
    new THREE.MeshStandardMaterial({ color: 0x596e54, roughness: 1 })
  );
  lakeBed.rotation.x = -Math.PI / 2;
  lakeBed.position.set(-17, 0.12, -45);
  lakeBed.scale.set(1.04, 1.16, 1);
  lakeBed.name="Stillwater lake bed";
  scene.add(lakeBed);
  const shore = new THREE.Mesh(
    new THREE.RingGeometry(22.5, 28.5, 72),
    new THREE.MeshStandardMaterial({ color: 0x9b9673, roughness: 1 })
  );
  shore.rotation.x = -Math.PI / 2;
  shore.position.set(-17, 0.35, -45);
  shore.scale.set(1.05, 1.17, 1);
  shore.name="Stillwater shoreline";
  scene.add(shore);
  const waterGeo = new THREE.CircleGeometry(24.6, 96);
  const water = new THREE.Mesh(waterGeo, shared.water);
  water.rotation.x = -Math.PI / 2;
  water.scale.set(1.01, 1.14, 1);
  water.position.set(-17, 1.08, -45);
  water.receiveShadow = true;
  water.name="Stillwater lake water";
  scene.add(water);

  // A winding creek ribbon runs through the lower valley.
  const creekPoints = [
    new THREE.Vector3(-105, 0.8, 88), new THREE.Vector3(-71, 0.8, 70),
    new THREE.Vector3(-42, 0.8, 76), new THREE.Vector3(-8, 0.8, 66),
    new THREE.Vector3(24, 0.8, 52), new THREE.Vector3(47, 0.8, 21),
    new THREE.Vector3(63, 0.8, -13), new THREE.Vector3(54, 0.8, -45)
  ];
  const creekCurve = new THREE.CatmullRomCurve3(creekPoints);
  const creekPositions=[];
  const creekUvs=[];
  const creekIndices=[];
  const creekSegments=220;
  for(let i=0;i<=creekSegments;i++){
    const t=i/creekSegments;
    const centre=creekCurve.getPointAt(t);
    const tangent=creekCurve.getTangentAt(t);
    const normalX=-tangent.z;
    const normalZ=tangent.x;
    const width=2.0+Math.sin(t*Math.PI*9)*0.42;
    for(const side of [-1,1]){
      const x=centre.x+normalX*width*side;
      const z=centre.z+normalZ*width*side;
      creekPositions.push(x,heightAt(x,z)+0.11,z);
      creekUvs.push(t,side===-1?0:1);
    }
    if(i<creekSegments){
      const a=i*2;
      creekIndices.push(a,a+1,a+2,a+1,a+3,a+2);
    }
  }
  const creekGeo=new THREE.BufferGeometry();
  creekGeo.setAttribute("position",new THREE.Float32BufferAttribute(creekPositions,3));
  creekGeo.setAttribute("uv",new THREE.Float32BufferAttribute(creekUvs,2));
  creekGeo.setIndex(creekIndices);
  creekGeo.computeVertexNormals();
  const creekMaterial=shared.water.clone();
  creekMaterial.side=THREE.DoubleSide;
  creekMaterial.opacity=0.62;
  creekMaterial.depthWrite=false;
  const creekMesh=new THREE.Mesh(creekGeo,creekMaterial);
  creekMesh.receiveShadow=false;
  creekMesh.name="Greywake creek ribbon";
  scene.add(creekMesh);

  // Narrow gravel/mud margins soften the edge of the creek ribbon.
  const bankPositions=[];
  const bankUvs=[];
  const bankIndices=[];
  for(const side of [-1,1]){
    const first=bankPositions.length/3;
    for(let i=0;i<=creekSegments;i++){
      const t=i/creekSegments;
      const centre=creekCurve.getPointAt(t);
      const tangent=creekCurve.getTangentAt(t);
      const normalX=-tangent.z;
      const normalZ=tangent.x;
      const waterWidth=2.0+Math.sin(t*Math.PI*9)*0.42;
      const edgeNoise=Math.sin(t*Math.PI*17+side*1.7)*.24+Math.sin(t*Math.PI*31+side*.8)*.13;
      const marginWidth=1.62+Math.sin(t*Math.PI*13+side)*.42+edgeNoise;
      const innerWidth=waterWidth-.16+Math.sin(t*Math.PI*23+side)*.08;
      const innerX=centre.x+normalX*innerWidth*side;
      const innerZ=centre.z+normalZ*innerWidth*side;
      const outerX=centre.x+normalX*(waterWidth+marginWidth)*side;
      const outerZ=centre.z+normalZ*(waterWidth+marginWidth)*side;
      bankPositions.push(innerX,heightAt(innerX,innerZ)+0.055,innerZ);
      bankPositions.push(outerX,heightAt(outerX,outerZ)+0.035,outerZ);
      bankUvs.push(t*8,0,t*8,1);
      if(i<creekSegments){
        const a=first+i*2;
        bankIndices.push(a,a+1,a+2,a+1,a+3,a+2);
      }
    }
  }
  const bankGeo=new THREE.BufferGeometry();
  bankGeo.setAttribute("position",new THREE.Float32BufferAttribute(bankPositions,3));
  bankGeo.setAttribute("uv",new THREE.Float32BufferAttribute(bankUvs,2));
  bankGeo.setIndex(bankIndices);
  bankGeo.computeVertexNormals();
  const bankMaterial=pbr.rock.clone();
  bankMaterial.color.setHex(0xb5a17c);
  bankMaterial.side=THREE.DoubleSide;
  bankMaterial.bumpScale=.07;
  bankMaterial.roughness=.98;
  const creekBanks=new THREE.Mesh(bankGeo,bankMaterial);
  creekBanks.name="Creek gravel and muddy banks";
  creekBanks.receiveShadow=true;
  scene.add(creekBanks);
  worldObjects.push(creekBanks);

  // Small scattered stones create a readable transition from gravel to water.
  const pebbleGeo=new THREE.DodecahedronGeometry(.5,0);
  const pebbleMesh=new THREE.InstancedMesh(pebbleGeo,pbr.rock,220);
  pebbleMesh.name="Creekside pebbles";
  pebbleMesh.castShadow=false;
  pebbleMesh.receiveShadow=false;
  const pebbleTransform=new THREE.Object3D();
  for(let index=0;index<220;index++){
    const t=.025+random()*.95;
    const centre=creekCurve.getPointAt(t);
    const tangent=creekCurve.getTangentAt(t);
    const normalX=-tangent.z;
    const normalZ=tangent.x;
    const side=random()<.5?-1:1;
    const waterWidth=2.0+Math.sin(t*Math.PI*9)*.42;
    const offset=waterWidth+.22+random()*1.2;
    const x=centre.x+normalX*offset*side;
    const z=centre.z+normalZ*offset*side;
    const size=.16+random()*.32;
    pebbleTransform.position.set(x,heightAt(x,z)+size*.34,z);
    pebbleTransform.rotation.set(random()*.45,random()*Math.PI,random()*.35);
    pebbleTransform.scale.set(size*(.8+random()*.45),size*(.55+random()*.35),size*(.8+random()*.5));
    pebbleTransform.updateMatrix();
    pebbleMesh.setMatrixAt(index,pebbleTransform.matrix);
    pebbleMesh.setColorAt(index,new THREE.Color(.82+random()*.18,.8+random()*.16,.76+random()*.16));
  }
  pebbleMesh.instanceMatrix.needsUpdate=true;
  pebbleMesh.computeBoundingSphere();
  scene.add(pebbleMesh);
  worldObjects.push(pebbleMesh);

  // Forest floor details use shared geometries and materials to keep the world efficient.
  const trunkGeo = new THREE.CylinderGeometry(.24,.48,8.8,14,4);
  function createFoliageSprayGeometry(){
    const positions=[];
    const uvs=[];
    const indices=[];
    const leafLengths=[1.02,1.18,.96,1.28,.88,1.12,1.34,.93,1.21,1.06,1.3,.9,1.16,1.24];
    const leafWidths=[.29,.34,.27,.37,.25,.32,.36,.28,.35,.3,.38,.26,.33,.31];
    for(let leaf=0;leaf<leafLengths.length;leaf++){
      const angle=leaf*2.399963229728653+(leaf%2)*.16;
      const dx=Math.cos(angle);
      const dz=Math.sin(angle);
      const px=-dz;
      const pz=dx;
      const length=leafLengths[leaf];
      const width=leafWidths[leaf];
      const layer=(leaf%3)*.055;
      const base=positions.length/3;
      const points=[
        [dx*.025,layer,dz*.025],
        [dx*length*.34+px*width,layer+.3*length,dz*length*.34+pz*width],
        [dx*length*.58,layer+.58*length,dz*length*.58],
        [dx*length*.34-px*width,layer+.3*length,dz*length*.34-pz*width],
        [dx*length,layer+.42*length,dz*length]
      ];
      for(let point=0;point<points.length;point++){
        positions.push(...points[point]);
        uvs.push(point===0||point===4?0.5:point===1?0:1,point/4);
      }
      indices.push(
        base,base+1,base+2,
        base,base+2,base+3,
        base+2,base+1,base+4,
        base+2,base+4,base+3
      );
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }
  const crownGeo=createFoliageSprayGeometry();
  const branchGeo = new THREE.CylinderGeometry(.045,.12,2.7,8,1);
  const rootGeo = new THREE.ConeGeometry(.28,1.55,8,1);
  const canopyMaterials=[shared.leafA,shared.leafB,shared.leafC];
  const canopyMeshes=canopyMaterials.map((material,index)=>{
    const mesh=new THREE.InstancedMesh(crownGeo,material,7200);
    mesh.name="Greywake instanced foliage "+index;
    mesh.castShadow=false;
    mesh.receiveShadow=false;
    mesh.frustumCulled=false;
    scene.add(mesh);
    return mesh;
  });
  const canopyCounts=[0,0,0];
  const canopyTransform=new THREE.Object3D();

  function addCanopyCluster(x,y,z,yaw,localX,localY,localZ,sx,sy,sz,materialIndex){
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    const rx=localX*cos+localZ*sin;
    const rz=-localX*sin+localZ*cos;
    canopyTransform.position.set(x+rx,y+localY,z+rz);
    canopyTransform.rotation.set((random()-.5)*.35,yaw+random()*.35,(random()-.5)*.35);
    canopyTransform.scale.set(sx,sy,sz);
    canopyTransform.updateMatrix();
    const mesh=canopyMeshes[materialIndex%canopyMeshes.length];
    const instance=canopyCounts[materialIndex%canopyMeshes.length]++;
    mesh.setMatrixAt(instance,canopyTransform.matrix);
  }

  function makeTree(x,z,broad=false) {
    const group=new THREE.Group();
    const y=heightAt(x,z);
    const scale=.86+random()*.38;
    const yaw=random()*Math.PI*2;
    const trunk=new THREE.Mesh(trunkGeo,broad?shared.trunkLight:shared.trunk);
    trunk.position.y=4.25;
    trunk.scale.setScalar(scale);
    trunk.castShadow=true;
    trunk.receiveShadow=true;
    group.add(trunk);

    for(let rootIndex=0;rootIndex<5;rootIndex++){
      const angle=(rootIndex/5)*Math.PI*2+random()*.3;
      const root=new THREE.Mesh(rootGeo,shared.trunk);
      root.position.set(Math.cos(angle)*.48,.38,Math.sin(angle)*.48);
      root.rotation.z=Math.cos(angle)*.45;
      root.rotation.x=Math.sin(angle)*.45;
      root.scale.set(.72*scale,.82*scale,.72*scale);
      root.castShadow=false;
      group.add(root);
    }

    if(broad){
      // Broadleaf canopies use overlapping irregular clumps rather than one smooth sphere.
      for(let cluster=0;cluster<46;cluster++){
        const angle=(cluster/46)*Math.PI*2+random()*.28;
        const layer=cluster%5;
        const ring=layer===0?.38:layer===1?.88:layer===2?1.38:layer===3?1.86:2.25;
        const localX=Math.cos(angle)*ring*scale;
        const localZ=Math.sin(angle)*ring*scale;
        const localY=6.15+random()*2.45;
        const radius=.48+random()*.34;
        addCanopyCluster(
          x,y,z,yaw,localX,localY,localZ,
          radius*scale,(.67+random()*.28)*scale,radius*(.82+random()*.34)*scale,
          (cluster+Math.floor(random()*3))%3
        );
      }
      addCanopyCluster(x,y,z,yaw,0,8.62*scale,0,.88*scale,.79*scale,.9*scale,1);

      for(let branchIndex=0;branchIndex<9;branchIndex++){
        const angle=(branchIndex/9)*Math.PI*2+random()*.2;
        const branch=new THREE.Mesh(branchGeo,shared.trunk);
        branch.position.set(Math.cos(angle)*.64,4.9+(branchIndex%3)*.62,Math.sin(angle)*.64);
        branch.rotation.z=Math.cos(angle)*.72;
        branch.rotation.x=Math.sin(angle)*.72;
        branch.scale.set(.92*scale,.88*scale,.92*scale);
        branch.castShadow=false;
        group.add(branch);
      }
    }else{
      // Spruce/fir foliage is built from tiered, broken bough masses with visible gaps.
      const tiers=[
        {height:4.55,radius:1.58,size:1.03},
        {height:5.75,radius:1.52,size:.98},
        {height:6.95,radius:1.32,size:.89},
        {height:8.12,radius:1.08,size:.78},
        {height:9.12,radius:.78,size:.66},
        {height:9.9,radius:.46,size:.5}
      ];
      for(let tierIndex=0;tierIndex<tiers.length;tierIndex++){
        const tier=tiers[tierIndex];
        const branchCount=tierIndex<2?8:6;
        for(let branchIndex=0;branchIndex<branchCount;branchIndex++){
          const angle=(branchIndex/branchCount)*Math.PI*2+(tierIndex%2)*.28+random()*.12;
          const ring=tier.radius*scale*(.78+random()*.22);
          const localX=Math.cos(angle)*ring;
          const localZ=Math.sin(angle)*ring;
          const localY=tier.height*scale+(random()-.5)*.36;
          const size=tier.size*scale*(.64+random()*.26);
          addCanopyCluster(
            x,y,z,yaw,localX,localY,localZ,
            size*.9,size*.72,size*.83,
            (branchIndex+tierIndex)%3
          );
        }
      }
      for(let branchIndex=0;branchIndex<8;branchIndex++){
        const angle=(branchIndex/8)*Math.PI*2+random()*.15;
        const branch=new THREE.Mesh(branchGeo,shared.trunk);
        branch.position.set(Math.cos(angle)*.54,4.25+(branchIndex%4)*.72,Math.sin(angle)*.54);
        branch.rotation.z=Math.cos(angle)*.83;
        branch.rotation.x=Math.sin(angle)*.83;
        branch.scale.set(.9*scale,.82*scale,.9*scale);
        branch.castShadow=false;
        group.add(branch);
      }
    }

    group.position.set(x,y,z);
    group.rotation.y=yaw;
    scene.add(group);
    worldObjects.push(group);
    addCollider(x,z,(broad?1.55:1.22)*scale,"tree");
  }
  const excluded = (x, z) => {
    if (Math.hypot(x, z - 24) < 15) return true;
    if (Math.hypot(x - 26, z - 8) < 16) return true;
    if (((x + 17) / 31) ** 2 + ((z + 45) / 34) ** 2 < 1.2) return true;
    if (Math.hypot(x - 68, z + 77) < 9) return true;
    if (Math.hypot(x + 76, z - 48) < 11) return true;
    return landmarks.some((l) => Math.hypot(x - l.x, z - l.z) < 8.5);
  };
  for (let i = 0; i < 178; i++) {
    const x = (random() - 0.5) * 250;
    const z = (random() - 0.5) * 250;
    if (!excluded(x, z)) makeTree(x, z, random() > 0.65);
  }
  for(let index=0;index<canopyMeshes.length;index++){
    canopyMeshes[index].count=canopyCounts[index];
    canopyMeshes[index].instanceMatrix.needsUpdate=true;
    canopyMeshes[index].computeBoundingSphere();
  }
  worldObjects.push(...canopyMeshes);

  const rockGeo = new THREE.DodecahedronGeometry(1.25, 1);
  for (let i = 0; i < 118; i++) {
    const x = (random() - 0.5) * 250;
    const z = (random() - 0.5) * 250;
    if (excluded(x, z)) continue;
    const group = new THREE.Group();
    const scale = 0.55 + random() * 1.25;
    const rock = new THREE.Mesh(rockGeo, random() > 0.5 ? shared.rock : shared.darkRock);
    rock.position.y = 0.45 * scale;
    rock.scale.set(scale * (0.9 + random() * 0.4), scale * 0.7, scale * (0.85 + random() * 0.45));
    rock.rotation.set(random() * 0.35, random() * Math.PI, random() * 0.25);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
    group.position.set(x, heightAt(x, z), z);
    scene.add(group);
    addCollider(x, z, scale * 1.05, "boulder");
  }

  // Individual curved blades are grouped into instanced tufts for dense, efficient ground cover.
  const tuftPositions=[];
  const tuftNormals=[];
  const tuftIndices=[];
  const tuftBladeCount=5;
  for(let blade=0;blade<tuftBladeCount;blade++){
    const angle=(blade/tuftBladeCount)*Math.PI*2;
    const dx=Math.cos(angle),dz=Math.sin(angle);
    const px=-dz,pz=dx;
    const base=tuftPositions.length/3;
    const height=.42+(blade%3)*.11;
    const reach=.13+(blade%2)*.06;
    tuftPositions.push(
      0,.02,0,
      dx*reach*.38+px*.07,height*.56,dz*reach*.38+pz*.07,
      dx*reach,height,dz*reach,
      dx*reach*.38-px*.07,height*.56,dz*reach*.38-pz*.07
    );
    tuftIndices.push(base,base+1,base+2,base,base+2,base+3);
  }
  const tuftGeometry=new THREE.BufferGeometry();
  tuftGeometry.setAttribute("position",new THREE.Float32BufferAttribute(tuftPositions,3));
  // MeshStandardMaterial.vertexColors requires an actual vertex colour attribute.
  // InstancedMesh instanceColor is multiplied by this neutral white base colour.
  tuftGeometry.setAttribute("color",new THREE.Float32BufferAttribute(new Float32Array(tuftPositions.length).fill(1),3));
  tuftGeometry.setIndex(tuftIndices);
  tuftGeometry.computeVertexNormals();
  const grassMaterial=new THREE.MeshStandardMaterial({
    color:0xffffff,map:pbr.leaves.map,vertexColors:true,side:THREE.DoubleSide,
    roughness:.98,metalness:0
  });
  addWind(grassMaterial,0.092);
  const grassCapacity=8200;
  const grass=new THREE.InstancedMesh(tuftGeometry,grassMaterial,grassCapacity);
  const grassDummy=new THREE.Object3D();
  const grassColor=new THREE.Color();
  let grassCount=0;
  for(let index=0;index<grassCapacity;index++){
    const x=(random()-.5)*260;
    const z=(random()-.5)*260;
    if(excluded(x,z)||Math.hypot(x+17,z+45)<32)continue;
    const ground=heightAt(x,z);
    const size=.72+random()*.92;
    grassDummy.position.set(x,ground,z);
    grassDummy.rotation.set((random()-.5)*.1,random()*Math.PI*2,(random()-.5)*.12);
    grassDummy.scale.set(size,size*(.82+random()*.42),size);
    grassDummy.updateMatrix();
    grass.setMatrixAt(grassCount,grassDummy.matrix);
    const variation=.78+random()*.44;
    grassColor.setRGB(.79*variation,.94*variation,.68*variation);
    grass.setColorAt(grassCount,grassColor);
    grassCount++;
  }
  grass.count=grassCount;
  grass.instanceMatrix.needsUpdate=true;
  if(grass.instanceColor)grass.instanceColor.needsUpdate=true;
  grass.castShadow=false;
  grass.receiveShadow=false;
  scene.add(grass);

  // Small fern fronds and broadleaf ground plants break up the grass carpet.
  const fernMaterials=[shared.leafA,shared.leafB,shared.leafC];
  const fernGeometry=new THREE.ConeGeometry(.13,1.3,5,1);
  for(let fernIndex=0;fernIndex<118;fernIndex++){
    const x=(random()-.5)*250;
    const z=(random()-.5)*250;
    if(excluded(x,z)||Math.hypot(x+17,z+45)<31)continue;
    const fern=new THREE.Group();
    const frondCount=7;
    for(let frond=0;frond<frondCount;frond++){
      const angle=(frond/frondCount)*Math.PI*2+random()*.18;
      const leaf=new THREE.Mesh(fernGeometry,fernMaterials[frond%fernMaterials.length]);
      leaf.position.set(Math.cos(angle)*.38,.56+random()*.15,Math.sin(angle)*.38);
      leaf.rotation.z=Math.cos(angle)*-.72;
      leaf.rotation.x=Math.sin(angle)*.72;
      leaf.scale.set(.62+random()*.3,.72+random()*.42,.62+random()*.3);
      leaf.castShadow=false;
      fern.add(leaf);
    }
    fern.position.set(x,heightAt(x,z),z);
    fern.rotation.y=random()*Math.PI*2;
    scene.add(fern);
    worldObjects.push(fern);
  }

  const bushGeo = new THREE.IcosahedronGeometry(0.72, 1);
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x4f7447, roughness: 1 });
  for (let i = 0; i < 84; i++) {
    const x = (random() - 0.5) * 245;
    const z = (random() - 0.5) * 245;
    if (excluded(x, z)) continue;
    const y = heightAt(x, z);
    const group = new THREE.Group();
    for (let j = 0; j < 3; j++) {
      const bush = new THREE.Mesh(bushGeo, j === 1 ? shared.leafC : bushMat);
      bush.position.set((j - 1) * 0.55, 0.55 + random() * 0.18, (random() - 0.5) * 0.42);
      bush.scale.set(1, 0.9, 0.95);
      bush.castShadow = false;
      group.add(bush);
    }
    group.position.set(x, y, z);
    scene.add(group);
    addCollider(x, z, 0.95, "bush");
  }

  // Ranger cabin with log walls, pitched roof, front porch, glass panes and chimney.
  const cabin = new THREE.Group();
  const cabinX = 26, cabinZ = 8, cabinY = heightAt(cabinX, cabinZ);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x826448, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x39463b, roughness: 0.88 });
  addBox(cabin, 11, 5.2, 9, wallMat, 0, 2.6, 0);
  for (let row = 0; row < 7; row++) {
    const y = 0.45 + row * 0.72;
    const front = addCylinder(cabin, 0.24, 0.24, 10.6, row % 2 ? shared.wood : shared.trunkLight, 0, y, 4.55, 10, Math.PI / 2);
    front.rotation.z = Math.PI / 2;
    const sideA = addCylinder(cabin, 0.24, 0.24, 8.7, shared.wood, -5.35, y, 0, 10, Math.PI / 2);
    sideA.rotation.x = Math.PI / 2;
    const sideB = addCylinder(cabin, 0.24, 0.24, 8.7, shared.wood, 5.35, y, 0, 10, Math.PI / 2);
    sideB.rotation.x = Math.PI / 2;
  }
  const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(6.7, 0.45, 10.2), roofMat);
  roofLeft.position.set(-2.25, 5.45, 0);
  roofLeft.rotation.z = -0.52;
  roofLeft.castShadow = true;
  cabin.add(roofLeft);
  const roofRight = new THREE.Mesh(new THREE.BoxGeometry(6.7, 0.45, 10.2), roofMat);
  roofRight.position.set(2.25, 5.45, 0);
  roofRight.rotation.z = 0.52;
  roofRight.castShadow = true;
  cabin.add(roofRight);
  addBox(cabin, 2.2, 3.5, 0.3, shared.woodDark, 0, 1.75, 4.72);
  addBox(cabin, 1.15, 2.65, 0.14, shared.wood, 0, 1.45, 4.92);
  addBox(cabin, 2.3, 0.18, 0.18, shared.metal, 0, 2.55, 5.02);
  for (const x of [-3.5, 3.5]) {
    addBox(cabin, 1.65, 1.5, 0.18, shared.glass, x, 3.15, 4.68);
    addBox(cabin, 1.82, 0.12, 0.25, shared.woodDark, x, 3.15, 4.8);
    addBox(cabin, 0.12, 1.6, 0.25, shared.woodDark, x, 3.15, 4.8);
    addBox(cabin, 0.12, 1.6, 0.25, shared.woodDark, x - 0.8, 3.15, 4.8);
  }
  addBox(cabin, 5.2, 0.35, 3, shared.woodDark, 0, 0.2, 6.2);
  for (let i = 0; i < 4; i++) addBox(cabin, 0.24, 0.5, 0.24, shared.wood, -2.2 + i * 1.45, 0.35, 7.25);
  const chimney = addBox(cabin, 1.2, 3.2, 1.2, shared.darkRock, -3.8, 6.1, -2.8);
  chimney.rotation.y = 0.2;
  cabin.position.set(cabinX, cabinY, cabinZ);
  cabin.rotation.y = -0.3;
  scene.add(cabin);
  addCollider(cabinX, cabinZ, 7.4, "ranger cabin");
  worldObjects.push(cabin);
  landmarkMeshes["ranger-cabin"] = cabin;

  // The wreck is visibly broken into a fuselage, wing sections and a bent propeller.
  const wreck = new THREE.Group();
  const fuselage = addCylinder(wreck, 1.15, 1.25, 11, shared.metal, 0, 2.3, 0, 18, Math.PI / 2);
  fuselage.rotation.z = 0.12;
  addCylinder(wreck, 1.18, 0.8, 2.2, shared.metal, 5.9, 2.65, 0, 16, Math.PI / 2);
  const wing = addBox(wreck, 2.4, 0.22, 16, shared.metal, -0.7, 2.6, 0.2);
  wing.rotation.y = 0.18;
  const brokenWing = addBox(wreck, 1.8, 0.18, 7.2, shared.metal, 4.8, 1.25, 7);
  brokenWing.rotation.set(0.08, -0.5, 0.5);
  addCylinder(wreck, 0.1, 0.1, 2.8, shared.metal, -6.5, 2.5, 0, 10, Math.PI / 2);
  for (let i = 0; i < 3; i++) addBox(wreck, 0.15, 1.8, 0.15, shared.woodDark, -7.5 + i * 0.5, 1.1, 1 + i * 0.35);
  const tail = addBox(wreck, 2.7, 0.15, 2.2, shared.metal, -5.9, 4, 0);
  tail.rotation.x = -0.22;
  wreck.position.set(0, heightAt(0, 24), 24);
  wreck.rotation.y = 0.65;
  scene.add(wreck);
  addCollider(0, 24, 7.2, "aircraft wreck");
  landmarkMeshes["crash-site"] = wreck;
  worldObjects.push(wreck);

  // Old timber bridge.
  const bridge = new THREE.Group();
  for (let i = 0; i < 13; i++) {
    const plank = addBox(bridge, 5, 0.22, 0.82, i % 2 ? shared.wood : shared.trunkLight, 0, 1.1, -5.2 + i * 0.87);
    plank.rotation.y = 0.3;
  }
  for (const side of [-2.6, 2.6]) {
    addBox(bridge, 0.2, 2.0, 11.5, shared.woodDark, side, 2.0, 0);
    for (let i = 0; i < 6; i++) addBox(bridge, 0.22, 1.1, 0.22, shared.wood, side, 1.45, -5 + i * 2);
  }
  bridge.position.set(46, heightAt(46, -25), -25);
  bridge.rotation.y = 0.85;
  scene.add(bridge);
  addCollider(46, -25, 4.2, "bridge supports");
  landmarkMeshes["old-bridge"] = bridge;

  // Radio tower is a triangular lattice, with a beacon at the top.
  const tower = new THREE.Group();
  const towerHeight = 20;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const x = Math.cos(a) * 3.1;
    const z = Math.sin(a) * 3.1;
    const leg = addCylinder(tower, 0.09, 0.15, towerHeight, shared.metal, x * 0.35, towerHeight / 2, z * 0.35, 8);
    leg.position.set(x * 0.35, towerHeight / 2, z * 0.35);
  }
  for (let y = 2; y < towerHeight; y += 2.4) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const b = ((i + 1) / 3) * Math.PI * 2;
      const p1 = new THREE.Vector3(Math.cos(a) * (3.1 - y * 0.1), y, Math.sin(a) * (3.1 - y * 0.1));
      const p2 = new THREE.Vector3(Math.cos(b) * (3.1 - y * 0.1), y + 2.3, Math.sin(b) * (3.1 - y * 0.1));
      const beam = addCylinder(tower, 0.045, 0.045, p1.distanceTo(p2), shared.metal, 0, 0, 0, 6);
      beam.position.copy(p1.clone().add(p2).multiplyScalar(0.5));
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.sub(p1).normalize());
    }
  }
  addCylinder(tower, 0.1, 0.12, 5, shared.metal, 0, 21, 0, 8);
  addSphere(tower, 0.35, new THREE.MeshStandardMaterial({ color: 0xd0b66e, emissive: 0x73552b, emissiveIntensity: 0.5 }), 0, 23.5, 0, 2);
  tower.position.set(68, heightAt(68, -77), -77);
  scene.add(tower);
  addCollider(68, -77, 3.8, "radio tower");
  landmarkMeshes["radio-tower"] = tower;
  worldObjects.push(tower);

  // Cave portal, stone arch, quartz crystals and a dark recess.
  const cave = new THREE.Group();
  const archGeo = new THREE.TorusGeometry(5.1, 1.55, 12, 28, Math.PI);
  const arch = new THREE.Mesh(archGeo, shared.darkRock);
  arch.position.y = 5.5;
  arch.castShadow = true;
  cave.add(arch);
  const caveDark = new THREE.Mesh(new THREE.CircleGeometry(4.3, 32), new THREE.MeshStandardMaterial({ color: 0x101a18, roughness: 1 }));
  caveDark.position.set(0, 3.15, -0.6);
  cave.add(caveDark);
  for (let i = 0; i < 8; i++) {
    const crystalMat = new THREE.MeshStandardMaterial({ color: i % 2 ? 0x91b8b0 : 0x739b9a, emissive: 0x214b4a, emissiveIntensity: 0.18, roughness: 0.25 });
    const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.25 + random() * 0.22, 1.6 + random() * 1.6, 6), crystalMat);
    crystal.position.set(-5 + random() * 10, 0.6 + random() * 1.1, 1.7);
    crystal.rotation.z = (random() - 0.5) * 0.35;
    crystal.castShadow = true;
    cave.add(crystal);
  }
  cave.position.set(-76, heightAt(-76, 48), 48);
  cave.rotation.y = 0.15;
  scene.add(cave);
  addCollider(-76, 48, 6.4, "cave wall");
  landmarkMeshes["cave-mouth"] = cave;
  worldObjects.push(cave);

  // Ridge lookout, with railing and a small survey marker.
  const lookout = new THREE.Group();
  addBox(lookout, 10, 0.45, 8, shared.woodDark, 0, 4.2, 0);
  for (const x of [-4.7, 4.7]) for (const z of [-3.7, 3.7]) addBox(lookout, 0.22, 3.0, 0.22, shared.wood, x, 2.8, z);
  for (const z of [-3.7, 3.7]) addBox(lookout, 9.6, 0.18, 0.18, shared.wood, 0, 3.7, z);
  for (const x of [-4.7, 4.7]) addBox(lookout, 0.18, 0.18, 7.5, shared.wood, x, 3.7, 0);
  lookout.position.set(78, heightAt(78, 34), 34);
  scene.add(lookout);
  addCollider(78, 34, 6.2, "lookout platform");
  landmarkMeshes["lookout"] = lookout;
  worldObjects.push(lookout);

  // Simple readable markers at selected landmarks.
  function makeSign(x, z, title) {
    const g = new THREE.Group();
    addBox(g, 1.9, 0.75, 0.14, shared.woodDark, 0, 1.6, 0);
    addBox(g, 1.45, 0.42, 0.04, shared.cream, 0, 1.62, 0.1);
    addCylinder(g, 0.09, 0.1, 2.2, shared.wood, -0.58, 0.65, 0, 8);
    addCylinder(g, 0.09, 0.1, 2.2, shared.wood, 0.58, 0.65, 0, 8);
    g.position.set(x, heightAt(x, z), z);
    scene.add(g);
    worldObjects.push(g);
  }
  makeSign(26, -3, "RANGER CABIN");
  makeSign(66, -68, "OLD RELAY");
  makeSign(-71, 44, "QUARTZ CAVE");

  function addInteractable(id,title,x,z,message,build){
    const group=new THREE.Group();
    build(group);
    group.position.set(x,heightAt(x,z),z);
    group.name="interaction-"+id;
    scene.add(group);
    const entry={id,title,x,z,message,mesh:group,used:false};
    interactables.push(entry);
    worldObjects.push(group);
    return entry;
  }

  // Story props are physical objects in the world, not automatic landmark triggers.
  const radioLamp=new THREE.MeshStandardMaterial({color:0xe05b45,emissive:0x7c1f14,emissiveIntensity:0.8,roughness:0.35});
  addInteractable(
    "crash-radio","Damaged emergency radio",2.7,29.1,
    "The radio coughs through a wall of static. A broken transmission repeats: “Greywake… survey seven… do not trust the north beacon.”",
    (g)=>{
      addBox(g,1.1,0.36,0.72,shared.metal,0,0.22,0);
      addBox(g,0.92,0.12,0.055,shared.woodDark,0,0.45,0.37);
      addBox(g,0.22,0.08,0.06,shared.cream,-0.25,0.46,0.41);
      for(let i=0;i<2;i++){
        const dial=new THREE.Mesh(new THREE.CylinderGeometry(0.105,0.105,0.075,16),shared.cream);
        dial.rotation.x=Math.PI/2;
        dial.position.set(0.12+i*0.28,0.48,0.42);
        g.add(dial);
      }
      const antenna=new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.04,1.15,8),shared.metal);
      antenna.position.set(-0.38,0.95,-0.22);
      antenna.rotation.z=-0.13;
      antenna.castShadow=true;
      g.add(antenna);
      const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.075,10,8),radioLamp);
      lamp.position.set(0.39,0.48,0.42);
      g.add(lamp);
    }
  );
  addInteractable(
    "ranger-map","Ranger's field map",22,16,
    "The map shows an old footpath from the cabin to Quartz Cave, then north toward a survey marker that has been crossed out in red pencil.",
    (g)=>{
      addBox(g,0.14,2.15,0.16,shared.woodDark,-0.85,1.05,0);
      addBox(g,0.14,2.15,0.16,shared.woodDark,0.85,1.05,0);
      addBox(g,1.95,0.14,0.18,shared.wood,0,2.02,0);
      addBox(g,1.95,0.14,0.18,shared.wood,0,0.12,0);
      addBox(g,1.62,1.62,0.045,shared.cream,0,1.08,0.11);
      for(let i=0;i<5;i++){
        const route=addBox(g,0.78-i*0.055,0.025,0.02,shared.leafA,-0.05+i*0.045,0.85+i*0.15,0.145);
        route.rotation.z=(i%2?0.48:-0.36);
      }
      addSphere(g,0.12,radioLamp,0.42,1.54,0.17,1);
    }
  );
  addInteractable(
    "relay-console","Relay control console",68,-71,
    "The console replays the final relay log: the northern survey beacon was deliberately powered down after the last team reported an impossible signal.",
    (g)=>{
      addBox(g,1.75,1.25,0.85,shared.metal,0,0.72,0);
      addBox(g,1.48,0.74,0.055,shared.darkRock,0,0.92,0.45);
      addBox(g,0.92,0.055,0.035,shared.leafA,0,1.13,0.49);
      for(let i=0;i<3;i++){
        const dial=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,0.08,14),shared.cream);
        dial.rotation.x=Math.PI/2;
        dial.position.set(-0.43+i*0.43,0.68,0.49);
        g.add(dial);
      }
      const mast=new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.07,1.15,8),shared.metal);
      mast.position.set(0.82,1.35,-0.15);
      mast.rotation.z=-0.1;
      mast.castShadow=true;
      g.add(mast);
    }
  );



  const nodeMaterials = {
    branch: shared.wood, log: shared.trunk, stone: shared.rock, flint: shared.darkRock,
    berry: new THREE.MeshStandardMaterial({ color: 0x8b3e56, roughness: 0.45 }),
    mushroom: new THREE.MeshStandardMaterial({ color: 0xb86f4f, roughness: 0.85 }),
    herb: new THREE.MeshStandardMaterial({ color: 0x8ab56e, roughness: 0.9 }),
    fiber: new THREE.MeshStandardMaterial({ color: 0x9da85e, roughness: 1 }),
    resin: new THREE.MeshStandardMaterial({ color: 0xe0a34c, roughness: 0.35 }),
    clean_water: new THREE.MeshStandardMaterial({ color: 0x8bd3d4, emissive: 0x1f696e, emissiveIntensity: 0.25 }),
    radio_part: shared.metal,
    battery: new THREE.MeshStandardMaterial({ color: 0x607e67, metalness: 0.4, roughness: 0.45 }),
    cave_crystal: new THREE.MeshStandardMaterial({ color: 0x84b8b3, emissive: 0x244d55, emissiveIntensity: 0.2, roughness: 0.2 }),
    old_coin: new THREE.MeshStandardMaterial({ color: 0xc9a85e, metalness: 0.7, roughness: 0.28 }),
    research_note: shared.cream
  };
  function makeNodeMesh(type) {
    const g = new THREE.Group();
    const mat = nodeMaterials[type] || shared.wood;
    if (type === "branch" || type === "log") {
      addCylinder(g, 0.12, 0.15, type === "log" ? 1.8 : 1.2, mat, 0, 0.12, 0, 8, 0, Math.PI / 2);
    } else if (type === "stone" || type === "flint") {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 1), mat);
      r.position.y = 0.35; r.scale.set(1.3, 0.75, 0.9); r.castShadow = true; g.add(r);
    } else if (type === "berry") {
      for (let i = 0; i < 5; i++) addSphere(g, 0.16, mat, Math.cos(i * 1.25) * 0.42, 0.45 + (i % 2) * 0.25, Math.sin(i * 1.25) * 0.42, 1);
      addSphere(g, 0.4, shared.leafA, 0, 0.25, 0, 1);
    } else if (type === "mushroom") {
      addCylinder(g, 0.13, 0.17, 0.5, shared.cream, 0, 0.28, 0, 8);
      addSphere(g, 0.42, mat, 0, 0.58, 0, 1);
    } else if (type === "herb" || type === "fiber") {
      for (let i = 0; i < 5; i++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.85, 4), mat);
        leaf.position.set(Math.cos(i * 1.25) * 0.28, 0.42, Math.sin(i * 1.25) * 0.28);
        leaf.rotation.z = (random() - 0.5) * 0.7;
        leaf.castShadow = true; g.add(leaf);
      }
    } else if (type === "clean_water") {
      const drop = addSphere(g, 0.43, mat, 0, 0.58, 0, 2);
      drop.scale.set(0.8, 1.2, 0.8);
    } else if (type === "radio_part" || type === "battery") {
      addBox(g, 0.65, 0.4, 0.5, mat, 0, 0.42, 0);
      addBox(g, 0.2, 0.1, 0.14, shared.cream, 0.18, 0.65, 0.02);
    } else if (type === "cave_crystal") {
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.3, 6), mat);
      crystal.position.y = 0.68; crystal.castShadow = true; g.add(crystal);
    } else if (type === "old_coin") {
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 18), mat);
      coin.rotation.x = Math.PI / 2; coin.position.y = 0.3; g.add(coin);
    } else if (type === "research_note") {
      addBox(g, 0.65, 0.08, 0.48, mat, 0, 0.22, 0);
    } else {
      addSphere(g, 0.3, mat, 0, 0.3, 0, 1);
    }
    return g;
  }
  const addNode = (type, x, z, amount = 1, label = null) => {
    const group = makeNodeMesh(type);
    group.position.set(x, heightAt(x, z), z);
    scene.add(group);
    nodes.push({
      id: "node-" + nodes.length, type, x, z, y: heightAt(x,z), amount,
      label: label || (type.replaceAll("_"," ") + " supply"),
      mesh: group, active: true, respawnAt: 0, radius: type === "log" ? 2.2 : 1.65
    });
    return group;
  };
  const resourcePatches = [
    ["branch", 18],["stone", 15],["berry", 13],["mushroom", 11],["herb", 13],["fiber", 12],["flint", 8],["resin", 6]
  ];
  const safeLocations = [
    [-38, -8],[-60, -22],[-48, 38],[12, 54],[36, 68],[-91, -30],[-103, 58],[96, -12],[55, 81],[-5, -88]
  ];
  for (const [type, count] of resourcePatches) {
    for (let i = 0; i < count; i++) {
      let x = 0, z = 0, tries = 0;
      do {
        const patch = safeLocations[i % safeLocations.length];
        x = patch[0] + (random() - 0.5) * 21;
        z = patch[1] + (random() - 0.5) * 21;
        tries++;
      } while ((excluded(x,z) || ((x + 17) / 31) ** 2 + ((z + 45) / 34) ** 2 < 1.1) && tries < 18);
      if (tries < 18) addNode(type, x, z, type === "branch" ? 2 : 1);
    }
  }
  // Fixed story supplies are placed close to recognizable locations.
  addNode("clean_water", -4, 56, 2, "Clear spring water");
  addNode("clean_water", -101, 63, 2, "West spring");
  addNode("radio_part", 5, 31, 1, "Crate of radio components");
  addNode("radio_part", 70, -70, 1, "Relay maintenance crate");
  addNode("battery", 30, 2, 1, "Sealed ranger battery");
  addNode("research_note", 26, 13, 1, "Ranger's field note");
  addNode("cave_crystal", -71, 50, 2, "Quartz cluster");
  addNode("old_coin", 50, 72, 1, "Orchard keepsake");
  addNode("log", -92, -32, 2, "Windfall timber");
  // Extra supply caches support the wider crafting catalogue and story restoration tasks.
  addNode("bark", 12, 18, 2, "Loose pine bark");
  addNode("bark", -35, 42, 2, "Dry bark bundle");
  addNode("stick", 20, 42, 2, "Straight branches");
  addNode("rope", 30, 12, 1, "Ranger rope coil");
  addNode("canvas", 4, 27, 1, "Aircraft canvas");
  addNode("cloth", -4, 29, 2, "Torn survival cloth");
  addNode("thread", 28, 15, 2, "Ranger sewing thread");
  addNode("leather", 48, 74, 1, "Old leather satchel");
  addNode("hide", -51, 24, 1, "Naturally shed hide");
  addNode("feather", -44, 15, 2, "Deer glade feathers");
  addNode("scrap_metal", 7, 29, 2, "Aircraft metal scraps");
  addNode("scrap_metal", 71, -73, 2, "Relay tower scrap");
  addNode("wire", 4, 30, 2, "Damaged radio wiring");
  addNode("glass", 29, 5, 1, "Ranger cabin glass");
  addNode("nuts", 57, 75, 3, "Orchard hazelnuts");
  addNode("mint", 4, 62, 2, "Creekside wild mint");
  addNode("apple", 53, 72, 2, "Wild orchard apples");
  addNode("pear", 59, 69, 2, "Wild orchard pears");
  addNode("wild_garlic", -58, -15, 2, "Forest garlic patch");
  addNode("honey", -88, -29, 1, "Hollow-tree honey");
  addNode("dried_fish", 46, -20, 1, "Old bridge supply tin");
  addNode("fish", 12, 61, 2, "Creek trout pool");
  addNode("map_fragment", 27, 14, 1, "Survey map scrap");
  addNode("research_note", -75, 51, 1, "Cave research note");
  addNode("battery", 72, -75, 1, "Relay backup battery");

  // Ambient wildlife: deer and rabbits wander within their home clearings.
  const animals = [];
  const deerMat = new THREE.MeshStandardMaterial({ color: 0x98744d, roughness: 0.9 });
  const deerLight = new THREE.MeshStandardMaterial({ color: 0xd8c4a1, roughness: 0.95 });
  const rabbitMat = new THREE.MeshStandardMaterial({ color: 0x8a8173, roughness: 0.95 });
  function makeDeer(x, z) {
    const g = new THREE.Group();
    addBox(g, 0.62, 0.72, 1.35, deerMat, 0, 1.25, 0);
    addSphere(g, 0.4, deerMat, 0, 1.85, -0.65, 1);
    addSphere(g, 0.3, deerLight, 0, 1.12, 0.68, 1);
    for (const dx of [-0.2,0.2]) for (const dz of [-0.46,0.46]) addCylinder(g, 0.075, 0.09, 0.9, deerMat, dx, 0.48, dz, 7);
    for (const dx of [-0.2,0.2]) {
      addCylinder(g, 0.035, 0.045, 0.85, deerMat, dx, 2.45, -0.8, 7, 0, -0.25);
      addCylinder(g, 0.025, 0.03, 0.48, deerMat, dx + (dx < 0 ? -0.2 : 0.2), 2.78, -0.82, 6, 0, dx < 0 ? 0.6 : -0.6);
    }
    g.position.set(x, heightAt(x,z), z);
    scene.add(g);
    animals.push({ group:g, kind:"deer", homeX:x, homeZ:z, x, z, angle:random()*Math.PI*2, speed:0.6, phase:random()*6 });
  }
  function makeRabbit(x, z) {
    const g = new THREE.Group();
    addSphere(g, 0.42, rabbitMat, 0, 0.42, 0, 1);
    addSphere(g, 0.28, rabbitMat, 0, 0.72, -0.33, 1);
    for (const dx of [-0.16,0.16]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.42, 3, 5), rabbitMat);
      ear.position.set(dx, 1.12, -0.42); ear.rotation.z = dx < 0 ? -0.12 : 0.12; g.add(ear);
    }
    g.position.set(x, heightAt(x,z), z);
    scene.add(g);
    animals.push({ group:g, kind:"rabbit", homeX:x, homeZ:z, x, z, angle:random()*Math.PI*2, speed:0.8, phase:random()*6 });
  }
  for (const p of [[-48,18],[-53,22],[-43,12],[58,82],[61,76]]) makeDeer(p[0],p[1]);
  for (const p of [[-60,-12],[-67,-18],[-39,37],[14,60],[93,-16],[51,66]]) makeRabbit(p[0],p[1]);

  // A few distinct field props make the world feel lived in.
  for (let i = 0; i < 26; i++) {
    const x = (random() - 0.5) * 240, z = (random() - 0.5) * 240;
    if (excluded(x,z)) continue;
    const mat = new THREE.MeshStandardMaterial({ color: 0x8c8972, roughness: 1 });
    const stump = new THREE.Group();
    addCylinder(stump, 0.55, 0.68, 0.8, shared.trunk, 0, 0.4, 0, 12);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.55,0.55,0.05,12), mat);
    top.position.y = 0.82; stump.add(top);
    stump.position.set(x,heightAt(x,z),z);
    scene.add(stump);
    addCollider(x,z,0.62,"stump");
  }

  // Low-detail but legible cabin smoke, a small solar glint, and a few directional trail stones.
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0xb9c5c0, transparent: true, opacity: 0.13, depthWrite: false });
  const smoke = [];
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.5 + i * 0.12, 10, 8), smokeMat);
    puff.position.set(cabinX - 3.8, cabinY + 7 + i * 1.5, cabinZ - 2.8);
    scene.add(puff);
    smoke.push(puff);
  }

  const buildPieces = [];
  function addBuilt(type, x, z, storedWater = 0) {
    const group = new THREE.Group();
    const y = heightAt(x,z);
    let fireParts = null;
    if (type === "campfire") {
      for (let i = 0; i < 4; i++) {
        const log = addCylinder(group,0.17,0.2,2.2,shared.trunk,0,0.22,0,8,Math.PI/2,0);
        log.rotation.y = i * Math.PI/2;
      }
      const emberMat = new THREE.MeshStandardMaterial({ color:0xff8d38, emissive:0xb94d16, emissiveIntensity:1.2 });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45,1.4,8),emberMat);
      flame.position.y = 0.95; group.add(flame);
      const light = new THREE.PointLight(0xffa35c,1.4,13,2);
      light.position.y = 1.1; group.add(light);
      fireParts = { flame, light };
    } else if (type === "lean_to") {
      for (let i = -1; i <= 1; i += 2) {
        const pole = addCylinder(group,0.09,0.12,3.5,shared.wood,i*2.1,1.65,0,8,0,0.45);
        pole.rotation.z = i * 0.25;
      }
      const tarp = new THREE.Mesh(new THREE.BoxGeometry(4.5,0.14,3.5),shared.canvas);
      tarp.position.set(0,2.7,-0.3); tarp.rotation.z = -0.35; tarp.castShadow = true; group.add(tarp);
      addBox(group,4.1,0.18,0.18,shared.wood,0,0.3,1.2);
    } else if (type === "workbench") {
      addBox(group,3.0,0.22,1.35,shared.wood,0,1.15,0);
      for (const x0 of [-1.25,1.25]) for (const z0 of [-0.48,0.48]) addBox(group,0.18,1.1,0.18,shared.woodDark,x0,0.55,z0);
      addBox(group,1.2,0.55,0.12,shared.metal,0,1.5,-0.45);
    } else if (type === "rain_collector") {
      addBox(group,2.3,0.16,2.3,shared.canvas,0,2.4,0);
      addCylinder(group,0.12,0.18,2.35,shared.wood,0,1.2,0,8);
      const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.7,0.62,0.6,16),shared.metal);
      tub.position.set(0,0.32,0); group.add(tub);
    }
    group.position.set(x,y,z);
    scene.add(group);
    buildPieces.push({ type, x, z, mesh:group, water:Math.max(0,Number(storedWater)||0), ...(fireParts || {}) });
    addCollider(x,z,type === "campfire" ? 1.5 : 2.2,type);
    return group;
  }

  let weather = "Clear";
  function setWeather(next) {
    weather = next;
    if (next === "Rain") {
      scene.fog.density = 0.0058;
      hemi.intensity = 1.0;
      sun.intensity = 0.8;
    } else if (next === "Overcast") {
      scene.fog.density = 0.0045;
      hemi.intensity = 1.0;
      sun.intensity = 1.35;
    } else {
      scene.fog.density = 0.0033;
      hemi.intensity = 1.35;
      sun.intensity = 2.1;
    }
  }

  function update(dt, worldTime, playerPosition) {
    const windTime=worldTime*0.00072;
    for(const material of windMaterials){
      if(material.userData.windShader){
        material.userData.windShader.uniforms.wildwakeTime.value=windTime;
      }
    }
    water.position.y = 1.08 + Math.sin(worldTime * 0.0014) * 0.035;
    water.material.opacity = 0.76 + Math.sin(worldTime * 0.001) * 0.035;
    if(water.material.normalMap){
      const flow=worldTime*0.000018;
      water.material.normalMap.offset.set(flow,flow*0.63);
    }
    for (const piece of buildPieces) {
      if(piece.type==="rain_collector"&&weather==="Rain")piece.water=Math.min(8,piece.water+dt*0.05);
      if (piece.flame && piece.light) {
        const flicker = 0.88 + (Math.sin(worldTime * 0.014 + piece.x) + 1) * 0.13;
        piece.flame.scale.set(1, flicker, 1);
        piece.light.intensity = 1.15 + (Math.sin(worldTime * 0.018 + piece.z) + 1) * 0.32;
      }
    }
    for (let i = 0; i < smoke.length; i++) {
      const puff = smoke[i];
      puff.position.y = cabinY + 7 + i * 1.45 + Math.sin(worldTime * 0.0008 + i) * 0.35;
      puff.position.x = cabinX - 3.8 + Math.sin(worldTime * 0.0004 + i * 1.4) * 0.55;
      puff.scale.setScalar(0.75 + ((Math.sin(worldTime * 0.0005 + i) + 1) * 0.18));
    }
    for (const animal of animals) {
      const dx = animal.x - playerPosition.x;
      const dz = animal.z - playerPosition.z;
      const distance = Math.hypot(dx,dz);
      if (distance < (animal.kind === "deer" ? 12 : 7)) {
        animal.angle = Math.atan2(-dz,-dx);
        animal.speed = animal.kind === "deer" ? 3.4 : 2.4;
      } else {
        animal.speed = animal.kind === "deer" ? 0.55 : 0.7;
        animal.angle += Math.sin(worldTime * 0.0002 + animal.phase) * dt * 0.12;
        const homeDistance = Math.hypot(animal.x - animal.homeX, animal.z - animal.homeZ);
        if (homeDistance > 10) animal.angle = Math.atan2(animal.homeZ-animal.z,animal.homeX-animal.x);
      }
      animal.x += Math.cos(animal.angle) * animal.speed * dt;
      animal.z += Math.sin(animal.angle) * animal.speed * dt;
      animal.group.position.set(animal.x,heightAt(animal.x,animal.z),animal.z);
      animal.group.rotation.y = -animal.angle + Math.PI/2;
      animal.group.position.y += Math.abs(Math.sin(worldTime * 0.006 + animal.phase)) * (animal.kind === "deer" ? 0.035 : 0.07);
    }
  }

  function nearby(player, maxDistance = 4.5) {
    let best = null;
    let bestDistance = maxDistance;
    for (const node of nodes) {
      if (!node.active) continue;
      const d = Math.hypot(player.x-node.x, player.z-node.z);
      if (d < bestDistance) {
        bestDistance = d;
        best = { kind:"node", data:node, distance:d, label:"Gather " + node.label };
      }
    }
    for (const landmark of landmarks) {
      const d = Math.hypot(player.x-landmark.x, player.z-landmark.z);
      if (d < Math.min(maxDistance + 1, landmark.radius * 0.65) && d < bestDistance + 0.15) {
        bestDistance = d;
        best = { kind:"landmark", data:landmark, distance:d, label:"Inspect " + landmark.name };
      }
    }
    for (const piece of buildPieces) {
      const d = Math.hypot(player.x-piece.x,player.z-piece.z);
      if (d < maxDistance && d < bestDistance) {
        bestDistance=d; best={kind:"build",data:piece,distance:d,label:"Use " + piece.type.replaceAll("_"," ")};
      }
    }
    for(const entry of interactables){
      const d=Math.hypot(player.x-entry.x,player.z-entry.z);
      if(d<maxDistance&&d<bestDistance){
        bestDistance=d;
        best={kind:"interactable",data:entry,distance:d,label:(entry.used?"Reinspect ":"Inspect ")+entry.title};
      }
    }
    return best;
  }

  function collectNode(node, now) {
    if (!node || !node.active) return false;
    node.active = false;
    node.mesh.visible = false;
    node.respawnAt = now + (node.type === "radio_part" || node.type === "battery" ? 99999999 : 150);
    return true;
  }
  function respawnNodes(now) {
    for (const node of nodes) {
      if (!node.active && now >= node.respawnAt) {
        node.active = true;
        node.mesh.visible = true;
      }
    }
  }

  function interact(entry){
    if(!entry)return null;
    const found=interactables.find(item=>item.id===entry.id);
    if(!found)return null;
    const firstVisit=!found.used;
    found.used=true;
    return {id:found.id,message:found.message,firstVisit};
  }
  function setInteracted(ids=[]){
    const used=new Set(Array.isArray(ids)?ids:[]);
    for(const entry of interactables)entry.used=used.has(entry.id);
  }
  function getInteracted(){
    return interactables.filter(entry=>entry.used).map(entry=>entry.id);
  }
  function collectRainwater(piece){
    if(!piece||piece.type!=="rain_collector")return 0;
    const amount=Math.floor(piece.water||0);
    piece.water=Math.max(0,(piece.water||0)-amount);
    return amount;
  }

  function updateDaylight(hours) {
    const angle = ((hours - 6) / 24) * Math.PI * 2;
    const daylight = Math.max(0,Math.sin(angle));
    const twilight = Math.max(0,1-Math.abs(hours-6)/2)*0.22 + Math.max(0,1-Math.abs(hours-18)/2)*0.22;
    sun.position.set(Math.cos(angle)*110,18+daylight*110,Math.sin(angle)*80);
    sun.intensity = 0.3 + daylight * (weather === "Rain" ? 0.72 : weather === "Overcast" ? 1.1 : 2.0) + twilight;
    hemi.intensity = 0.38 + daylight * (weather === "Rain" ? 0.88 : 1.42);
    fillLight.intensity = 0.18 + daylight * (weather === "Rain" ? 0.24 : 0.5);
    const night = 1-daylight;
    const skyColor = new THREE.Color().setRGB(
      0.055 + daylight*0.55,
      0.085 + daylight*0.62,
      0.11 + daylight*0.62
    );
    scene.background = skyColor;
    scene.fog.color.copy(skyColor);
    scene.fog.density = (weather === "Rain" ? 0.005 : weather === "Overcast" ? 0.0041 : 0.0031) + night*0.001;
  }

  function getGroundHeight(x,z) { return heightAt(x,z); }

  return {
    terrain, waterSurfaces:[lakeBed,shore,water,creekMesh], colliders, nodes, landmarks, animals, buildPieces, interactables,
    heightAt, getGroundHeight, nearby, collectNode, respawnNodes, interact, setInteracted, getInteracted, collectRainwater,
    update, setWeather, updateDaylight, addBuilt, landmarkMeshes, worldObjects,
    terrainSize, bounds: 128, weather: () => weather, sun, hemi
  };
}
