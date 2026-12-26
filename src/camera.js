export function createIsometricCamera(THREE,camera) {
  const target=new THREE.Vector3();
  const desired=new THREE.Vector3();
  const offset=new THREE.Vector3(30,26,30);
  const lookTarget=new THREE.Vector3();
  const smoothing=9.5;
  let zoom=1.12;
  let aspect=window.innerWidth/window.innerHeight;
  const baseHeight=42.5;

  camera.up.set(0,1,0);
  camera.near=0.1;
  camera.far=520;
  camera.zoom=zoom;
  camera.position.set(offset.x,offset.y,offset.z);
  camera.lookAt(0,0,0);
  camera.updateProjectionMatrix();

  function applyFrustum() {
    const height=baseHeight;
    const width=height*aspect;
    camera.left=-width*0.5;
    camera.right=width*0.5;
    camera.top=height*0.5;
    camera.bottom=-height*0.5;
    camera.zoom=zoom;
    camera.updateProjectionMatrix();
  }

  applyFrustum();

  function update(delta,position,focusHeight=1.2) {
    const dt=Math.min(delta,0.05);
    target.set(position.x,position.y+focusHeight,position.z);
    lookTarget.lerp(target,1-Math.exp(-dt*smoothing));
    desired.copy(lookTarget).add(offset);
    camera.position.lerp(desired,1-Math.exp(-dt*smoothing));
    camera.lookAt(lookTarget);
    camera.rotation.z=0;
  }

  function resize(width,height) {
    aspect=width/Math.max(1,height);
    applyFrustum();
  }

  function changeZoom(delta) {
    zoom=Math.max(0.76,Math.min(1.32,zoom+delta));
    camera.zoom=zoom;
    camera.updateProjectionMatrix();
  }

  function reset() {
    zoom=1.12;
    applyFrustum();
  }

  return {
    update,
    resize,
    changeZoom,
    reset,
    get zoom(){return zoom;},
    get direction(){return offset.clone().normalize();}
  };
}
