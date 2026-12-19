import React, { useEffect, useMemo, useRef } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GLView } from 'expo-gl';
import * as THREE from 'three';

function makeScene(gl: any, interiorBarn?: string | null) {
  const isBrowserCanvas = typeof gl?.getContext === 'function' && typeof gl?.drawingBufferWidth !== 'number';
  const width = Math.max(1, isBrowserCanvas ? (gl.clientWidth || 800) : gl.drawingBufferWidth);
  const height = Math.max(1, isBrowserCanvas ? (gl.clientHeight || 420) : gl.drawingBufferHeight);
  const canvas = isBrowserCanvas ? gl : { width, height, clientWidth: width, clientHeight: height, style: {}, addEventListener: () => {}, removeEventListener: () => {} };
  const renderer = isBrowserCanvas
    ? new THREE.WebGLRenderer({ canvas: gl as HTMLCanvasElement, antialias: true, alpha: false })
    : new THREE.WebGLRenderer({ canvas: canvas as unknown as HTMLCanvasElement, context: gl as unknown as WebGLRenderingContext, antialias: true });
  if (isBrowserCanvas) renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x9bd66b, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bd66b);
  scene.fog = new THREE.Fog(0x9bd66b, 18, 38);
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
  let orbitTheta = Math.atan2(13, 18);
  let orbitPhi = Math.acos(15 / Math.sqrt(13*13 + 15*15 + 18*18));
  let orbitRadius = Math.sqrt(13*13 + 15*15 + 18*18);
  const cameraTarget = new THREE.Vector3(0, 0.4, 0);
  const updateCamera = () => {
    orbitPhi = Math.max(0.28, Math.min(1.25, orbitPhi));
    orbitRadius = Math.max(13, Math.min(32, orbitRadius));
    camera.position.set(orbitRadius * Math.sin(orbitPhi) * Math.sin(orbitTheta), orbitRadius * Math.cos(orbitPhi), orbitRadius * Math.sin(orbitPhi) * Math.cos(orbitTheta));
    camera.lookAt(cameraTarget);
  };
  updateCamera();
  scene.add(new THREE.HemisphereLight(0xe8ffd7, 0x7d653e, 2.0));
  const sun = new THREE.DirectionalLight(0xfff1cf, 2.2); sun.position.set(-8, 15, 9); sun.castShadow = true; scene.add(sun);
  const mat = (color: number, roughness = 1) => new THREE.MeshStandardMaterial({ color, roughness });
  const grass = mat(0x79c94d), grass2 = mat(0x8bd65b), soil = mat(0x9b6840), wood = mat(0x8a4c2b), cream = mat(0xffe6b5), red = mat(0xc94f3d), roof = mat(0x9d3e32), white = mat(0xf6f0dc), black = mat(0x34302b), yellow = mat(0xf3c64d), water = new THREE.MeshStandardMaterial({ color:0x42b9d5, roughness:0.25, metalness:0.1 });
  const animated: { object: THREE.Object3D; baseY: number }[] = [];
  const animatedParts: { object: THREE.Object3D; baseX: number; baseZ: number; amount: number; speed: number; phase: number }[] = [];
  const drifting: { object: THREE.Object3D; x: number; y: number; z: number; radius: number; speed: number; phase: number }[] = [];
  const drift = (object: THREE.Object3D, radius = 0.35, speed = 0.001, phase = 0) => drifting.push({ object, x: object.position.x, y: object.position.y, z: object.position.z, radius, speed, phase });
  const animatePart = (object: THREE.Object3D, amount = 0.28, speed = 0.004, phase = 0) => animatedParts.push({ object, baseX: object.rotation.x, baseZ: object.rotation.z, amount, speed, phase });
  const box = (w:number,h:number,d:number,m:THREE.Material,x:number,y:number,z:number, rot=0) => { const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m); o.position.set(x,y,z); o.rotation.y=rot; o.castShadow=true; o.receiveShadow=true; scene.add(o); return o; };
  const sphere = (r:number,m:THREE.Material,x:number,y:number,z:number,sx=1,sy=1,sz=1) => { const o=new THREE.Mesh(new THREE.SphereGeometry(r,12,10),m); o.position.set(x,y,z); o.scale.set(sx,sy,sz); o.castShadow=true; scene.add(o); return o; };
  const cone = (r:number,h:number,m:THREE.Material,x:number,y:number,z:number) => { const o=new THREE.Mesh(new THREE.ConeGeometry(r,h,8),m); o.position.set(x,y,z); o.castShadow=true; scene.add(o); return o; };
  // Detailed indoor barn scenes. The outdoor farm remains untouched when no barn is selected.
  if (interiorBarn) {
    scene.background = new THREE.Color(0xe8d8b8);
    scene.fog = new THREE.Fog(0xe8d8b8, 22, 42);
    renderer.setClearColor(0xe8d8b8, 1);
    camera.position.set(8.5, 7.5, 11.5);
    camera.lookAt(0, 1.0, 0);
    const floor = mat(0xb78a58), wall = mat(0xe8d7b6), darkWood = mat(0x754326), straw = mat(0xd9b45e);
    box(13,0.35,11,floor,0,-0.2,0);
    box(13,4.2,0.28,wall,0,1.9,-5.35); box(0.28,4.2,11,wall,-6.35,1.9,0); box(0.28,4.2,11,wall,6.35,1.9,0);
    // Exposed timber beams and roof rafters
    for(let i=0;i<7;i++){ box(0.18,4.0,0.2,darkWood,-5.3+i*1.77,1.9,-5.12); box(0.18,0.18,10.2,darkWood,-5.3+i*1.77,3.8,0); }
    for(let i=0;i<5;i++) box(12.5,0.16,0.16,darkWood,0,3.55,-4.2+i*2.0);
    // Stall partitions, feed troughs and bedding
    for(let i=0;i<3;i++){
      const x=-4.2+i*4.2;
      box(3.55,0.12,3.2,straw,x,0.02,1.2);
      box(3.5,1.0,0.14,darkWood,x,0.55,-0.45);
      for(let j=0;j<4;j++) box(0.12,0.85,0.12,darkWood,x-1.65+j*1.1,0.5,-0.45);
      box(2.6,0.42,0.55,wood,x,0.35,3.15);
    }
    const kind = interiorBarn;
    const coat = kind==='pig'?mat(0xe9a3a5):kind==='chicken'?white:kind==='cow'?white:kind==='goat'?mat(0xd4b68a):white;
    const head = kind==='cow'?black:coat;
    if(kind==='bee'){
      for(let i=0;i<8;i++){ const x=-4.5+(i%4)*3,z=-2.7+Math.floor(i/4)*3.2; box(0.85,1.15,0.85,yellow,x,0.62,z); box(0.9,0.16,0.9,darkWood,x,1.28,z); box(0.25,0.18,0.08,black,x,0.45,z+0.44); }
      for(let i=0;i<10;i++){ const bee=sphere(0.12,yellow,-4.8+(i%5)*2.3,1.9+Math.floor(i/5)*0.45,-1.8+(i%3)*1.5,1,1,1); animated.push({object:bee,baseY:bee.position.y}); const wing=sphere(0.07,white,bee.position.x,bee.position.y+0.08,bee.position.z+0.08,0.7,0.25,1.5); animatePart(wing,0.8,0.025,i); }
    } else if(kind==='chicken'){
      for(let i=0;i<10;i++){ const x=-4.8+(i%5)*2.3,z=-2.7+Math.floor(i/5)*4.0; const c=sphere(0.27,white,x,0.48,z,1.2,0.9,0.9); animated.push({object:c,baseY:c.position.y}); const headMesh=sphere(0.14,white,x+0.2,0.6,z); animatePart(headMesh,0.10,0.003,i*0.8); cone(0.07,0.14,red,x+0.31,0.61,z); const wing=sphere(0.13,mat(0xe4dfd1),x-0.03,0.51,z+0.19,0.55,0.9,0.45); animatePart(wing,0.32,0.012,i*1.7); for(const dx of [-0.12,0.1]){ const leg=box(0.045,0.22,0.045,yellow,x+dx,0.23,z); animatePart(leg,0.24,0.009,i*1.1+dx); } }
      for(let i=0;i<6;i++) sphere(0.12,white,-4.3+(i%3)*0.55,0.25,-3.6+Math.floor(i/3)*0.5);
    } else {
      for(let i=0;i<6;i++){ const x=-4.5+(i%3)*4.2,z=-2.7+Math.floor(i/3)*4.0; const body=sphere(0.58,coat,x,0.88,z,1.25,0.9,0.85); animated.push({object:body,baseY:body.position.y}); const headMesh=sphere(0.34,head,x+0.55,1.15,z-0.05); animatePart(headMesh,0.08,0.0025,i*0.7); for(const dx of [-0.3,0.35]) for(const dz of [-0.28,0.28]) { const leg=box(0.13,0.48,0.13,black,x+dx,0.28,z+dz); animatePart(leg,0.22,0.004,i*0.8+dx+dz); } if(kind==='pig') sphere(0.16,mat(0xc8757c),x+0.83,0.95,z-0.08); if(kind==='cow'){ cone(0.09,0.28,cream,x+0.45,1.45,z-0.2); cone(0.09,0.28,cream,x+0.7,1.45,z-0.2); } if(kind==='goat'||kind==='sheep'){ const ear=sphere(0.09,coat,x+0.78,1.2,z-0.05,1.7,0.45,0.6); animatePart(ear,0.12,0.003,i); } }
    }
    // Soft floating dust motes make the barn feel active and sunlit.
    for(let i=0;i<12;i++){ const mote=sphere(0.035,cream,-4.8+(i%4)*2.8,1.1+(Math.floor(i/4))*0.65,-2.8+(i%3)*2.4); drift(mote,0.22,0.0007,i*0.8); }
    // Lanterns and a wide entrance opening
    for(const x of [-4.5,0,4.5]){ box(0.12,0.12,0.12,yellow,x,3.05,-4.7); sphere(0.22,yellow,x,2.78,-4.7,0.8,1.1,0.8); }
    const hitTest = (_x:number,_y:number,_w:number,_h:number) => undefined;
    const orbit = (dx:number,dy:number) => { orbitTheta -= dx*0.008; orbitPhi += dy*0.006; updateCamera(); };
    const zoom = (factor:number) => { orbitRadius *= factor; updateCamera(); };
    const animate=(t:number)=>{ animated.forEach(({object,baseY},i)=>{ object.position.y = baseY + Math.sin(t*0.002+i)*0.035; }); drifting.forEach(({object,x,y,z,radius,speed,phase})=>{ object.position.set(x+Math.sin(t*speed+phase)*radius,y+Math.sin(t*speed*1.7+phase)*radius*0.45,z+Math.cos(t*speed+phase)*radius); }); animatedParts.forEach(({object,baseX,baseZ,amount,speed,phase})=>{ const swing=Math.sin(t*speed+phase)*amount; object.rotation.x=baseX+swing; object.rotation.z=baseZ+swing*0.45; }); renderer.render(scene,camera); if (!isBrowserCanvas) gl.endFrameEXP?.(); };
    let frame=0; const loop=(t:number)=>{ frame=requestAnimationFrame(loop); animate(t); }; frame=requestAnimationFrame(loop);
    return { hitTest, orbit, zoom, dispose:()=>{ cancelAnimationFrame(frame); renderer.dispose(); scene.traverse(o=>{ if(o instanceof THREE.Mesh){o.geometry.dispose(); const m=o.material; if(Array.isArray(m))m.forEach(v=>v.dispose()); else m.dispose();}}); } };
  }
  // Floating farm base and green terrain
  const base = new THREE.Mesh(new THREE.BoxGeometry(20,0.65,16),soil); base.position.y=-0.42; base.receiveShadow=true; scene.add(base);
  const land = new THREE.Mesh(new THREE.BoxGeometry(19.8,0.22,15.8),grass); land.position.y=0.02; land.receiveShadow=true; scene.add(land);
  // Winding golden path
  box(2.2,0.06,13,mat(0xd8b875),-1.6,0.16,0,0.12); box(9,0.06,1.8,mat(0xd8b875),1.2,0.16,2.1,-0.18);
  // Pond
  const pond=new THREE.Mesh(new THREE.CylinderGeometry(2.25,2.25,0.13,32),water); pond.position.set(7.4,0.2,4.9); pond.scale.z=0.78; scene.add(pond);
  // Main farmhouse
  box(3.2,2.0,2.6,cream,-5.7,1.15,-4.7); box(3.45,0.24,2.85,wood,-5.7,0.25,-4.7);
  const houseRoof=new THREE.Mesh(new THREE.ConeGeometry(2.45,1.65,4),roof); houseRoof.position.set(-5.7,3.0,-4.7); houseRoof.rotation.y=Math.PI/4; houseRoof.scale.set(1,1,0.8); scene.add(houseRoof);
  box(0.7,1.2,0.12,wood,-5.7,0.85,-3.36); box(0.55,0.55,0.12,mat(0x6ab8dc),-6.75,1.55,-3.36); box(0.55,0.55,0.12,mat(0x6ab8dc),-4.65,1.55,-3.36);
  // Red barn with roof
  box(3.6,2.5,3.1,red,4.9,1.42,-4.7); box(3.85,0.2,3.35,wood,4.9,0.25,-4.7);
  const barnRoof=new THREE.Mesh(new THREE.ConeGeometry(2.8,1.8,4),roof); barnRoof.position.set(4.9,3.35,-4.7); barnRoof.rotation.y=Math.PI/4; barnRoof.scale.set(1,1,0.82); scene.add(barnRoof);
  box(1.35,1.85,0.14,wood,4.9,1.15,-3.1); box(0.12,1.85,0.15,cream,4.9,1.15,-3.0);
  // Chicken coop
  box(2.7,1.45,2.1,mat(0xd89a55),-6.4,0.9,2.2); box(3.0,0.16,2.4,wood,-6.4,0.18,2.2);
  const coopRoof=new THREE.Mesh(new THREE.ConeGeometry(2.0,1.1,4),mat(0xd5a64d)); coopRoof.position.set(-6.4,2.15,2.2); coopRoof.rotation.y=Math.PI/4; coopRoof.scale.set(1,1,0.72); scene.add(coopRoof);
  // Crop plots with neat rows
  box(4.7,0.12,3.2,soil,-0.4,0.18,-5.4); for(let row=0;row<5;row++) for(let col=0;col<7;col++){ const x=-2.35+col*0.64,z=-6.55+row*0.55; const stem=box(0.11,0.55,0.11,mat(0x4f9c38),x,0.48,z); stem.rotation.z=0.1; sphere(0.16,yellow,x,0.78,z,0.7,1.1,0.7); }
  // Bee garden
  for(let i=0;i<5;i++){ const x=5.9+(i%3)*0.7,z=0.1+Math.floor(i/3)*0.7; box(0.48,0.58,0.48,yellow,x,0.47,z); box(0.5,0.12,0.5,wood,x,0.79,z); }
  // Trees around edges
  for(const [x,z] of [[-8,-7],[-8,6],[-3,6],[1,6],[8,-7]] as number[][]){ box(0.28,1.1,0.28,wood,x,0.65,z); sphere(0.95,grass2,x,1.75,z,1,1.05,1); sphere(0.58,grass,x+0.45,2.05,z+0.12); }
  // Animal low-poly figures
  const animal=(x:number,z:number,body:THREE.Material,head:THREE.Material,scale=1)=>{ const bodyMesh=sphere(0.55,body,x,0.78*scale,z,1.2,0.85,0.78); animated.push({ object: bodyMesh, baseY: bodyMesh.position.y }); const headMesh=sphere(0.34,head,x+0.48*scale,1.1*scale,z-0.05); animatePart(headMesh,0.07,0.0025,x+z); for(const dx of [-0.28,0.32]) for(const dz of [-0.25,0.25]) { const leg=box(0.13,0.48,0.13,black,x+dx*scale,0.28*scale,z+dz*scale); animatePart(leg,0.2,0.004,x+z+dx+dz); } sphere(0.07,black,x+0.69*scale,1.14*scale,z-0.2); };
  // fenced pasture
  for(let i=0;i<5;i++){ box(0.12,0.55,0.12,white,-1.7+i*1.25,0.45,1.2); box(0.12,0.55,0.12,white,-1.7+i*1.25,0.45,5.1); }
  box(5.1,0.12,0.12,white,0.8,0.62,1.2); box(5.1,0.12,0.12,white,0.8,0.62,5.1);
  animal(-0.4,2.4,white,white,1.0); animal(1.9,3.8,white,black,0.85); animal(3.0,2.2,mat(0xd4b68a),mat(0xd4b68a),0.72);
  // Chickens near coop
  for(let i=0;i<4;i++){ const chick=sphere(0.24,white,-5.2+(i%2)*0.65,0.43,1.35+Math.floor(i/2)*0.65,1.2,0.9,0.9); animated.push({ object: chick, baseY: chick.position.y }); sphere(0.14,yellow,-5.02+(i%2)*0.65,0.58,1.3+Math.floor(i/2)*0.65); cone(0.09,0.18,red,-4.9+(i%2)*0.65,0.54,1.3+Math.floor(i/2)*0.65); }
  // Pig pen and pigs
  box(3.2,0.1,2.7,soil,5.8,0.2,2.7); for(let i=0;i<4;i++){ const x=4.8+(i%2)*1.25,z=2.0+Math.floor(i/2)*1.15; const pig=sphere(0.48,mat(0xe9a3a5),x,0.62,z,1.25,0.8,0.85); animated.push({ object: pig, baseY: pig.position.y }); sphere(0.28,mat(0xe9a3a5),x+0.42,0.82,z); sphere(0.13,mat(0xc8757c),x+0.66,0.75,z); }
  // Small butterflies drift between the flower beds.
  for(let i=0;i<6;i++){ const butterfly=sphere(0.075,mat(i%2?0xf5c84b:0xf2a4c7),-3.8+(i%3)*2.5,1.05+(i%2)*0.45,4.8+(i%2)*0.7,1.4,0.45,1); drift(butterfly,0.65,0.0012,i*1.3); const wing=sphere(0.055,white,butterfly.position.x,butterfly.position.y+0.035,butterfly.position.z+0.06,0.65,0.3,1.5); animatePart(wing,0.8,0.025,i); }
  // Windmill
  box(0.7,2.7,0.7,wood,7.8,1.45,-1.9); sphere(0.22,cream,7.8,2.9,-1.9); for(let i=0;i<4;i++){ const blade=box(0.16,2.4,0.12,cream,7.8,2.9,-1.9,i*Math.PI/2); blade.position.y=2.9; blade.rotation.z=i*Math.PI/2; }
  // fence details, stones, flowers
  for(let i=0;i<24;i++){ const x=-9+Math.random()*18,z=-7+Math.random()*14; if(Math.abs(x)<2&&Math.abs(z)<2) continue; sphere(0.09,i%2?yellow:mat(0xf4a7b3),x,0.2,z,0.8,0.65,0.8); }
  // Invisible hit volumes let taps select real locations in the 3D world.
  const hitTargets: { key: string; mesh: THREE.Mesh }[] = [];
  const addHitTarget = (key: string, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), new THREE.MeshBasicMaterial({ transparent:true, opacity:0.001, depthWrite:false }));
    mesh.position.set(x,y,z); mesh.userData.barnKey=key; scene.add(mesh); hitTargets.push({key,mesh});
  };
  addHitTarget('chicken',-6.4,1.0,2.2,3.4,3.0,3.0);
  addHitTarget('sheep',-0.8,1.0,2.8,1.8,2.5,2.2);
  addHitTarget('goat',1.5,1.0,3.7,1.8,2.5,2.2);
  addHitTarget('cow',1.0,1.0,1.8,2.0,2.6,2.0);
  addHitTarget('bee',6.3,1.0,0.5,2.8,2.5,2.4);
  addHitTarget('pig',5.8,1.0,2.7,3.8,2.4,3.2);
  const raycaster = new THREE.Raycaster();
  const hitTest = (x:number,y:number,width:number,height:number) => {
    const pointer = new THREE.Vector2((x/width)*2-1, -(y/height)*2+1);
    raycaster.setFromCamera(pointer,camera);
    const hit = raycaster.intersectObjects(hitTargets.map(v=>v.mesh),false)[0];
    return hit?.object?.userData?.barnKey as string | undefined;
  };
  const orbit = (dx:number,dy:number) => { orbitTheta -= dx*0.008; orbitPhi += dy*0.006; updateCamera(); };
  const zoom = (factor:number) => { orbitRadius *= factor; updateCamera(); };
  const animate=(t:number)=>{ scene.rotation.y=Math.sin(t*0.00012)*0.025; animated.forEach(({object,baseY},i)=>{ object.position.y = baseY + Math.sin(t*0.002+i)*0.035; }); drifting.forEach(({object,x,y,z,radius,speed,phase})=>{ object.position.set(x+Math.sin(t*speed+phase)*radius,y+Math.sin(t*speed*1.7+phase)*radius*0.45,z+Math.cos(t*speed+phase)*radius); }); animatedParts.forEach(({object,baseX,baseZ,amount,speed,phase})=>{ const swing=Math.sin(t*speed+phase)*amount; object.rotation.x=baseX+swing; object.rotation.z=baseZ+swing*0.45; }); renderer.render(scene,camera); if (!isBrowserCanvas) gl.endFrameEXP?.(); };
  let frame=0; const loop=(t:number)=>{ frame=requestAnimationFrame(loop); animate(t); }; frame=requestAnimationFrame(loop);
  const resize = () => { if (!isBrowserCanvas) return; const w=Math.max(1,gl.clientWidth||width), h=Math.max(1,gl.clientHeight||height); renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix(); };
  if (isBrowserCanvas) window.addEventListener('resize', resize);
  return { hitTest, orbit, zoom, dispose:()=>{ if (isBrowserCanvas) window.removeEventListener('resize', resize); cancelAnimationFrame(frame); renderer.dispose(); scene.traverse(o=>{ if(o instanceof THREE.Mesh){o.geometry.dispose(); const m=o.material; if(Array.isArray(m))m.forEach(v=>v.dispose()); else m.dispose();}}); } };
}



