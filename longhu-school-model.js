import * as THREE from './vendor/three/three.module.min.js';
import { SCHOOL_AXIS, SCHOOL_BLOCKS, SCHOOL_ORIGIN, SCHOOL_COURTS } from './longhu-school-site.js';

export function createLonghuSchoolLayer(shouldRender) {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const surface = color => new THREE.MeshStandardMaterial({color,roughness:.95});
  const brick = surface('#a95e58');
  const cream = surface('#ddc6a5');
  const stone = surface('#c9b99d');
  const roof = surface('#bbb7b1');
  const blue = surface('#b9dce6');
  const dark = surface('#465a6d');
  const offWhite = surface('#eee3ce');
  const bark = surface('#7c6752');
  const leaves = [surface('#4e845c'),surface('#6f9c61')];
  const cube = new THREE.BoxGeometry();
  const canopy = new THREE.IcosahedronGeometry(1,1);
  const batches = new Map();

  function add(geometry, material, x,y,z, w,h,d) {
    if (!batches.has(geometry)) batches.set(geometry,new Map());
    const surfaces = batches.get(geometry);
    if (!surfaces.has(material)) surfaces.set(material,[]);
    surfaces.get(material).push([x,y,z,w,h,d]);
  }
  const box = (material,...dimensions) => add(cube,material,...dimensions);

  for (const block of SCHOOL_BLOCKS) {
    const {x,z,w,d,h} = block;
    const red = block.style === 'brick';
    box(red ? brick : cream,x,h/2,z,w,h,d);
    box(stone,x,.56,z,w+.3,1.12,d+.3);
    box(block.roof === 'blue' ? blue : roof,x,h+.24,z,w+.4,.48,d+.4);
    for (const side of [-1,1]) {
      box(offWhite,x,h+.56,z+side*d/2,w+.6,.64,.38);
      box(offWhite,x+side*w/2,h+.56,z,.38,.64,d+.15);
    }
    const levels = Math.round(h/3.65);
    const storey = (h-1.2)/levels;
    const bays = Math.max(2,Math.round((w-7)/6));
    const bay = (w-7)/bays;
    for (const side of [-1,1]) {
      const faceZ = z+side*(d/2+.07);
      for (let level=0; level<levels; level++) {
        const floor = 1.25+level*storey;
        box(red ? cream : offWhite,x,floor,faceZ,w-5,.38,.47);
        for (let index=0;index<bays;index++) {
          const windowX = x+(index-(bays-1)/2)*bay;
          box(dark,windowX,floor+storey*.48,faceZ,bay-.62,storey*.58,.19);
          box(red ? offWhite : cream,windowX,floor+storey*.23,faceZ+side*.13,bay-.62,.24,.24);
        }
      }
      if (red) for (let index=0;index<=bays;index++) {
        box(cream,x+(index-bays/2)*bay,(h+1.25)/2,faceZ,.52,h-1.25,.57);
      }
    }
    for (const side of [-1,1]) for (let level=0;level<levels;level++) {
      const y=1.25+(level+.48)*storey;
      for (const offset of [-.23,0,.23]) box(dark,x+side*(w/2+.06),y,z+d*offset,.16,storey*.42,1.2);
    }
    box(block.roof === 'blue' ? offWhite : stone,x-w*.32,h+.95,z,5,1.25,4);
  }

  for (const [x,z] of [[-1,-64],[-1,-48],[1,-33],[1,-18],[0,-2],[0,16],[0,33],[-4,52],[-16,57],[48,54]]) {
    const height = 5+(Math.abs(z)%4)*.45;
    box(bark,x,height*.37,z,.62,height*.74,.62);
    add(canopy,leaves[0],x,height*.77,z,2.75,2.5,2.75);
    add(canopy,leaves[1],x+.65,height*.92,z-.6,2.1,1.9,2.2);
  }

  for (const {x,z,length} of SCHOOL_COURTS) for (const side of [-1,1]) {
    const end = z+side*(length/2-1.5);
    box(dark,x,1.8,end,.16,3.6,.16);
    box(offWhite,x,3.45,end-side*.22,1.6,.8,.15);
  }

  const matrix=new THREE.Matrix4();
  for (const [geometry,surfaces] of batches) for (const [material,instances] of surfaces) {
    const mesh = new THREE.InstancedMesh(geometry,material,instances.length);
    instances.forEach(([x,y,z,w,h,d],index)=>mesh.setMatrixAt(index,matrix.makeScale(w,h,d).setPosition(x,y,z)));
    scene.add(mesh);
  }
  scene.add(new THREE.HemisphereLight('#fff6ed','#af9e9e',1.85));
  const sun = new THREE.DirectionalLight('#fff4e5',2.12);
  sun.position.set(-95,130,-65);
  scene.add(sun);

  let renderer, model;
  return {
    id:'longhu-school-model', type:'custom', renderingMode:'3d',
    onAdd(map,gl) {
      renderer = new THREE.WebGLRenderer({canvas:map.getCanvas(),context:gl});
      renderer.autoClear = false;
      const anchor = window.maplibregl.MercatorCoordinate.fromLngLat(SCHOOL_ORIGIN);
      const scale = anchor.meterInMercatorCoordinateUnits();
      const [sin,cos] = SCHOOL_AXIS;
      model = new THREE.Matrix4().set(cos*scale,0,sin*scale,anchor.x,sin*scale,0,-cos*scale,anchor.y,0,scale,0,0,0,0,0,1);
    },
    render(_gl,{defaultProjectionData}) {
      if (!shouldRender()) return;
      camera.projectionMatrix.fromArray(defaultProjectionData.mainMatrix).multiply(model);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.resetState();
      renderer.render(scene,camera);
    },
    onRemove() {
      for (const [geometry,surfaces] of batches) {
        geometry.dispose();
        for (const material of surfaces.keys()) material.dispose();
      }
      scene.traverse(object=>{if (object.isInstancedMesh) object.dispose();});
      renderer?.dispose();
    },
  };
}
