const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
const smooth = (a,b,value) => {
  const t=clamp((value-a)/(b-a),0,1);
  return t*t*(3-2*t);
};

function randomFactory(seed) {
  let state=seed>>>0;
  return () => {
    state=(state*1664525+1013904223)>>>0;
    return state/4294967296;
  };
}

function latticeHash(x,y,seed) {
  let n=(x*374761393+y*668265263+seed*1442695041)>>>0;
  n=(n^(n>>>13))*1274126177;
  n=(n^(n>>>16))>>>0;
  return n/4294967295;
}

function valueNoise(x,y,scale,seed) {
  const px=x*scale, py=y*scale;
  const ix=Math.floor(px), iy=Math.floor(py);
  const fx=px-ix, fy=py-iy;
  const u=fx*fx*(3-2*fx), v=fy*fy*(3-2*fy);
  const wrap=(value,period)=>((value%period)+period)%period;
  const x0=wrap(ix,scale),x1=wrap(ix+1,scale);
  const y0=wrap(iy,scale),y1=wrap(iy+1,scale);
  const a=latticeHash(x0,y0,seed);
  const b=latticeHash(x1,y0,seed);
  const c=latticeHash(x0,y1,seed);
  const d=latticeHash(x1,y1,seed);
  const top=a+(b-a)*u;
  const bottom=c+(d-c)*u;
  return top+(bottom-top)*v;
}

function fractal(x,y,seed) {
  return valueNoise(x,y,3,seed)*0.48
    +valueNoise(x,y,7,seed+31)*0.27
    +valueNoise(x,y,17,seed+73)*0.16
    +valueNoise(x,y,43,seed+131)*0.09;
}

function makeCanvasTexture(THREE,canvas,repeatX=1,repeatY=1,color=true) {
  const texture=new THREE.CanvasTexture(canvas);
  texture.wrapS=THREE.RepeatWrapping;
  texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(repeatX,repeatY);
  texture.anisotropy=8;
  texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  if(color) texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

function paintGround(size,seed) {
  const canvas=document.createElement("canvas");
  canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  const image=ctx.createImageData(size,size);
  for(let y=0;y<size;y++){
    for(let x=0;x<size;x++){
      const u=x/size,v=y/size;
      const broad=fractal(u,v,seed);
      const detail=valueNoise(u,v,92,seed+11);
      const grain=valueNoise(u,v,220,seed+22);
      const damp=valueNoise(u,v,10,seed+33);
      const litterNoise=valueNoise(u,v,24,seed+44);
      const needleNoise=valueNoise(u,v,41,seed+55);
      const path=smooth(0.42,0.82,broad);
      const moss=smooth(0.54,0.87,damp);
      const soil=smooth(0.68,0.92,detail);
      const litter=smooth(0.64,0.91,litterNoise)*(1-moss*.48);
      const needles=smooth(0.58,0.9,needleNoise)*(1-soil*.5);
      const green=[54,91,45];
      const bright=[91,137,67];
      const earth=[103,83,57];
      const wet=[48,83,58];
      const pineNeedles=[68,73,43];
      const leafLitter=[127,101,63];
      const palette=[
        green[0]+(bright[0]-green[0])*moss,
        green[1]+(bright[1]-green[1])*moss,
        green[2]+(bright[2]-green[2])*moss
      ];
      for(let k=0;k<3;k++){
        palette[k]=palette[k]*(1-soil*.52)+earth[k]*soil*.52;
        palette[k]=palette[k]*(1-path*.16)+wet[k]*path*.16;
        palette[k]=palette[k]*(1-needles*.26)+pineNeedles[k]*needles*.26;
        palette[k]=palette[k]*(1-litter*.2)+leafLitter[k]*litter*.2;
      }
      const fleck=(grain-0.5)*19+(detail-0.5)*13;
      const index=(y*size+x)*4;
      image.data[index]=clamp(palette[0]+fleck,0,255);
      image.data[index+1]=clamp(palette[1]+fleck,0,255);
      image.data[index+2]=clamp(palette[2]+fleck*0.55,0,255);
      image.data[index+3]=255;
    }
  }
  ctx.putImageData(image,0,0);
  const rand=randomFactory(seed+9001);
  for(let i=0;i<9500;i++){
    const x=rand()*size,y=rand()*size;
    const radius=0.35+rand()*1.25;
    const green=rand()>0.54;
    ctx.fillStyle=green?"rgba(129,151,77,"+(0.08+rand()*0.2)+")":"rgba(28,39,25,"+(0.08+rand()*0.16)+")";
    ctx.beginPath();ctx.ellipse(x,y,radius,radius*(0.5+rand()),rand()*Math.PI,0,Math.PI*2);ctx.fill();
  }
  // Small leaf fragments and pine-needle groups break up the tiled colour field.
  const litterColours=[
    "rgba(155,116,68,.30)","rgba(113,92,55,.28)",
    "rgba(183,147,83,.22)","rgba(82,105,53,.24)"
  ];
  for(let i=0;i<1450;i++){
    const x=rand()*size,y=rand()*size;
    const length=2.2+rand()*6.2;
    const width=.65+rand()*1.5;
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(rand()*Math.PI);
    ctx.fillStyle=litterColours[Math.floor(rand()*litterColours.length)];
    ctx.beginPath();
    ctx.moveTo(-length*.5,0);
    ctx.quadraticCurveTo(-length*.12,-width*1.6,length*.5,0);
    ctx.quadraticCurveTo(-length*.12,width*1.6,-length*.5,0);
    ctx.fill();
    ctx.restore();
  }
  for(let i=0;i<1050;i++){
    const x=rand()*size,y=rand()*size;
    const length=3+rand()*14;
    ctx.strokeStyle=rand()>.52?"rgba(44,75,38,.26)":"rgba(143,138,79,.18)";
    ctx.lineWidth=.45+rand()*.6;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+(rand()-.5)*length,y+(rand()-.5)*length*.32);
    ctx.stroke();
  }
  for(let i=0;i<620;i++){
    const x=rand()*size,y=rand()*size;
    ctx.strokeStyle="rgba(177,167,115,"+(0.08+rand()*0.12)+")";
    ctx.lineWidth=0.5+rand()*0.65;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rand()-0.5)*12,y+(rand()-0.5)*5);ctx.stroke();
  }
  return canvas;
}

