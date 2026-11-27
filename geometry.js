// 仅用于示意地图的本地玩法验证，不用于真实 GPS 校验或面积计费。
export const DEMO_METERS_PER_UNIT = 2;
export const CLOSE_DISTANCE_METERS = 40;

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function routeLength(points) {
  return points.slice(1).reduce((total, point, index) => total + distance(points[index], point), 0);
}

export function polygonArea(points) {
  return Math.abs(points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0)) / 2;
}

export function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
function onSegment(a, b, point) {
  return Math.abs(cross(a, b, point)) < 1e-7 && point.x >= Math.min(a.x, b.x) - 1e-7 && point.x <= Math.max(a.x, b.x) + 1e-7 && point.y >= Math.min(a.y, b.y) - 1e-7 && point.y <= Math.max(a.y, b.y) + 1e-7;
}
function segmentsIntersect(a, b, c, d) {
  const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
  if (((abC > 0 && abD < 0) || (abC < 0 && abD > 0)) && ((cdA > 0 && cdB < 0) || (cdA < 0 && cdB > 0))) return true;
  return onSegment(a, b, c) || onSegment(a, b, d) || onSegment(c, d, a) || onSegment(c, d, b);
}

function hasSelfIntersection(points) {
  for (let i = 0; i < points.length; i++) {
    const iNext = (i + 1) % points.length;
    for (let j = i + 1; j < points.length; j++) {
      const jNext = (j + 1) % points.length;
      if (i === j || iNext === j || jNext === i) continue;
      if (segmentsIntersect(points[i], points[iNext], points[j], points[jNext])) return true;
    }
  }
  return false;
}

export function validateRoute(points) {
  if (points.length < 4) return { valid: false, reason: '至少点出三个不同的路线点，再回到起点附近。本次路线未保存。' };
  if (distance(points[0], points.at(-1)) * DEMO_METERS_PER_UNIT > CLOSE_DISTANCE_METERS) return { valid: false, reason: '还没有回到起点 40 米内。本次不占地，路线已丢弃。' };
  const polygon = points.slice(0, -1);
  if (hasSelfIntersection(polygon)) return { valid: false, reason: '路线交叉或重复折返，暂时无法确定圈内范围。本次路线未保存。' };
  if (routeLength(points) * DEMO_METERS_PER_UNIT < 200 || polygonArea(polygon) < 1600) return { valid: false, reason: '圈出的范围太小，请尝试绕大一点。本次路线未保存。' };
  return { valid: true, polygon, area: polygonArea(polygon) * DEMO_METERS_PER_UNIT ** 2 };
}
