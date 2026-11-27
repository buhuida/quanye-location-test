import * as THREE from './vendor/three/three.module.min.js';
import { MALL_ANNEX, MALL_AXIS, MALL_ORIGIN, MALL_PODIUM, MALL_TOWERS } from './mall-site.js';

export function createMallLayer(canRender) {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const material = color => new THREE.MeshStandardMaterial({ color, roughness:.88, side:THREE.DoubleSide });
  const stone=material('#c7a78c'), cream=material('#efd0ab'), gold=material('#dfb476'), brown=material('#917770');
  const glass=material('#37566d'), blue=material('#5f8697'), teal=material('#426c75'), trim=material('#b4ccd2');
  const roof=material('#ded6c8'), equipment=material('#8c9ba0'), tile=material('#c75a42'), fascia=material('#443d51');
  const brass=material('#f5d79b'), red=material('#a84952'), paper=material('#f1ded5'), mint=material('#91b7ae');
  const batches = new Map();
  function place(geometry, surface, x=0, y=0, z=0, angle=0) {
    const mesh=new THREE.Mesh(geometry,surface);
    mesh.position.set(x,y,z); mesh.rotation.y=angle; scene.add(mesh);
    return mesh;
  }
  function block(x,y,z,w,h,d,surface) {
    if (!batches.has(surface)) batches.set(surface,[]);
    batches.get(surface).push([x,y,z,w,h,d]);
  }
  function shapeFrom(points) {
    const shape=new THREE.Shape();
    points.forEach(([x,y],i)=>i ? shape.lineTo(x,y) : shape.moveTo(x,y));
    shape.closePath(); return shape;
  }
  function slab(points,bottom,height,surface) {
    const geometry=new THREE.ExtrudeGeometry(shapeFrom(points.map(([x,z])=>[x,-z])),{depth:height,bevelEnabled:false});
    place(geometry,surface,0,bottom,0).rotation.x=-Math.PI/2;
  }
  function portal(x,z,angle,w,shoulder,rise) {
    const outer=w/2, inner=outer-1.75, y0=shoulder;
    const top=(radius,height)=>Array.from({length:17},(_,i)=>[
      radius*Math.cos(i*Math.PI/16),y0+height*Math.sin(i*Math.PI/16),
    ]);
    const pane=[[-inner,2],[inner,2],...top(inner,rise-1.5)];
    const frame=[[-outer,2],[-inner,2],...top(inner,rise-1.5).reverse(),[inner,2],[outer,2],...top(outer,rise)];
    const face=(points,depth,surface,offset=0)=>place(new THREE.ExtrudeGeometry(shapeFrom(points),{depth,bevelEnabled:false}),surface,x+Math.sin(angle)*offset,0,z+Math.cos(angle)*offset,angle);
    face(pane,.55,glass);
    face(frame,1.1,gold,.18);
    const mark=place(new THREE.CircleGeometry(2.15,20),brass,x+Math.sin(angle)*.86,y0-.7,z+Math.cos(angle)*.86,angle);
    mark.rotateZ(Math.PI/8);
    const target=(u,height,v)=>[x+Math.cos(angle)*u+Math.sin(angle)*v,height,z-Math.sin(angle)*u+Math.cos(angle)*v];
    for (const u of [-.5,0,.5]) block(...target(u*inner,7,.65),angle===0||Math.abs(angle)===Math.PI?.22:.19,10,.19,trim);
    block(...target(0,4,1.75),Math.abs(angle)===Math.PI/2?3.5:w*.77,.95,Math.abs(angle)===Math.PI/2?w*.77:3.5,teal);
  }

  slab(MALL_PODIUM,0,23.5,stone);
  slab(MALL_PODIUM,23.5,.65,cream);
  slab([[-83,19],[-76,12],[64,12],[80,19],[80,61],[69,70],[-83,70]],24.15,.2,roof);
  const arches=[-76,-9,63];
  for(let x=-72;x<=70;x+=5.1) {
    if (arches.some(a=>Math.abs(a-x)<12)) continue;
    block(x,20.5,9.78,4.85,5.2,.55,glass);
    block(x-2.41,15.7,9.44,.55,14,1.15,cream);
    block(x,11.1,9.56,3.6,6.6,.58,[paper,trim,red,mint][Math.round((x+72)/5.1)%4]);
    block(x,3.24,9.58,4.45,4.5,.55,teal);
  }
  for (const x of [-40,27]) {
    block(x,22.15,9.3,23,1.3,.48,fascia);
    for(let y=0;y<5;y++) block(x-8+4*y,22.15,9.02,2.3,.57,.18,y%3===0?red:brass);
    block(x,6.1,9.3,20,.9,1.1,cream);
  }
  portal(-9,9.35,Math.PI,24,22.65,7.7);
  portal(62,9.35,Math.PI,21,22.6,6.5);
  portal(-78,10.9,Math.PI+.5,16,22.0,5.2);
  portal(82.2,35,Math.PI/2,20,21.5,6.3);
  for(const d of [18,22,50,55,60]) {
    block(82.16,19.6,d,.65,5.3,3.6,blue);
    block(82.22,3,d,.75,4.6,3.6,teal);
    block(82.6,13,d+.9,1.2,13,.55,cream);
  }
  for(const d of [30,46,61]) for(const x of [-66,-48,-26,1,24,47,66]) {
    block(x,24.75,d,4.7,1,3.3,cream);
    if ((Math.round(x)+d)%2===0) block(x+.55,25.48,d,2.1,.65,1.75,equipment);
  }
  block(8,26.3,50,16,4.2,11,brown); block(8,28.6,50,17,.6,12,cream);

  const {x:ax,depth:az,width:aw,length:ad}=MALL_ANNEX;
  block(ax,5.9,az,aw,11.8,ad,stone);
  block(ax,9,az,aw+1,5.8,ad+1,paper);
  for(const z of [-13,-5,3,11]) {
    block(ax+aw/2+.23,8.8,az+z,.6,2.7,4.9,glass);
    block(ax-aw/2-.23,3.3,az+z,.6,4.5,6.1,teal);
  }
  const hipped=new THREE.BufferGeometry();
  const rw=aw/2+1.2, rd=ad/2+1.3;
  const vertices=[[-rw,12,-rd],[rw,12,-rd],[rw,12,rd],[-rw,12,rd],[0,18,-rd+rw],[0,18,rd-rw]];
  hipped.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));
  hipped.setIndex([0,4,1,1,4,5,1,5,2,2,5,3,3,5,4,3,4,0]); hipped.computeVertexNormals();
  place(hipped,tile,ax,0,az);
  block(ax,12,az,aw+2.3,.55,ad+2.6,cream);

  for(const {x,depth:z,width:w,length:d,height:h} of MALL_TOWERS) {
    block(x,3.5,z,w+3,7,d+3,brown);
    block(x,h/2,z,w,h,d,stone);
    block(x,h+.15,z,w+.7,.7,d+.7,cream);
    block(x,h+1.4,z,w*.61,2.8,d*.55,brown);
    for(const sign of [-1,1]) {
      for(let i=-1;i<=1;i++) {
        block(x+sign*w/2,h*.51,z+i*d*.245,.66,h*.92,d*.132,glass);
        block(x+i*w*.24,h*.52,z+sign*d/2,w*.135,h*.92,.66,glass);
      }
      for(let level=12;level<h-3;level+=3.45) for(let i=-1;i<=1;i++) {
        block(x+sign*(w/2+.33),level,z+i*d*.245,.19,.35,d*.132,cream);
        block(x+i*w*.24,level,z+sign*(d/2+.33),w*.135,.35,.19,cream);
      }
      for(const i of [-.43,.43]) {
        block(x+sign*w/2,h*.52,z+d*i,1,h*.99,1.45,cream);
        block(x+w*i,h*.52,z+sign*d/2,1.45,h*.99,1,cream);
      }
    }
  }
  // Batch repeated windows and stonework into one draw call per finish.
  const unit = new THREE.BoxGeometry();
  const transform=new THREE.Matrix4();
  for(const [surface, items] of batches) {
    const mesh=new THREE.InstancedMesh(unit,surface,items.length);
    items.forEach(([x,y,z,w,h,d],i)=>mesh.setMatrixAt(i,transform.makeScale(w,h,d).setPosition(x,y,z)));
    scene.add(mesh);
  }
  scene.add(new THREE.HemisphereLight('#fff7e9','#a99fa7',2.15));
  const sun=new THREE.DirectionalLight('#fff2db',2.3); sun.position.set(90,145,-105); scene.add(sun);
  let renderer, model;

  return {
    id:'mall-model', type:'custom', renderingMode:'3d',
    onAdd(map,gl) {
      renderer=new THREE.WebGLRenderer({canvas:map.getCanvas(),context:gl});
      renderer.autoClear=false;
      const anchor=maplibregl.MercatorCoordinate.fromLngLat(MALL_ORIGIN);
      const s=anchor.meterInMercatorCoordinateUnits(), [sin,cos]=MALL_AXIS;
      model=new THREE.Matrix4().set(sin*s,0,-cos*s,anchor.x,cos*s,0,sin*s,anchor.y,0,s,0,0,0,0,0,1);
    },
    render(gl,{defaultProjectionData}) {
      if (!canRender()) return;
      camera.projectionMatrix.fromArray(defaultProjectionData.mainMatrix).multiply(model);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.resetState();
      renderer.render(scene,camera);
    },
    onRemove() {
      const geometries=new Set([unit]);
      scene.traverse(object=>{ if(object.geometry) geometries.add(object.geometry); if(object.isInstancedMesh) object.dispose(); if(object.material) object.material.dispose(); });
      geometries.forEach(geometry=>geometry.dispose());
      renderer?.dispose();
    },
  };
}
