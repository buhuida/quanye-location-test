import * as THREE from './vendor/three/three.module.min.js';
import { NO1_ORIGIN, NO1_BLOCKS, NO1_GATE, NO1_PLAZA, NO1_TREES } from './zhangpu-no1-site.js';

export function createZhangpuNo1Layer(canRender) {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const cube = new THREE.BoxGeometry();
  const crown = new THREE.IcosahedronGeometry(1,1);
  const batches = new Map();
  const materials = new Map();
  function batch(geometry, color, x,y,z, w,h,d) {
    if (!materials.has(color)) materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.92}));
    if (!batches.has(geometry)) batches.set(geometry,new Map());
    const surfaces = batches.get(geometry);
    if (!surfaces.has(color)) surfaces.set(color,[]);
    surfaces.get(color).push([x,y,z,w,h,d]);
  }
  const box = (color,...size) => batch(cube,color,...size);
  const limestone = '#d5d1c7', cornice = '#eee4d3', warmStone = '#bcb5ac';
  const sash = '#7c8e92', glazing = '#4c6874', flag = '#d63e39';

  for (const {x,z,w,d,h,roof} of NO1_BLOCKS) {
    box('#e2ddd1',x,h/2,z,w,h,d);
    box('#c4b9a6',x,.75,z,w+.45,1.5,d+.45);
    box(roof,x,h+.45,z,w+.8,.9,d+.85);
    box('#d8cfc0',x,h+1,z,w-4,.32,d-4);
    const floors = Math.round((h-1.6)/3.45);
    const bays = Math.round((w-3)/5.3);
    const bay = (w-5)/bays;
    const floor = (h-1.4)/floors;
    for (const side of [-1,1]) {
      const face = z+side*(d/2+.09);
      for (let level=0;level<floors;level++) {
        const sill = 1.3+level*floor;
        box(cornice,x,sill+.36,face,w-.85,.33,.56);
        for (let column=0;column<bays;column++) {
          const windowX = x+(column+.5-bays/2)*bay;
          box(sash,windowX,sill+floor*.58,face,bay-.83,floor*.53,.22);
          box(glazing,windowX,sill+floor*.58,face+side*.12,bay-1.36,floor*.43,.14);
        }
        for (const offset of [-.22,.22]) box(glazing,x+side*(w/2+.12),sill+floor*.58,z+d*offset,.24,floor*.46,2.18);
      }
      for (let column=0;column<=bays;column++) box(cornice,x+(column-bays/2)*bay,h/2,face,.46,h,.54);
      const endX = x+side*(w/2-2.2);
      box('#cfbfa9',endX,h*.54,z,3.4,h*1.08,d+.65);
      box(roof,endX,h*1.08+.32,z,4.25,.9,d+1.1);
    }
  }

  // Gate coordinates: u runs along the frontage, v runs out of the east face.
  const {x:gx,z:gz,width,depth,height,angle} = NO1_GATE;
  const gate = new THREE.Group();
  gate.position.set(gx,0,gz);
  gate.rotation.y = -angle;
  scene.add(gate);
  const gateBatches = new Map();
  const gateBox = (color,u,y,v,w,h,d) => {
    if (!materials.has(color)) materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.92}));
    if (!gateBatches.has(color)) gateBatches.set(color,[]);
    gateBatches.get(color).push([v,y,-u,d,h,w]);
  };
  for (const side of [-1,1]) {
    gateBox(limestone,side*25,4.52,0,15,9.04,depth*.67);
    gateBox(cornice,side*25,9.13,0,15.3,.5,depth*.71);
    gateBox(limestone,side*17.3,height*.385,.7,5.8,height*.77,depth-.35);
    gateBox(cornice,side*17.3,height*.78,.7,6.2,.45,depth);
    gateBox(warmStone,side*10.5,3.5,1.1,3.7,7,depth-1.1);
    for (const y of [2.5,5.35]) gateBox(glazing,side*10.5,y,depth/2+.95,2.55,1.75,.23);
    for (const edge of [-1,1]) {
      gateBox(cornice,side*10.5+edge*1.87,3.65,depth/2+.65,.52,7.3,.61);
      gateBox('#6d7376',side*25.9+edge*2.8,4.3,depth*.34,.48,4.6,.25);
    }
    for (const y of [1.2,3.1,5,6.9,8.65]) gateBox(warmStone,side*25,y,depth*.34,14.6,.09,.18);
    for (const y of [1.55,3.15,4.75,6.35,7.95,9.55]) gateBox(warmStone,side*17.3,y,depth/2+.56,5.38,.14,.31);
  }
  gateBox(limestone,0,8.55,1.05,37,2.9,depth-2);
  gateBox(cornice,0,10.19,1.05,37.9,.51,depth-1.45);
  gateBox(cornice,0,7.05,1.2,34.5,.54,depth-1.05);
  // Leave the centre open beneath the lintel and show the low metal gate.
  for (let u=-8;u<=8;u+=.8) gateBox('#5f7078',u,.72,1,.10,1.28,.16);
  for (const y of [.34,1.21]) gateBox('#5f7078',0,y,1,16.4,.13,.23);
  gateBox('#ece3d5',0,.09,0,width+.7,.18,depth+.1);

  const titleCanvas = document.createElement('canvas');
  titleCanvas.width = 1024; titleCanvas.height = 128;
  const ctx = titleCanvas.getContext('2d');
  ctx.fillStyle = '#d9d0be';
  ctx.fillRect(0,0,1024,128);
  ctx.strokeStyle = '#b8a788';
  ctx.lineWidth = 4;
  ctx.strokeRect(6,6,1012,116);
  ctx.font = 'bold 93px KaiTi, STKaiti, "Microsoft YaHei", serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#827041';
  ctx.fillText('漳 浦 第 一 中 学',512,67,950);
  const title = new THREE.CanvasTexture(titleCanvas);
  title.colorSpace = THREE.SRGBColorSpace;
  const titlePlate = new THREE.Mesh(new THREE.PlaneGeometry(21,2.6),new THREE.MeshBasicMaterial({map:title}));
  titlePlate.rotation.y = Math.PI/2;
  titlePlate.position.set(depth/2+.35,8.7,0);
  gate.add(titlePlate);

  for (const u of [-15,-10,-5,0,5,10,15]) {
    const base = Math.abs(u)===15 ? 10.85 : 10.44;
    const poleHeight = u===0 ? 4.55 : 3.3;
    gateBox('#c5c5c2',u,base+poleHeight/2,2.05,.12,poleHeight,.12);
    gateBox(flag,u-.89,base+poleHeight-.75,2.11,1.76,1.12,.22);
  }

  const trees = [...NO1_TREES,[NO1_PLAZA.x-4,NO1_PLAZA.z+2],[NO1_PLAZA.x+5,NO1_PLAZA.z-3]];
  trees.forEach(([x,z],i) => {
    const scale = 1+(i%4)*.09;
    box('#8e7d68',x,1.65,z,.55,3.3,.55);
    batch(crown,['#679468','#85aa74','#709d6d'][i%3],x,4.65,z,3.3*scale,3.05*scale,3.15*scale);
  });

  const matrix = new THREE.Matrix4();
  function populate(group, geometry, surfaces) {
    for (const [color,instances] of surfaces) {
      const mesh = new THREE.InstancedMesh(geometry,materials.get(color),instances.length);
      instances.forEach(([x,y,z,w,h,d],index)=>mesh.setMatrixAt(index,matrix.makeScale(w,h,d).setPosition(x,y,z)));
      group.add(mesh);
    }
  }
  for (const [geometry,surfaces] of batches) populate(scene,geometry,surfaces);
  populate(gate,cube,gateBatches);
  scene.add(new THREE.HemisphereLight('#fff7e9','#989999',1.72));
  const sun = new THREE.DirectionalLight('#fff4e6',2.05);
  sun.position.set(100,140,82);
  scene.add(sun);

  let renderer, model;
  return {
    id:'zhangpu-no1-model',type:'custom',renderingMode:'3d',
    onAdd(map,gl) {
      renderer = new THREE.WebGLRenderer({canvas:map.getCanvas(),context:gl});
      renderer.autoClear = false;
      const anchor = window.maplibregl.MercatorCoordinate.fromLngLat(NO1_ORIGIN);
      const scale = anchor.meterInMercatorCoordinateUnits();
      model = new THREE.Matrix4().set(scale,0,0,anchor.x,0,0,scale,anchor.y,0,scale,0,0,0,0,0,1);
    },
    render(_gl,{defaultProjectionData}) {
      if (!canRender()) return;
      camera.projectionMatrix.fromArray(defaultProjectionData.mainMatrix).multiply(model);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.resetState();
      renderer.render(scene,camera);
    },
    onRemove() {
      scene.traverse(object=>{ if (object.isInstancedMesh) object.dispose(); });
      cube.dispose();
      crown.dispose();
      titlePlate.geometry.dispose();
      titlePlate.material.dispose();
      title.dispose();
      for (const material of materials.values()) material.dispose();
      renderer?.dispose();
    },
  };
}
