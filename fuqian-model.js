import * as THREE from './vendor/three/three.module.min.js';
import { FUQIAN_ORIGIN, FUQIAN_BRIDGE, FUQIAN_STREET, FUQIAN_KIOSKS } from './fuqian-site.js';

export function createFuqianLayer(canRender) {
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const boxGeo = new THREE.BoxGeometry();
  const globeGeo = new THREE.SphereGeometry(1,10,6);
  const treeGeo = new THREE.IcosahedronGeometry(1,1);
  const cylinderGeo = new THREE.CylinderGeometry(1,1,1,10);
  const shadeGeo = new THREE.ConeGeometry(1,1,12,1,true);
  const batches = new Map();
  const finish = (color, options={}) => new THREE.MeshStandardMaterial({color,roughness:.93,...options});
  const stone = finish('#888487'), wood = finish('#774a36'), darkWood = finish('#53342e'), honey = finish('#b07349');
  const red = finish('#ca4037',{emissive:'#cf2614',emissiveIntensity:.32});
  const light = new THREE.MeshBasicMaterial({color:'#ffd280'});
  const roof = finish('#70483c',{side:THREE.DoubleSide}), eaves = finish('#583b36');
  const kioskRoofs = ['#434953','#555661','#41444f'].map(color=>finish(color,{side:THREE.DoubleSide}));
  const kioskWalls = ['#983f38','#854842','#98534a','#754045'].map(color=>finish(color));
  const shades = ['#ef9ba8','#bf5978','#f4c5a6','#c9adc3','#e68192'].map(color=>finish(color,{side:THREE.DoubleSide}));
  const ribs = finish('#c9a184'), glass = finish('#3f4849'), trim = finish('#d6aa73'), paving = finish('#c6bbae');
  const planting = ['#659264','#7a9e6f','#91aa73'].map(color=>finish(color));
  const axis = new THREE.Vector3(0,1,0), delta = new THREE.Vector3();
  function add(geo, material, x,y,z,w,h,d,rotation) {
    if (!batches.has(geo)) batches.set(geo,new Map());
    const surfaces = batches.get(geo);
    if (!surfaces.has(material)) surfaces.set(material,[]);
    surfaces.get(material).push([x,y,z,w,h,d,rotation]);
  }
  const box = (mat,...xyz) => add(boxGeo,mat,...xyz);
  function rod(mat,a,b,thickness) {
    delta.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const length = delta.length();
    add(cylinderGeo,mat,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,thickness,length,thickness,
      new THREE.Quaternion().setFromUnitVectors(axis,delta.normalize()));
  }
  function hippedRoof(x,z,w,d,bottom,rise,material,edge,ridgeRatio) {
    const rx=w*ridgeRatio/2;
    const sw=[x-w/2,bottom,z+d/2], se=[x+w/2,bottom,z+d/2];
    const nw=[x-w/2,bottom,z-d/2], ne=[x+w/2,bottom,z-d/2];
    const west=[x-rx,bottom+rise,z], east=[x+rx,bottom+rise,z];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute([sw,se,east,sw,east,west,ne,nw,west,ne,west,east,nw,sw,west,se,ne,east].flat(),3));
    g.computeVertexNormals();
    scene.add(new THREE.Mesh(g,material));
    rod(edge,west,east,.13);
    for (const [a,b] of [[sw,se],[nw,ne],[sw,nw],[se,ne]]) rod(edge,a,b,.11);
    return {sw,se,nw,ne};
  }

  const {x:bx,z:bz,span,width,steps,deck,height} = FUQIAN_BRIDGE;
  box(darkWood,bx,deck-.36,bz,span,.72,width);
  box(honey,bx,deck+.03,bz,span,.13,width-.25);
  for (const end of [-1,1]) {
    const x = bx+end*(span/2-1.9);
    box(stone,x,.28,bz,3.4,.56,width+.25);
    for (const side of [-1,1]) {
      const z = bz+side*width*.26;
      add(cylinderGeo,darkWood,x,deck/2,z,.46,deck,.46);
      box(honey,x,deck-1.1,z,1.17,.46,1.15);
    }
    const count = 29, run = steps/count, rise = deck/count;
    for (let i=0;i<count;i++) {
      const sx = bx+end*(span/2+(i+.5)*run), y = deck-(i+.5)*rise;
      box(i%2===0?wood:darkWood,sx,y-.19,bz,run+.03,.42,width-.15);
      if (i%3===1) for (const side of [-1,1]) box(honey,sx,y+.48,bz+side*width*.46,.13,1.08,.15);
    }
    for (const side of [-1,1]) {
      const z = bz+side*width*.46;
      for (const [y,mat,size] of [[1,honey,.085],[-.24,light,.092]]) rod(mat,[bx+end*span/2,deck+y,z],[bx+end*(span/2+steps),Math.max(.05,y),z],size);
    }
  }
  for (const side of [-1,1]) {
    const z=bz+side*(width/2-.16);
    box(light,bx,deck-.07,bz+side*width/2,span,.16,.13);
    box(honey,bx,deck+1.06,z,span,.14,.18);
    box(wood,bx,deck+.23,z,span,.13,.14);
    for (let i=0;i<=77;i++) box(darkWood,bx+(i/77-.5)*(span-.28),deck+.61,z,.10,.85,.12);
    for (let i=0;i<=8;i++) {
      const x=bx+(i/8-.5)*(span-1);
      box(wood,x,deck+1.95,z,.34,3.8,.38);
      box(honey,x,deck+3.55,z,.53,.31,.53);
      if (i<8) for (const shift of [1.55,3.8]) {
        add(globeGeo,red,x+shift,deck+2.52,z-side*.12,.40,.56,.40);
        box(light,x+shift,deck+1.99,z-side*.12,.21,.14,.21);
        rod(honey,[x+shift,deck+3.03,z-side*.12],[x+shift,deck+3.61,z-side*.12],.035);
      }
    }
  }
  for (let i=0;i<=8;i++) box(honey,bx+(i/8-.5)*(span-1),deck+3.6,bz,.35,.31,width+.15);
  const bridgeEave=deck+4.12;
  const bridgeEdges=hippedRoof(bx,bz,span+2.1,width+2.1,bridgeEave,height-bridgeEave,roof,eaves,.88);
  rod(light,bridgeEdges.sw,bridgeEdges.se,.073);
  rod(light,bridgeEdges.nw,bridgeEdges.ne,.073);

  const {west,east,z:streetZ} = FUQIAN_STREET;
  // Fine joints are restricted to the central pedestrian strip.
  for (const [a,b] of [[west,-11],[12,east]]) {
    for (let x=a+1;x<b;x+=2.4) box(paving,x,.029,streetZ,.039,.05,9.8);
    for (const z of [streetZ-3.25,streetZ-1.64,streetZ,streetZ+1.64,streetZ+3.25]) box(paving,(a+b)/2,.032,z,b-a,.055,.04);
  }
  for (const {x,z,w,d,h,variant,side} of FUQIAN_KIOSKS) {
    box(kioskWalls[variant],x,h/2,z,w,h,d);
    box(wood,x,.24,z,w+.15,.48,d+.15);
    hippedRoof(x,z,w+.92,d+.96,h+.03,1.25,kioskRoofs[variant%3],eaves,.40);
    const face=z-side*(d/2+.025);
    box(trim,x,1.78,face,w-1.25,1.9,.15);
    box(glass,x,1.82,face-side*.085,w-1.53,1.65,.16);
    box(wood,x,1.03,face-side*.19,w-1.28,.20,.48);
    box(variant%2===0?kioskWalls[2]:wood,x,2.7,face-side*.12,w*.48,.39,.23);
    for (const u of [-1,1]) box(wood,x+u*(w/2-.28),1.54,face-side*.14,.18,3.08,.24);
    box(wood,x+w/2+.86,.42,z-side*.9,1.62,.84,1.65);
    add(treeGeo,planting[variant%3],x+w/2+.86,.91,z-side*.9,.61,.51,.60);
  }
  // Stagger the suspended paper umbrellas in three rows; leave the cross street open.
  for (let i=0;i<29;i++) {
    const x=west+5+i*9.1;
    if (Math.abs(x-2)<12) continue;
    for (const j of [-1,0,1]) {
      if (j===0 && i%2===1) continue;
      const u=x+j*1.73, z=streetZ+j*2.47, y=4.25+((i+j+4)%3)*.35;
      const radius=1.08+((i+j+4)%4)*.19;
      add(shadeGeo,shades[(i+j+5)%shades.length],u,y,z,radius,.52,radius);
      rod(ribs,[u,y-.50,z],[u,y+.33,z],.049);
      for (let k=0;k<8;k++) {
        const t=k*Math.PI/4;
        rod(ribs,[u,y+.274,z],[u+radius*Math.cos(t)*.97,y-.238,z+radius*Math.sin(t)*.97],.022);
      }
    }
  }
  for (let i=0;i<10;i++) {
    const x=west+18+i*26;
    if (Math.abs(x-2)<9) continue;
    const side=i%2===0?-1:1;
    const z=streetZ+side*11.6;
    box(wood,x,1.6,z,.33,3.2,.33);
    add(treeGeo,planting[i%3],x,4.04,z,2,1.95,1.87);
    add(treeGeo,planting[(i+1)%3],x+.71,4.77,z+.45,1.4,1.25,1.31);
  }

  const transform=new THREE.Matrix4(), p=new THREE.Vector3(), s=new THREE.Vector3(), identity=new THREE.Quaternion();
  for (const [geometry,surfaces] of batches) for (const [material,items] of surfaces) {
    const mesh=new THREE.InstancedMesh(geometry,material,items.length);
    items.forEach(([x,y,z,w,h,d,rotation],i)=>mesh.setMatrixAt(i,transform.compose(p.set(x,y,z),rotation??identity,s.set(w,h,d))));
    scene.add(mesh);
  }
  scene.add(new THREE.HemisphereLight('#fff0e0','#a69caa',1.85));
  const sun = new THREE.DirectionalLight('#fff3df',1.85);
  sun.position.set(-85,145,82);
  scene.add(sun);
  let renderer, model;
  return {
    id:'fuqian-model',type:'custom',renderingMode:'3d',
    onAdd(map,gl) {
      renderer=new THREE.WebGLRenderer({canvas:map.getCanvas(),context:gl});
      renderer.autoClear=false;
      const anchor=window.maplibregl.MercatorCoordinate.fromLngLat(FUQIAN_ORIGIN);
      const s=anchor.meterInMercatorCoordinateUnits();
      model=new THREE.Matrix4().set(s,0,0,anchor.x,0,0,s,anchor.y,0,s,0,0,0,0,0,1);
    },
    render(_gl,{defaultProjectionData}) {
      if (!canRender()) return;
      camera.projectionMatrix.fromArray(defaultProjectionData.mainMatrix).multiply(model);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.resetState();
      renderer.render(scene,camera);
    },
    onRemove() {
      const geometry=new Set(), materials=new Set();
      scene.traverse(object=>{
        if (!object.isMesh) return;
        if (object.isInstancedMesh) object.dispose();
        geometry.add(object.geometry); materials.add(object.material);
      });
      for (const item of [...geometry,...materials]) item.dispose();
      renderer?.dispose();
    },
  };
}
