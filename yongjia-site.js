// Local metres: x points east and z points south. The boundary follows the
// supplied map screenshot; building dimensions are estimated from the photos.
export const YONGJIA_ORIGIN = [117.61296, 24.11441];
export const YONGJIA_NAME = '永嘉天地';
export const YONGJIA_BLOCKS = [
  {x:-3,z:0,w:168,d:54,h:19,color:'#d9c0a7'},
  {x:63,z:9,w:36,d:36,h:24,color:'#688796'},
  {x:-19,z:-14,w:36,d:23,h:101,color:'#bfc0b5'},
  {x:-55,z:13,w:30,d:17,h:108,color:'#aec1c6'},
];

export function yongjiaLngLat(x,z) {
  const [lng,lat]=YONGJIA_ORIGIN;
  const metresPerDegree=Math.PI/180*6378137;
  return [lng+x/(metresPerDegree*Math.cos(lat*Math.PI/180)),lat-z/metresPerDegree];
}

export const YONGJIA_SITE = [[-100,33],[-99,-32],[-67,-43],[46,-37],[76,-29],[99,-13],[110,11],[104,31],[-100,33]]
  .map(([x,z])=>yongjiaLngLat(x,z));

export function yongjiaFootprint({x,z,w,d}) {
  return [[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([u,v])=>yongjiaLngLat(x+u*w/2,z+v*d/2));
}