export function Farm3DScene({ onSelectBarn }: { onSelectBarn?: (key: string) => void }) {
  const [interiorBarn, setInteriorBarn] = React.useState<string | null>(null);
  const barnLabels: Record<string,string> = { chicken:'حظيرة الدجاج', sheep:'حظيرة الأغنام', goat:'حظيرة الماعز', bee:'منطقة النحل', cow:'حظيرة الأبقار', pig:'حظيرة الخنازير' };
  const cleanup = useRef<null | { hitTest:(x:number,y:number,w:number,h:number)=>string|undefined; orbit:(dx:number,dy:number)=>void; zoom:(factor:number)=>void; dispose:()=>void }>(null);
  const webHost = useRef<any>(null);
  const size = useRef({width:1,height:280});
  const touch = useRef({x:0,y:0,lastX:0,lastY:0,moved:false});
  useEffect(()=>()=>cleanup.current?.dispose(),[]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !webHost.current) return;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', 'مزرعة ثلاثية الأبعاد تفاعلية');
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', touchAction: 'none', pointerEvents: 'none', zIndex: '0' });
    webHost.current.appendChild(canvas);
    cleanup.current?.dispose();
    cleanup.current = makeScene(canvas, interiorBarn);
    return () => { cleanup.current?.dispose(); cleanup.current = null; canvas.remove(); };
  }, [interiorBarn]);
  const responder = useMemo(()=>PanResponder.create({
    onStartShouldSetPanResponder:()=>true,
    onMoveShouldSetPanResponder:()=>true,
    onPanResponderGrant:(evt)=>{ const {locationX,locationY}=evt.nativeEvent; touch.current={x:locationX,y:locationY,lastX:locationX,lastY:locationY,moved:false}; },
    onPanResponderMove:(evt)=>{ const {locationX,locationY}=evt.nativeEvent; const dx=locationX-touch.current.lastX,dy=locationY-touch.current.lastY; if(Math.abs(locationX-touch.current.x)+Math.abs(locationY-touch.current.y)>7) touch.current.moved=true; if(touch.current.moved) cleanup.current?.orbit(dx,dy); touch.current.lastX=locationX; touch.current.lastY=locationY; },
    onPanResponderRelease:(evt)=>{ if(!touch.current.moved){ const {width,height}=size.current; const key=cleanup.current?.hitTest(touch.current.x,touch.current.y,width,height); if(key) { onSelectBarn?.(key); setInteriorBarn(key); } } },
    onPanResponderTerminate:()=>{},
  }),[onSelectBarn]);
  return <View ref={Platform.OS === 'web' ? webHost : undefined} style={styles.scene} onLayout={(e)=>{size.current={width:e.nativeEvent.layout.width,height:e.nativeEvent.layout.height};}} {...responder.panHandlers}>
    {Platform.OS !== 'web' ? <GLView key={interiorBarn || 'outdoor-farm'} pointerEvents="none" style={StyleSheet.absoluteFill} onContextCreate={(gl:any)=>{cleanup.current?.dispose(); cleanup.current=makeScene(gl,interiorBarn);}}/> : null}
    <View pointerEvents="none" style={styles.overlay}><Text style={styles.overlayText}>{interiorBarn ? `المشهد الداخلي: ${barnLabels[interiorBarn] || 'الحظيرة'} · اسحب لتدوير المشهد` : 'اسحب لتدوير المزرعة · اضغط على الحظيرة لفتحها'}</Text></View>
    {interiorBarn ? <Pressable onPress={()=>setInteriorBarn(null)} style={styles.backButton}><Text style={styles.backButtonText}>↩ العودة إلى المزرعة</Text></Pressable> : null}
    <View style={styles.zoomControls}><Text onPress={()=>{cleanup.current?.zoom(0.86);}} style={styles.zoomButton}>＋</Text><Text onPress={()=>{cleanup.current?.zoom(1.16);}} style={styles.zoomButton}>－</Text></View>
  </View>;
}
const styles=StyleSheet.create({scene:{height:300,borderRadius:22,overflow:'hidden',backgroundColor:'#9bd66b',position:'relative'},zoomControls:{position:'absolute',zIndex:3,right:9,top:9,gap:7},backButton:{position:'absolute',zIndex:3,left:9,top:9,backgroundColor:'rgba(255,250,225,.95)',paddingHorizontal:12,paddingVertical:10,borderRadius:12},backButtonText:{color:'#31572d',fontWeight:'900',fontSize:12},zoomButton:{overflow:'hidden',textAlign:'center',textAlignVertical:'center',width:36,height:36,borderRadius:12,backgroundColor:'rgba(255,250,225,.92)',color:'#31572d',fontSize:24,fontWeight:'900'},overlay:{position:'absolute',zIndex:2,bottom:7,left:0,right:0,alignItems:'center',gap:5},overlayText:{backgroundColor:'rgba(255,250,225,.86)',color:'#31572d',fontWeight:'900',fontSize:12,paddingHorizontal:12,paddingVertical:5,borderRadius:12},});
