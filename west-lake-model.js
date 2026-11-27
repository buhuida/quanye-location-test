import * as THREE from './vendor/three/three.module.min.js';
import { WEST_LAKE } from './west-lake-site.js';

export function createWestLakeLayer(canRender) {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const finish = color => new THREE.MeshStandardMaterial({color, roughness:.92, side:THREE.DoubleSide});
  const plaster=finish('#e6d3b4'), stone=finish('#b8ada1'), coping=finish('#d4c8b9');
  const timber=finish('#58413b'), wood=finish('#835e4e'), tile=finish('#3c414b'), ridge=finish('#2b3039');
  const lanternRed=finish('#bd3b32'), ornament=finish('#e7af59');
  const leaf=finish('#3f7959'), freshLeaf=finish('#649364'), trunk=finish('#887867');
  const tileSeam=new THREE.LineBasicMaterial({color:'#8a8390',transparent:true,opacity:.48,depthWrite:false});
  const cube=new THREE.BoxGeometry();
  const sphere=new THREE.SphereGeometry(1,12,8);
  const slenderTrunk=new THREE.CylinderGeometry(.66,1,1,8);

  function mesh(group, geometry, material, x=0, y=0, z=0) {
    const object=new THREE.Mesh(geometry,material);
    object.position.set(x,y,z);
    group.add(object);
    return object;
  }
  function box(group, material, x,y,z,w,h,d) {
    const object=mesh(group,cube,material,x,y,z);
    object.scale.set(w,h,d);
    return object;
  }
  function ellipsoid(group, material, x,y,z,w,h,d) {
    const object=mesh(group,sphere,material,x,y,z);
    object.scale.set(w,h,d);
    return object;
  }
  function line(group, points, material, thickness) {
    const curve=new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point)));
    mesh(group,new THREE.TubeGeometry(curve,points.length*3,thickness,5,false),material);
  }
  function roof(group,{width,depth,eaves,rise,corner,ridgeRatio=.62}) {
    const positions = [], indices = [], seams = [];
    const across=24, levels=10;
    function point(u,t,side) {
      const halfWidth=width/2*(1-(1-ridgeRatio)*t*t);
      const lift=corner*Math.abs(u)**6*(.85+.15*t);
      return [u*halfWidth,eaves+rise*(.20*t+.80*t**2)+lift,side*depth/2*(1-t)];
    }
    for (const side of [-1,1]) {
      const start=positions.length/3;
      for (let j=0;j<=levels;j++) for (let i=0;i<=across;i++) positions.push(...point(2*i/across-1,j/levels,side));
      for (let j=0;j<levels;j++) for (let i=0;i<across;i++) {
        const a=start+j*(across+1)+i, b=a+across+1;
        indices.push(a,b,a+1,b,b+1,a+1);
        if (i%2===0) {
          for (const t of [j/levels,(j+1)/levels]) {
            const [x,y,z]=point(2*i/across-1,t,side);
            seams.push(x,y+.045,z);
          }
        }
      }
      line(group,Array.from({length:9},(_,i)=>point(i/4-1,0,side)),ridge,.13);
      for (const u of [-1,1]) line(group,Array.from({length:7},(_,i)=>point(u,i/6,side)),ridge,.13);
    }
    const geometry=new THREE.BufferGeometry();
    // The curved end cheeks close the hip above the two short eaves.
    for (const u of [-1,1]) {
      const start=positions.length/3;
      for (let i=0;i<=levels;i++) positions.push(...point(u,i/levels,-1),...point(u,i/levels,1));
      for (let i=0;i<levels;i++) {
        const a=start+2*i;
        indices.push(a,a+1,a+2,a+1,a+3,a+2);
      }
      const [x,y,z]=point(u,0,1);
      line(group,[[x,y,-z],[x,y-.10,0],[x,y,z]],ridge,.13);
    }
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    mesh(group,geometry,tile);
    const seamsGeometry=new THREE.BufferGeometry();
    seamsGeometry.setAttribute('position',new THREE.Float32BufferAttribute(seams,3));
    group.add(new THREE.LineSegments(seamsGeometry,tileSeam));
    line(group,Array.from({length:9},(_,i)=>point(i/4-1,1,1)),ridge,.21);
  }

  function plaque() {
    const canvas=document.createElement('canvas');
    canvas.width=384; canvas.height=96;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#382e3b'; ctx.fillRect(0,0,384,96);
    ctx.strokeStyle='#d1af76'; ctx.lineWidth=4; ctx.strokeRect(8,8,368,80);
    ctx.fillStyle='#f1d79f'; ctx.font='bold 50px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText('西湖公园',192,48);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({map, side:THREE.DoubleSide});
  }
  function lantern(group,x,y,z) {
    box(group,ridge,x,y+.52,z,.06,.46,.06);
    ellipsoid(group,lanternRed,x,y,z,.53,.42,.48);
    box(group,ornament,x,y+.39,z,.34,.09,.31);
    box(group,ornament,x,y-.44,z,.31,.14,.28);
  }
  function gate(group, {width,depth}) {
    box(group,stone,0,.18,.7,width+4,.36,depth+7);
    box(group,coping,0,.38,1,width+3,.32,depth+5);
    box(group,stone,0,.59,-.1,width-2,.28,depth+3);
    for (const z of [-3.25,3.25]) for (const x of [-9.5,-4.1,4.1,9.5]) {
      box(group,coping,x,.89,z,1.45,.33,1.45);
      box(group,plaster,x,3.32,z,1.12,4.9,1.12);
      box(group,coping,x,5.49,z,1.52,.39,1.48);
    }
    for(const z of [-3.25,3.25]) {
      box(group,plaster,0,5.54,z,22,.55,.72);
      box(group,timber,0,5.88,z,23,.32,.8);
    }
    box(group,plaster,0,6,0,21,.75,6.9);
    roof(group,{width:25,depth:11,eaves:6.05,rise:2.75,corner:.66,ridgeRatio:.90});
    roof(group,{width:23.4,depth:7.2,eaves:7.05,rise:2.04,corner:.44,ridgeRatio:.92});
    for (const x of [-8.5,-3.6,3.6,8.5]) lantern(group,x,5.08,4.0);
    mesh(group,new THREE.PlaneGeometry(4.4,1.1),plaque(),0,4.97,3.66);
    for (const side of [-1,1]) {
      box(group,plaster,side*14.7,1.4,-1,6.4,2.8,.64);
      box(group,tile,side*14.7,2.83,-1,6.6,.26,.95);
      box(group,coping,side*10.25,.25,6.4,3.9,.5,3.9);
      mesh(group,slenderTrunk,trunk,side*10.25,1.32,6.4).scale.set(.23,1.9,.23);
      ellipsoid(group,leaf,side*10.25,2.9,6.4,2.12,1.7,1.92);
      ellipsoid(group,freshLeaf,side*10.66,3.45,6.1,1.79,1.28,1.64);
    }
  }

  function rail(group,width,depth,y) {
    for (const side of [-1,1]) {
      box(group,timber,0,y+.93,side*depth/2,width,.19,.20);
      box(group,timber,side*width/2,y+.93,0,.20,.19,depth);
      for (let i=-3;i<=3;i++) {
        box(group,wood,i*width/6,y+.46,side*depth/2,.12,.83,.14);
        box(group,wood,side*width/2,y+.46,i*depth/6,.14,.83,.12);
      }
    }
  }
  function palm(group,x,z,height) {
    mesh(group,slenderTrunk,trunk,x,height/2,z).scale.set(.26,height,.26);
    const leaves=[];
    for (let i=0;i<8;i++) {
      const angle=i*Math.PI/4+.26, c=Math.cos(angle), s=Math.sin(angle);
      const length=2.55+(i%3)*.26, y=height;
      const tip=[x+c*length,y-.65,z+s*length];
      const shoulder=[x+c*length*.55,y+.86,z+s*length*.55];
      const spread=.51;
      leaves.push(x,y,z, ...[shoulder[0]-s*spread,shoulder[1]-.23,shoulder[2]+c*spread], ...shoulder,
        ...shoulder, ...[shoulder[0]-s*spread,shoulder[1]-.23,shoulder[2]+c*spread], ...tip,
        x,y,z, ...shoulder, ...[shoulder[0]+s*spread,shoulder[1]-.23,shoulder[2]-c*spread],
        ...shoulder, ...tip, ...[shoulder[0]+s*spread,shoulder[1]-.23,shoulder[2]-c*spread]);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(leaves,3));
    geometry.computeVertexNormals();
    mesh(group,geometry,leaf);
  }
  function tower(group) {
    box(group,stone,0,.32,0,22,.64,20);
    box(group,coping,0,.73,0,20.7,.30,18.7);
    box(group,stone,0,1.3,0,13,1.0,12);
    for (const [y,w,d,levelHeight] of [[1.8,15,13,5.5],[7.3,14,12,5.25],[12.55,13,11.5,5.15],[17.7,13.5,12,6.2]]) {
      box(group,timber,0,y,0,w,.56,d);
      box(group,stone,0,y+.28,0,w+.35,.22,d+.35);
      for (const x of [-1,1]) for (const z of [-1,1]) box(group,plaster,x*w*.35,y+levelHeight*.51,z*d*.34,.94,levelHeight,.94);
      // Set the back stair core behind the open front bays.
      box(group,wood,0,y+levelHeight*.49,-d*.23,w*.31,levelHeight,d*.30);
      rail(group,w-.76,d-.67,y+.35);
      roof(group,{width:w+3.3,depth:d+3.4,eaves:y+levelHeight-.42,rise:y>16?2.55:1.33,corner:y>16?.49:.25,ridgeRatio:.67});
    }
    for (const x of [-1,1]) for (const z of [-1,1]) box(group,plaster,x*3.3,26.55,z*2.65,.75,3.8,.75);
    box(group,timber,0,25,0,8.7,.56,7.5);
    rail(group,8.0,7.0,25.28);
    roof(group,{width:11.8,depth:10.7,eaves:28.15,rise:5.0,corner:.48,ridgeRatio:.52});
    box(group,ridge,0,33.66,0,6.5,.27,.7);
    box(group,ridge,0,34.3,0,.10,1.4,.10);

    const pavilion=new THREE.Group();
    pavilion.position.set(-1.8,0,12.8);
    group.add(pavilion);
    box(pavilion,stone,0,.29,0,8.6,.58,7.05);
    for (const x of [-2.6,2.6]) for (const z of [-2.1,2.1]) box(pavilion,plaster,x,1.76,z,.42,2.9,.42);
    roof(pavilion,{width:7.2,depth:6.3,eaves:3.13,rise:1.95,corner:.27,ridgeRatio:.47});
    for (const [x,z,height] of [[-12.3,5,8.1],[-10.8,-5,7.6],[11,5.6,8.35],[15.3,1.2,7.25],[12.6,-7,6.95]]) palm(group,x,z,height);
  }

  const places=Object.entries(WEST_LAKE).map(([id,site])=>{
    const group=new THREE.Group();
    group.rotation.y=site.facing*Math.PI/180;
    if (site.scale) group.scale.set(...site.scale);
    scene.add(group);
    return {group,site,build:id==='gate'?gate:tower};
  });
  for (const {group,site,build} of places) build(group,site);
  scene.add(new THREE.HemisphereLight('#fff8ed','#a7acb7',1.8));
  const sunlight=new THREE.DirectionalLight('#fff1d7',2.35);
  sunlight.position.set(70,120,45);
  scene.add(sunlight);
  let renderer, model;
  return {
    id:'west-lake-model', type:'custom', renderingMode:'3d',
    onAdd(map,gl) {
      renderer=new THREE.WebGLRenderer({canvas:map.getCanvas(),context:gl});
      renderer.autoClear=false;
      const anchor=maplibregl.MercatorCoordinate.fromLngLat(WEST_LAKE.gate.coordinates);
      const scale=anchor.meterInMercatorCoordinateUnits();
      model=new THREE.Matrix4().set(scale,0,0,anchor.x,0,0,scale,anchor.y,0,scale,0,0,0,0,0,1);
      for(const {site,group} of places) {
        const point=maplibregl.MercatorCoordinate.fromLngLat(site.coordinates);
        group.position.set((point.x-anchor.x)/scale,0,(point.y-anchor.y)/scale);
      }
    },
    render(gl,{defaultProjectionData}) {
      if (!canRender()) return;
      camera.projectionMatrix.fromArray(defaultProjectionData.mainMatrix).multiply(model);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.resetState();
      renderer.render(scene,camera);
    },
    onRemove() {
      const geometries=new Set(), materials=new Set();
      scene.traverse(object=>{
        if(object.geometry) geometries.add(object.geometry);
        if(object.material) materials.add(object.material);
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) {
        material.map?.dispose();
        material.dispose();
      }
      renderer?.dispose();
    },
  };
}
