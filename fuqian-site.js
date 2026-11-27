// Metres relative to the 文庙 map label: x east, z south. The bridge follows the
// mapped footway/steps across 金浦大道; the market follows the supplied outline.
export const FUQIAN_ORIGIN = [117.610766,24.114539];
export const FUQIAN_BRIDGE = {name:'网红桥',x:-152,z:-134,span:43,steps:20,width:6,deck:7.1,height:12.6};
export const FUQIAN_STREET = {name:'府前唐街',west:-77,east:187,z:-129,width:27};
export const FUQIAN_KIOSKS = [-64,-49,-34,-19,19,34,49,64,79,94,109,124,139,154,169,182]
  .flatMap((x,i)=>[-1,1].map((side,j)=>({x,z:FUQIAN_STREET.z+side*7.7,w:8.7+(i+j)%3,d:5.7,h:3.05,variant:(i+2*j)%4,side})));

export function fuqianLngLat(x,z) {
  const degree = Math.PI/180*6378137;
  return [FUQIAN_ORIGIN[0]+x/(degree*Math.cos(FUQIAN_ORIGIN[1]*Math.PI/180)),FUQIAN_ORIGIN[1]-z/degree];
}

export function fuqianRect(x,z,w,d) {
  return [[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([a,b])=>fuqianLngLat(x+a*w/2,z+b*d/2));
}
