// Approximate site traced from the supplied map image using the surrounding roads.
export const SCHOOL_ORIGIN = [117.59376, 24.12602];
export const SCHOOL_SITE = [
  [117.59261,24.12543],[117.59305,24.12649],[117.59374,24.12735],
  [117.59422,24.12716],[117.59481,24.12673],[117.59482,24.12635],
  [117.59460,24.12560],[117.59418,24.12491],[117.59393,24.12468],
  [117.59333,24.12479],[117.59276,24.12511],[117.59261,24.12543],
];
const angle = 33 * Math.PI / 180;
export const SCHOOL_AXIS = [Math.sin(angle), Math.cos(angle)];
const [sin, cos] = SCHOOL_AXIS;

// Local x crosses the campus toward the teaching blocks; z follows the track northward.
export function schoolLngLat(x, z) {
  const [lng,lat] = SCHOOL_ORIGIN;
  const factor = 6378137 * Math.PI / 180;
  return [lng+(cos*x+sin*z)/(factor*Math.cos(lat*Math.PI/180)),lat+(-sin*x+cos*z)/factor];
}

export const SCHOOL_BLOCKS = [
  { x:36,z:-64,w:54,d:15,h:20,style:'brick',roof:'blue' },
  { x:36,z:-25,w:54,d:16,h:21,style:'brick' },
  { x:36,z:14,w:54,d:15,h:19,style:'brick' },
  { x:58,z:-44,w:11,d:27,h:19,style:'brick' },
  { x:11,z:79,w:56,d:16,h:17,style:'cream' },
  { x:-34,z:79,w:28,d:20,h:13,style:'cream' },
  { x:-53,z:61,w:13,d:29,h:15,style:'cream' },
];
export const SCHOOL_TRACK = { x:-33, z:-16, w:57, length:127, lanes:5, laneWidth:1.15 };
export const SCHOOL_COURTS = [-40, 8].flatMap(z => [-44.5, -21.5].map(x => ({ x, z, width:18.5, length:34 })));

export function schoolRect(x,z,w,d) {
  return [[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]];
}

export function trackOval(inset = 0) {
  const { x, z, w, length } = SCHOOL_TRACK;
  const halfStraight = (length-w)/2;
  const radius = w/2-inset;
  return [1,-1].flatMap(side=>Array.from({length:25},(_,step)=>{
    const angle=step*Math.PI/24;
    return [x+side*radius*Math.cos(angle),z+side*(halfStraight+radius*Math.sin(angle))];
  }));
}
