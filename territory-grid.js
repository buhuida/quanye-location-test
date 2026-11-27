import { polygonArea, routeLength, validateRoute } from './geometry.js';

// WGS84 ellipsoidal Lambert cylindrical equal-area, standard parallel at town centre.
// Every logical cell is 2 × 2 projected metres = 4 ellipsoidal square metres.
// No Web Mercator pixels, zoom-dependent sizes, or degree-area approximations.
export const CELL_SIDE_METERS = 2;
export const CELL_AREA_M2 = 4;
// Keep the original coordinate reference for saved routes and grid cells.
export const TOWN_BOUNDS = [117.588, 24.098, 117.637, 24.139];
// Match the outer edges of the reference screenshot, in the saved route coordinate system.
export const PLAY_AREA = Object.freeze({ left: -196, top: -33, right: 1303, bottom: 1080 });
export const isInPlayArea = point => !!point && point.x >= PLAY_AREA.left && point.x <= PLAY_AREA.right && point.y >= PLAY_AREA.top && point.y <= PLAY_AREA.bottom;
const A = 6378137, F = 1 / 298.257223563, E2 = F * (2 - F), E = Math.sqrt(E2);
const RAD = Math.PI / 180;
const PHI0 = 24.118 * RAD;
const K0 = Math.cos(PHI0) / Math.sqrt(1 - E2 * Math.sin(PHI0) ** 2);
function q(phi) {
  const sin = Math.sin(phi);
  return (1 - E2) * (sin / (1 - E2 * sin * sin) - Math.log((1 - E * sin) / (1 + E * sin)) / (2 * E));
}
const Q0 = q(TOWN_BOUNDS[1] * RAD);
export function lngLatToMeters([lng, lat]) {
  return { x: A * K0 * (lng - TOWN_BOUNDS[0]) * RAD, y: A * (q(lat * RAD) - Q0) / (2 * K0) };
}
export function metersToLngLat({ x, y }) {
  const target = Q0 + y * 2 * K0 / A;
  let phi = PHI0;
  for (let i = 0; i < 7; i++) {
    const derivative = 2 * (1 - E2) * Math.cos(phi) / (1 - E2 * Math.sin(phi) ** 2) ** 2;
    const change = (q(phi) - target) / derivative;
    phi -= change;
    if (Math.abs(change) < 1e-14) break;
  }
  return [TOWN_BOUNDS[0] + x / (A * K0 * RAD), phi / RAD];
}
export const planeToLngLat = ({ x, y }) => [TOWN_BOUNDS[0] + x / 1000 * (TOWN_BOUNDS[2] - TOWN_BOUNDS[0]), TOWN_BOUNDS[3] - y / 1000 * (TOWN_BOUNDS[3] - TOWN_BOUNDS[1])];
export const lngLatToPlane = ([lng, lat]) => ({ x: (lng - TOWN_BOUNDS[0]) / (TOWN_BOUNDS[2] - TOWN_BOUNDS[0]) * 1000, y: (TOWN_BOUNDS[3] - lat) / (TOWN_BOUNDS[3] - TOWN_BOUNDS[1]) * 1000 });
export const planeToMeters = point => lngLatToMeters(planeToLngLat(point));
export const metersToPlane = point => lngLatToPlane(metersToLngLat(point));
const southwest = planeToLngLat({x:PLAY_AREA.left,y:PLAY_AREA.bottom});
const northeast = planeToLngLat({x:PLAY_AREA.right,y:PLAY_AREA.top});
export const PLAY_BOUNDS = Object.freeze([...southwest,...northeast]);
const gridStart = lngLatToMeters(southwest);
const gridEnd = lngLatToMeters(northeast);
const FIRST_GRID_COL = Math.ceil(gridStart.x / CELL_SIDE_METERS);
const FIRST_GRID_ROW = Math.ceil(gridStart.y / CELL_SIDE_METERS);
const END_GRID_COL = Math.floor(gridEnd.x / CELL_SIDE_METERS);
const END_GRID_ROW = Math.floor(gridEnd.y / CELL_SIDE_METERS);
export function cellCorners(row, col) {
  const x = col * 2, y = row * 2;
  return [{ x, y }, { x: x + 2, y }, { x: x + 2, y: y + 2 }, { x, y: y + 2 }];
}

