// Campus outline traced from the supplied overview screenshot. Local coordinates
// use the north-up town map: x runs east and z runs south. Lengths are estimates.
export const NO1_NAME = '漳浦一中';
export const NO1_ORIGIN = [117.61296,24.11441]; // Shared survey anchor near 永嘉天地.
export function no1LngLat(x,z) {
  const [lng,lat]=NO1_ORIGIN;
  const metre=6378137*Math.PI/180;
  return [lng+x/(metre*Math.cos(lat*Math.PI/180)),lat-z/metre];
}
const pixelPoint = ([px,py]) => {
  // Register the screenshot against the mapped service-road junctions, correcting
  // the north/south foreshortening from the screenshot's pitched camera.
  const y = py - 270;
  return no1LngLat((px-294)*1.53,429+y*1.63-y*y*.001);
};
export const NO1_SITE=[
  [17,280],[42,256],[71,230],[93,200],[109,176],[133,175],[170,181],
  [204,180],[219,173],[220,143],[241,130],[268,128],[294,143],[297,177],
  [287,216],[280,245],[310,262],[301,279],[271,318],[236,353],[213,378],
  [190,398],[167,393],[138,373],[110,352],[80,332],[48,311],[19,292],[17,280],
].map(pixelPoint);

// Representative volumes. The low, red tile bands and tall end bays carry the
// silhouette from the west-facing aerial view even without the window details.
export const NO1_BLOCKS = [
  {x:-127,z:287,w:46,d:17,h:19,roof:'#c76454'},
  {x:-68,z:275,w:48,d:17,h:21,roof:'#c76454'},
  {x:-126,z:310,w:47,d:19,h:18,roof:'#bc715d'},
  {x:-68,z:310,w:54,d:19,h:21,roof:'#b95b50'},
  {x:-124,z:351,w:50,d:20,h:17,roof:'#c2a18c'},
  {x:-69,z:354,w:58,d:20,h:21,roof:'#bd5c51'},
  {x:-68,z:391,w:64,d:19,h:20,roof:'#c76554'},
  {x:-124,z:414,w:47,d:18,h:14,roof:'#c3a08c'},
];
const trackStraight = 84.39;
const laneWidth = 1.22;
const lanes = 8;
const trackWidth = 2*(36.5+lanes*laneWidth);
export const NO1_TRACK = {x:-273,z:403,width:trackWidth,length:trackStraight+trackWidth,lanes,laneWidth};
// The road at the east entrance bends slightly south of due east.
export const NO1_GATE = {x:-24,z:478,width:65,depth:13,height:15,angle:Math.PI*37/180};
export function no1GatePoint(along, outward) {
  const {x,z,angle} = NO1_GATE;
  const c = Math.cos(angle), s = Math.sin(angle);
  return [x+outward*c+along*s, z+outward*s-along*c];
}
const [plazaX,plazaZ] = no1GatePoint(0,-34);
export const NO1_PLAZA = {x:plazaX,z:plazaZ,radius:15};
export const NO1_COURTS = [{x:-211,z:480},{x:-188,z:480}];
export const NO1_TREES = [
  [-169,254],[-157,254],[-108,252],[-84,254],[-148,285],[-43,293],[-149,324],
  [-148,342],[-43,346],[-148,372],[-42,373],[-144,403],[-149,431],[-58,431],
  [-230,328],[-220,349],[-219,386],[-217,410],[-219,447],[-196,451],[-170,454],
  [-193,495],[-171,505],[-150,500],[-125,470],[-94,457],[-47,451],[-30,447],
];

export function no1Rect(x,z,w,d) {
  return [[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]];
}

export function no1TrackLoop(inset=0) {
  const {x,z,width,length}=NO1_TRACK;
  const radius=width/2-inset;
  const halfStraight=(length-width)/2;
  return [1,-1].flatMap(side=>Array.from({length:37},(_,i)=>{
    const angle=i*Math.PI/36;
    return [x+side*radius*Math.cos(angle),z+side*(halfStraight+radius*Math.sin(angle))];
  }));
}