function paintBark(size,seed) {
  const canvas=document.createElement("canvas");
  canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext("2d");
  const image=ctx.createImageData(size,size);
  for(let y=0;y<size;y++){
    for(let x=0;x<size;x++){
      const u=x/size,v=y/size;
      const broad=fractal(u,v,seed);
      const grain=valueNoise(u,v,26,seed+9);
      const ridge=Math.sin((u*size*0.23)+Math.sin(v*19)*3);
      const crack=smooth(0.68,0.92,valueNoise(u,v,48,seed+41));
      const tone=0.67+broad*0.4+grain*0.15+ridge*0.045-crack*0.24;
      const i=(y*size+x)*4;
      image.data[i]=clamp(79*tone+12,0,255);
      image.data[i+1]=clamp(54*tone+7,0,255);
      image.data[i+2]=clamp(36*tone+4,0,255);
      image.data[i+3]=255;
    }
  }
  ctx.putImageData(image,0,0);
  const rand=randomFactory(seed+442);
  for(let i=0;i<1400;i++){
    const x=rand()*size,y=rand()*size;
    const length=4+rand()*44;
    ctx.strokeStyle=rand()>0.5?"rgba(24,17,12,.25)":"rgba(193,139,83,.14)";
    ctx.lineWidth=0.45+rand()*1.3;
    ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+(rand()-0.5)*3,y+length*.25,x+(rand()-0.5)*6,y+length*.7,x+(rand()-0.5)*4,y+length);ctx.stroke();
  }
  for(let i=0;i<12;i++){
    const x=rand()*size,y=rand()*size;
    ctx.strokeStyle="rgba(29,20,14,.3)";
    ctx.lineWidth=2+rand()*2;
    ctx.beginPath();ctx.ellipse(x,y,3+rand()*5,7+rand()*12,rand()*.3,0,Math.PI*2);ctx.stroke();
  }
  return canvas;
}

function paintLeaves(size,seed) {
  const canvas=document.createElement("canvas");
  canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext("2d");
  const image=ctx.createImageData(size,size);
  for(let y=0;y<size;y++){
    for(let x=0;x<size;x++){
      const broad=fractal(x/size,y/size,seed);
      const fine=valueNoise(x/size,y/size,130,seed+4);
      const hue=broad*0.68+fine*0.32;
      const i=(y*size+x)*4;
      image.data[i]=45+hue*42;
      image.data[i+1]=92+hue*76;
      image.data[i+2]=34+hue*30;
      image.data[i+3]=255;
    }
  }
  ctx.putImageData(image,0,0);
  const rand=randomFactory(seed+120);
  for(let i=0;i<8200;i++){
    const x=rand()*size,y=rand()*size,r=0.45+rand()*3.4;
    const light=rand()>0.46;
    ctx.fillStyle=light?"rgba(155,178,91,"+(0.06+rand()*0.2)+")":"rgba(9,38,19,"+(0.06+rand()*0.23)+")";
    ctx.beginPath();ctx.ellipse(x,y,r*1.4,r*.55,rand()*Math.PI,0,Math.PI*2);ctx.fill();
  }
  return canvas;
}

