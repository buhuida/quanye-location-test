import * as THREE from './vendor/three/three.module.min.js';
import { YONGJIA_BLOCKS, YONGJIA_NAME, YONGJIA_ORIGIN } from './yongjia-site.js';

export function createYongjiaLayer(canRender) {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const finish = color => new THREE.MeshStandardMaterial({color,roughness:.87});
  const stone=finish('#c8b69f'), trim=finish('#e3cfb5'), roof=finish('#b7a695'), base=finish('#898382');
  const glass=finish('#466374'), skyGlass=finish('#6992a4'), dark=finish('#262e3a'), frame=finish('#718996');
  const copper=finish('#ad6856'), red=finish('#b93932');
  const batches=new Map(), geometry=new THREE.BoxGeometry();
  function box(material,x,y,z,w,h,d) {
    if (!batches.has(material)) batches.set(material,[]);
    batches.get(material).push([x,y,z,w,h,d]);
  }
  function label() {
    const canvas=document.createElement('canvas');
    canvas.width=512; canvas.height=96;
    const ctx=canvas.getContext('2d');
    ctx.font='bold 72px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.lineWidth=5; ctx.strokeStyle='#79383a'; ctx.fillStyle='#f14e43';
    [...YONGJIA_NAME].forEach((text,i)=>{
      ctx.strokeText(text,70+i*124,51);
      ctx.fillText(text,70+i*124,51);
    });
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({map,transparent:true,alphaTest:.3});
  }
  const title=label();
  function sign(x,y,z,w,angle) {
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,4.9),title);
    mesh.position.set(x,y,z); mesh.rotation.y=angle;
    scene.add(mesh);
  }

  const [podium,screen,...towers]=YONGJIA_BLOCKS;
  const podiumSouth=podium.d/2;
  box(stone,podium.x,podium.h/2,0,podium.w,podium.h,podium.d);
  box(roof,podium.x,podium.h+.2,0,podium.w-.7,.4,podium.d-.7);
  box(base,podium.x,.65,0,podium.w+.4,1.3,podium.d+.4);
  for (const side of [-1,1]) {
    box(trim,podium.x,18.6,side*podiumSouth,podium.w+.3,1.5,.8);
    box(trim,podium.x,5.25,side*podiumSouth,podium.w+.3,1.05,.9);
    for(let x=-81;x<43;x+=7) {
      box(trim,x,9.3,side*(podiumSouth+.2),.72,17.6,.72);
      box(glass,x+3.2,3.1,side*(podiumSouth+.11),5.7,3.8,.28);
      box(x%3===0?copper:dark,x+3.2,5.8,side*(podiumSouth+.35),5.5,.78,.45);
      box(x>-24 ? skyGlass : glass,x+3.2,12.5,side*(podiumSouth+.1),5.6,8.1,.25);
      box(frame,x+3.2,12.3,side*(podiumSouth+.25),5.6,.18,.3);
    }
  }
  for(const z of [-21,-13,-5,3,11,19]) {
    box(glass,-87.1,10,z,.34,12,5.7);
    box(trim,-87.3,9.6,z+3.3,.68,16.2,.7);
  }
  box(trim,-16,4.55,27.55,20,.65,2.15);
  box(dark,-16,2.8,27.18,15,4.4,.32);

  box(glass,screen.x,screen.h/2,screen.z,screen.w,screen.h,screen.d);
  box(roof,screen.x,screen.h+.16,screen.z,screen.w-.7,.32,screen.d-.7);
  const east=screen.x+screen.w/2, south=screen.z+screen.d/2;
  for(let i=1;i<8;i++) {
    box(frame,east+.12,12,screen.z-screen.d/2+i*screen.d/8,.22,24,.23);
    box(frame,screen.x-screen.w/2+i*screen.w/8,12,south+.14,.23,24,.22);
  }
  for(const y of [2,6.5,10.5,14.5,18.5,22.5]) {
    box(frame,east+.14,y,screen.z,.27,.19,screen.d);
    box(frame,screen.x,y,south+.13,screen.w,.19,.27);
  }
  box(frame,screen.x,14.2,south+.39,26.8,14.6,.63);
  box(dark,screen.x,14.2,south+.75,24.7,12.9,.31);
  for(const z of [-3,5,13,21]) box(skyGlass,east+.34,2.45,z,.42,3.6,5.8);

  for(const [index,{x,z,w,d,h}] of towers.entries()) {
    const bottom=podium.h, shoulder=h-12;
    const bodyHeight=shoulder-bottom, crownW=w-3, crownD=d-2;
    box(stone,x,bottom+bodyHeight/2,z,w,bodyHeight,d);
    box(trim,x,shoulder-.25,z,w+.65,1.7,d+.55);
    box(glass,x,(shoulder+h)/2,z,crownW,12,crownD);
    box(roof,x,h+.1,z,crownW,.5,crownD);
    const countX=index===0?10:8, countZ=index===0?7:5;
    for(const s of [-1,1]) {
      for(let i=0;i<countX;i++) {
        const xc=x+(i+.5-countX/2)*(w-2)/countX;
        box(i%3===0?skyGlass:glass,xc,bottom+bodyHeight/2,z+s*(d/2+.05),1.98,bodyHeight-1,.27);
        for(let y=bottom+3.7;y<shoulder-1;y+=3.7) box(frame,xc,y,z+s*(d/2+.2),1.98,.14,.2);
      }
      for(let i=0;i<=countX;i++) {
        const xc=x+(i-countX/2)*(w-2)/countX;
        box(trim,xc,bottom+bodyHeight/2,z+s*(d/2+.19),.5,bodyHeight,.48);
        box(stone,x+(xc-x)*.91,h-5.25,z+s*(crownD/2+.07),.52,13.5,.62);
      }
      for(let i=0;i<countZ;i++) {
        const zc=z+(i+.5-countZ/2)*(d-1.6)/countZ;
        box(i%3===0?skyGlass:glass,x+s*(w/2+.05),bottom+bodyHeight/2,zc,.26,bodyHeight-1,1.82);
        for(let y=bottom+3.7;y<shoulder-1;y+=3.7) box(frame,x+s*(w/2+.2),y,zc,.2,.14,1.82);
      }
      for(let i=0;i<=countZ;i++) {
        const zc=z+(i-countZ/2)*(d-1.6)/countZ;
        box(trim,x+s*(w/2+.19),bottom+bodyHeight/2,zc,.5,bodyHeight,.5);
        box(stone,x+s*(crownW/2+.07),h-5.25,z+(zc-z)*.9,.6,13.5,.46);
      }
    }
    box(red,x,shoulder+.85,z,w*.67,.23,d*.79);
    const signWidth=index===0?27:23;
    sign(x,h-2.4,z+crownD/2+.49,signWidth,0);
    sign(x-crownW/2-.49,h-2.45,z,crownD-1,-Math.PI/2);
    sign(x+crownW/2+.49,h-2.45,z,crownD-1,Math.PI/2);
  }

  const transform=new THREE.Matrix4();
  for (const [material,items] of batches) {
    const mesh=new THREE.InstancedMesh(geometry,material,items.length);
    items.forEach(([x,y,z,w,h,d],i)=>mesh.setMatrixAt(i,transform.makeScale(w,h,d).setPosition(x,y,z)));
    scene.add(mesh);
  }
  scene.add(new THREE.HemisphereLight('#fff6e7','#aaafbd',1.85));
  const sun=new THREE.DirectionalLight('#fff3df',2.05);
  sun.position.set(105,165,135);
  scene.add(sun);
  let renderer, model;
  return {
    id:'yongjia-model', type:'custom', renderingMode:'3d',
    onAdd(map,gl) {
      renderer=new THREE.WebGLRenderer({canvas:map.getCanvas(),context:gl});
      renderer.autoClear=false;
      const anchor=window.maplibregl.MercatorCoordinate.fromLngLat(YONGJIA_ORIGIN);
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
      scene.traverse(object=>{
        if (object.isInstancedMesh) object.dispose();
        else object.geometry?.dispose();
      });
      geometry.dispose();
      for (const material of batches.keys()) material.dispose();
      title.map.dispose();
      title.dispose();
      renderer?.dispose();
    },
  };
}