function scanIntervals(polygon, y) {
  const cuts = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    if ((a.y > y) !== (b.y > y)) cuts.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y));
  }
  cuts.sort((a, b) => a - b);
  const spans = [];
  for (let i = 0; i + 1 < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > 1e-7) spans.push([cuts[i], cuts[i + 1]]);
  return spans;
}
function intersect(a, b) {
  const result = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    const start = Math.max(a[i][0], b[j][0]), end = Math.min(a[i][1], b[j][1]);
    if (end > start + 1e-7) result.push([start, end]);
    if (a[i][1] < b[j][1]) i++; else j++;
  }
  return result;
}

// A whole square must be inside the loop. Intersect scanlines across each row
// band, including both sides of every vertex, so concave notches are excluded.
export function polygonToSpans(polygon) {
  if (polygon.length < 3 || polygon.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return [];
  const minRow = Math.max(FIRST_GRID_ROW, Math.floor(Math.min(...polygon.map(p => p.y)) / 2));
  const maxRow = Math.min(END_GRID_ROW - 1, Math.ceil(Math.max(...polygon.map(p => p.y)) / 2) - 1);
  const spans = [], epsilon = 1e-7;
  for (let row = minRow; row <= maxRow; row++) {
    const low = row * 2, high = low + 2;
    const ys = [low + epsilon, high - epsilon];
    for (const point of polygon) if (point.y > low + epsilon && point.y < high - epsilon) ys.push(point.y - epsilon, point.y + epsilon);
    let intervals = scanIntervals(polygon, ys[0]);
    for (let i = 1; i < ys.length && intervals.length; i++) intervals = intersect(intervals, scanIntervals(polygon, ys[i]));
    for (const [left, right] of intervals) {
      const start = Math.max(FIRST_GRID_COL, Math.ceil((left - epsilon * 2) / 2));
      const end = Math.min(END_GRID_COL, Math.floor((right + epsilon * 2) / 2));
      if (end > start) spans.push({ row, start, end });
    }
  }
  return spans;
}

// Sparse row runs store ownership. One run can contain thousands of exact
// 4m² cells. Rendering runs as merged polygons never changes scoring units.
export class TerritoryGrid {
  constructor() { this.rows = new Map(); this.revision = 0; }
  ownerAt(row, col) {
    return this.rows.get(row)?.find(span => col >= span.start && col < span.end)?.owner || null;
  }
  cellAtPlane(point) {
    const meters = planeToMeters(point);
    const col = Math.floor(meters.x / 2), row = Math.floor(meters.y / 2);
    if (col < FIRST_GRID_COL || row < FIRST_GRID_ROW || col >= END_GRID_COL || row >= END_GRID_ROW) return null;
    const span = this.rows.get(row)?.find(run => col >= run.start && col < run.end);
    return { row, col, owner: span?.owner || null, plotId: span?.plotId, areaM2: CELL_AREA_M2, corners: cellCorners(row, col) };
  }
  claimSpan(row, start, end, owner, plotId) {
    start = Math.max(FIRST_GRID_COL, Math.ceil(start)); end = Math.min(END_GRID_COL, Math.floor(end));
    if (row < FIRST_GRID_ROW || row >= END_GRID_ROW || end <= start) return { covered: 0, gained: 0, transferred: 0 };
    const old = this.rows.get(row) || [], next = [];
    let already = 0, transferred = 0;
    for (const span of old) {
      const overlap = Math.max(0, Math.min(end, span.end) - Math.max(start, span.start));
      if (span.owner === owner) already += overlap; else transferred += overlap;
      if (span.end <= start || span.start >= end) next.push({ ...span });
      else {
        if (span.start < start) next.push({ ...span, end: start });
        if (span.end > end) next.push({ ...span, start: end });
      }
    }
    next.push({ start, end, owner, ...(plotId ? { plotId } : {}) }); next.sort((a, b) => a.start - b.start);
    const merged = [];
    for (const span of next) {
      const last = merged.at(-1);
      if (last && last.owner === span.owner && last.plotId === span.plotId && last.end === span.start) last.end = span.end;
      else merged.push(span);
    }
    this.rows.set(row, merged); this.revision++;
    return { covered: end - start, gained: end - start - already, transferred };
  }
  claimPolygon(polygon, owner, plotId) {
    const result = { covered: 0, gained: 0, transferred: 0 };
    for (const span of polygonToSpans(polygon)) {
      const change = this.claimSpan(span.row, span.start, span.end, owner, plotId);
      for (const key of Object.keys(result)) result[key] += change[key];
    }
    return { ...result, areaM2: result.covered * CELL_AREA_M2, gainedAreaM2: result.gained * CELL_AREA_M2 };
  }
  plotAnchors() {
    const best = new Map();
    for (const row of [...this.rows.keys()].sort((a, b) => a - b)) for (const span of this.rows.get(row)) {
      if (!span.plotId) continue;
      const width = span.end - span.start;
      const current = best.get(span.plotId);
      if (!current || width > current.width) best.set(span.plotId, { width, first: row, last: row, start: span.start });
      else if (width === current.width && span.start === current.start && row === current.last + 1) current.last = row;
    }
    return new Map([...best].map(([id, span]) => [id, metersToPlane({ x: span.start * 2 + span.width, y: span.first + span.last + 1 })]));
  }
  stats() {
    const result = {};
    for (const spans of this.rows.values()) for (const span of spans) result[span.owner] = (result[span.owner] || 0) + span.end - span.start;
    return Object.fromEntries(Object.entries(result).map(([owner, count]) => [owner, { count, areaM2: count * CELL_AREA_M2 }]));
  }
  rectangles() {
    const rectangles = [], previous = new Map();
    for (const row of [...this.rows.keys()].sort((a, b) => a - b)) {
      const next = new Map();
      for (const span of this.rows.get(row)) {
        const key = `${span.start}:${span.end}:${span.owner}:${span.plotId || ''}`, old = previous.get(key);
        const rectangle = old && old.rowEnd === row ? old : { rowStart: row, rowEnd: row, ...span };
        if (rectangle !== old) rectangles.push(rectangle);
        rectangle.rowEnd = row + 1; next.set(key, rectangle);
      }
      previous.clear(); for (const [key, value] of next) previous.set(key, value);
    }
    return rectangles;
  }
}
export function rectangleCorners(rectangle) {
  const { start, end, rowStart, rowEnd } = rectangle;
  return [{ x:start*2,y:rowStart*2 },{ x:end*2,y:rowStart*2 },{ x:end*2,y:rowEnd*2 },{ x:start*2,y:rowEnd*2 }];
}
export function territoryBoundarySegments(grid) {
  const groups=new Map();
  const add=(owner,axis,fixed,start,end,direction)=>{
    const key=`${owner}:${axis}:${fixed}`;
    if(!groups.has(key))groups.set(key,{owner,axis,fixed,events:[]});
    groups.get(key).events.push([start,direction],[end,-direction]);
  };
  for(const rect of grid.rectangles()) {
    add(rect.owner,'h',rect.rowStart,rect.start,rect.end,-1);
    add(rect.owner,'h',rect.rowEnd,rect.start,rect.end,1);
    add(rect.owner,'v',rect.start,rect.rowStart,rect.rowEnd,-1);
    add(rect.owner,'v',rect.end,rect.rowStart,rect.rowEnd,1);
  }
  const segments=[];
  for(const {owner,axis,fixed,events} of groups.values()) {
    events.sort((a,b)=>a[0]-b[0]);let balance=0,last=events[0][0];
    for(let i=0;i<events.length;) {
      const point=events[i][0];
      if(balance&&point>last)segments.push({owner,points:axis==='h'?[{x:last*2,y:fixed*2},{x:point*2,y:fixed*2}]:[{x:fixed*2,y:last*2},{x:fixed*2,y:point*2}]});
      while(i<events.length&&events[i][0]===point)balance+=events[i++][1];
      last=point;
    }
  }
  return segments;
}

// Draw a common border once, even when the two squads' runs break at different points.
export function territoryDisplayEdges(grid, filter = 'all') {
  const lanes = new Map();
  for (const { owner, points: [a, b] } of territoryBoundarySegments(grid)) {
    if (filter !== 'all' && filter !== owner) continue;
    const horizontal = a.y === b.y;
    const fixed = horizontal ? a.y : a.x;
    const key = `${horizontal}:${fixed}`;
    if (!lanes.has(key)) lanes.set(key, { horizontal, fixed, events: [] });
    lanes.get(key).events.push([horizontal ? a.x : a.y, owner, 1], [horizontal ? b.x : b.y, owner, -1]);
  }
  const edges = [];
  for (const { horizontal, fixed, events } of lanes.values()) {
    events.sort((a, b) => a[0] - b[0]);
    const active = new Map();
    const point = value => horizontal ? { x: value, y: fixed } : { x: fixed, y: value };
    let last = events[0][0];
    for (let i = 0; i < events.length;) {
      const at = events[i][0];
      if (at > last && active.size) edges.push({ owner: active.size === 1 ? active.keys().next().value : null, points: [point(last), point(at)] });
      while (i < events.length && events[i][0] === at) {
        const [, owner, delta] = events[i++];
        const count = (active.get(owner) || 0) + delta;
        if (count) active.set(owner, count); else active.delete(owner);
      }
      last = at;
    }
  }
  return edges;
}

export function createDemoTerritories() {
  const grid = new TerritoryGrid();
  // Illustrative loops with corners and recesses, in the town map's plane coordinates.
  const routes = {
    violet: [[344,293],[444,267],[463,304],[546,292],[592,359],[562,398],[609,449],[532,514],[459,487],[405,525],[356,481],[373,397],[328,367]],
    lime: [[240,462],[321,459],[356,481],[405,525],[459,487],[462,553],[428,589],[475,636],[419,696],[366,680],[290,727],[240,680],[246,622],[194,590],[210,515]],
    orange: [[609,449],[690,424],[719,464],[799,480],[820,542],[780,577],[818,637],[753,706],[704,684],[636,725],[583,680],[596,619],[550,574],[574,516],[532,514]],
  };
  for (const [owner, vertices] of Object.entries(routes)) {
    grid.claimPolygon(vertices.map(([x,y]) => planeToMeters({x,y})), owner);
  }
  return grid;
}

export function validateTownRoute(points) {
  if (points.some(point => !isInPlayArea(point))) return { valid: false, reason: '路线只能在绥安试玩区的绿色实线内。' };
  const meters = points.map(planeToMeters);
  // Reuse intersection checks without altering the legacy fictional-map model.
  const validation = validateRoute(meters.map(p => ({x:p.x/2,y:p.y/2})));
  if (!validation.valid) return validation;
  const polygon = meters.slice(0, -1);
  return { valid:true, polygon, area:polygonArea(polygon), length:routeLength(meters) };
}
export const townClosureDistance = points => points.length > 1 ? Math.hypot(...['x','y'].map(key => planeToMeters(points[0])[key]-planeToMeters(points.at(-1))[key])) : Infinity;

export function visibleFineGrid([west,south,east,north], zoom) {
  if (zoom < 19) return { lines:[], reason:'zoom' };
  const min=lngLatToMeters([west,south]);
  const max=lngLatToMeters([east,north]);
  const c0=Math.max(FIRST_GRID_COL,Math.floor(min.x/2)),c1=Math.min(END_GRID_COL,Math.ceil(max.x/2));
  const r0=Math.max(FIRST_GRID_ROW,Math.floor(min.y/2)),r1=Math.min(END_GRID_ROW,Math.ceil(max.y/2));
  if(c1<=c0||r1<=r0)return {lines:[],reason:'outside'};
  if(c1-c0+r1-r0>1800||(c1-c0)*(r1-r0)>220000)return {lines:[],reason:'extent'};
  const lines=[];
  for(let col=c0;col<=c1;col++)lines.push([metersToLngLat({x:col*2,y:r0*2}),metersToLngLat({x:col*2,y:r1*2})]);
  for(let row=r0;row<=r1;row++)lines.push([metersToLngLat({x:c0*2,y:row*2}),metersToLngLat({x:c1*2,y:row*2})]);
  return {lines,reason:'visible'};
}