function paintRock(size,seed) {
  const canvas=document.createElement("canvas");
  canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext("2d");
  const image=ctx.createImageData(size,size);
  for(let y=0;y<size;y++){
    for(let x=0;x<size;x++){
      const n=fractal(x/size,y/size,seed);
      const fine=valueNoise(x/size,y/size,130,seed+7);
      const lichen=smooth(0.68,0.92,valueNoise(x/size,y/size,21,seed+20));
      const grey=93+n*70+fine*18;
      const i=(y*size+x)*4;
      image.data[i]=clamp(grey-lichen*14,0,255);
      image.data[i+1]=clamp(grey+fine*10-lichen*4,0,255);
      image.data[i+2]=clamp(grey+8+lichen*3,0,255);
      image.data[i+3]=255;
    }
  }
  ctx.putImageData(image,0,0);
  const rand=randomFactory(seed+50);
  for(let i=0;i<780;i++){
    const x=rand()*size,y=rand()*size;
    ctx.strokeStyle=rand()>0.5?"rgba(31,39,37,.22)":"rgba(218,221,198,.12)";
    ctx.lineWidth=.5+rand()*1.2;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rand()-.5)*20,y+(rand()-.5)*14);ctx.stroke();
  }
  return canvas;
}

function paintPlanks(size,seed) {
  const canvas=document.createElement("canvas");
  canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext("2d");
  const rand=randomFactory(seed);
  const plankCount=7;
  const plankHeight=size/plankCount;
  for(let row=0;row<plankCount;row++){
    const tone=68+rand()*35;
    ctx.fillStyle="rgb("+Math.round(tone+20)+","+Math.round(tone*.78)+","+Math.round(tone*.53)+")";
    ctx.fillRect(0,row*plankHeight,size,plankHeight-2);
    for(let line=0;line<110;line++){
      const y=row*plankHeight+rand()*plankHeight;
      ctx.strokeStyle=rand()>.45?"rgba(25,19,14,.13)":"rgba(223,174,117,.12)";
      ctx.lineWidth=.4+rand()*1.2;
      ctx.beginPath();ctx.moveTo(rand()*size,y);ctx.bezierCurveTo(size*.35,y+rand()*2-1,size*.65,y+rand()*2-1,size,y+(rand()-.5)*3);ctx.stroke();
    }
    const knotX=rand()*size,knotY=row*plankHeight+plankHeight*.5;
    ctx.strokeStyle="rgba(28,19,12,.24)";
    ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(knotX,knotY,5+rand()*6,2+rand()*4,0,0,Math.PI*2);ctx.stroke();
  }
  return canvas;
}

function paintWaterNormal(size,seed) {
  const canvas=document.createElement("canvas");
  canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="rgb(128,128,255)";ctx.fillRect(0,0,size,size);
  const rand=randomFactory(seed);
  for(let i=0;i<1000;i++){
    const x=rand()*size,y=rand()*size;
    ctx.strokeStyle="rgba(157,199,201,"+(0.1+rand()*.35)+")";
    ctx.lineWidth=.5+rand()*2;
    ctx.beginPath();ctx.ellipse(x,y,4+rand()*24,1+rand()*3,rand()*.6,0,Math.PI*2);ctx.stroke();
  }
  return canvas;
}

export function createWorldMaterials(THREE) {
  const groundMap=makeCanvasTexture(THREE,paintGround(512,4101),18,18,true);
  const barkMap=makeCanvasTexture(THREE,paintBark(512,4102),1.2,2.8,true);
  const leafMap=makeCanvasTexture(THREE,paintLeaves(512,4103),3,3,true);
  const rockMap=makeCanvasTexture(THREE,paintRock(512,4104),2.2,2.2,true);
  const woodMap=makeCanvasTexture(THREE,paintPlanks(512,4105),1.4,1.4,true);
  const waterNormal=makeCanvasTexture(THREE,paintWaterNormal(512,4106),2.2,2.2,false);
  const groundBump=makeCanvasTexture(THREE,paintGround(512,4107),18,18,false);
  const barkBump=makeCanvasTexture(THREE,paintBark(512,4108),1.2,2.8,false);
  const rockBump=makeCanvasTexture(THREE,paintRock(512,4109),2.2,2.2,false);
  const woodBump=makeCanvasTexture(THREE,paintPlanks(512,4110),1.4,1.4,false);
  return {
    ground:new THREE.MeshStandardMaterial({map:groundMap,bumpMap:groundBump,bumpScale:.08,roughness:.96,metalness:0}),
    bark:new THREE.MeshStandardMaterial({map:barkMap,bumpMap:barkBump,bumpScale:.16,roughness:.94,metalness:0}),
    leaves:new THREE.MeshStandardMaterial({map:leafMap,roughness:.9,metalness:0,side:THREE.DoubleSide}),
    rock:new THREE.MeshStandardMaterial({map:rockMap,bumpMap:rockBump,bumpScale:.14,roughness:.98,metalness:0}),
    wood:new THREE.MeshStandardMaterial({map:woodMap,bumpMap:woodBump,bumpScale:.1,roughness:.88,metalness:0}),
    water:new THREE.MeshPhysicalMaterial({color:0x367f96,normalMap:waterNormal,normalScale:new THREE.Vector2(.55,.55),roughness:.13,metalness:.035,transparent:true,opacity:.8,clearcoat:.96,clearcoatRoughness:.1}),
    dispose(){
      for(const texture of [groundMap,barkMap,leafMap,rockMap,woodMap,waterNormal,groundBump,barkBump,rockBump,woodBump]) texture.dispose();
    }
  };
}
