// Frontage runs along the west side of Jinpu Avenue. Site polygon traced from
// the supplied map screenshot; architectural dimensions are approximations.
export const MALL_ORIGIN = [117.60778, 24.12156];
export const MALL_SITE = [
  [117.6061726, 24.1222524], [117.6075419, 24.1226379],
  [117.6080368, 24.1208342], [117.6078706, 24.1204984],
  [117.6067679, 24.1205707], [117.6061726, 24.1222524],
];

const angle = 15 * Math.PI / 180;
export const MALL_AXIS = [Math.sin(angle), Math.cos(angle)]; // Southbound frontage in Mercator coordinates.
export const MALL_PODIUM = [[-85,17],[-77,10],[65,10],[82,18],[82,62],[70,72],[-85,72]];
export const MALL_TOWERS = [
  { x:-68, depth:86, width:20, length:28, height:98 },
  { x:-32, depth:85, width:23, length:24, height:93 },
  { x:3, depth:84, width:22, length:27, height:83 },
  { x:33, depth:83, width:24, length:25, height:89 },
  { x:66, depth:82, width:29, length:35, height:97 },
];
export const MALL_ANNEX = { x:-92, depth:44, width:23, length:39 };

export function mallLngLat(x, depth) {
  const [sin, cos] = MALL_AXIS;
  const latitude = MALL_ORIGIN[1] * Math.PI / 180;
  const metersPerDegree = Math.PI / 180 * 6378137;
  return [MALL_ORIGIN[0] + (sin*x - cos*depth) / (metersPerDegree * Math.cos(latitude)),
    MALL_ORIGIN[1] - (cos*x + sin*depth) / metersPerDegree];
}
