import { CLOSE_DISTANCE_METERS, DEMO_METERS_PER_UNIT, distance, pointInPolygon, routeLength, validateRoute } from './geometry.js';

const $ = selector => document.querySelector(selector);
const svg = $('#demo-map');
const canvas = $('#map-canvas');
const dialog = $('#info-dialog');
const NS = 'http://www.w3.org/2000/svg';
const config = window.MAP_CONFIG || {};
const teams = {
  green: { name: '青野漫步队', short: '青队', fill: '#a2c17c', stroke: '#6d9b54', ink: '#55783e' },
  orange: { name: '日落追风队', short: '橙队', fill: '#dfb088', stroke: '#c88e5b', ink: '#ab7548' },
  purple: { name: '晚风散步队', short: '紫队', fill: '#b1a5cd', stroke: '#9484b5', ink: '#81709e' },
};
const state = { drawing: false, points: [], filter: 'all', grid: true, zoom: 1, pan: { x: 0, y: 0 }, real: false, map: null };
let toastTimeout;
let realMapTimeout;

function element(tag, attrs = {}, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (parent) parent.appendChild(node);
  return node;
}

const mapDefinitions = `
  <defs>
    <pattern id="pasture" width="17" height="17" patternUnits="userSpaceOnUse"><circle cx="4" cy="6" r=".8" fill="#c7d2b6" opacity=".55"/></pattern>
    <pattern id="field-lines" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><path d="M0 0V14" stroke="#cdd6b9" stroke-width="2"/></pattern>
    <filter id="label-shadow" x="-40%" y="-60%" width="180%" height="220%"><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#456132" flood-opacity=".1"/></filter>
  </defs>`;

svg.innerHTML = `${mapDefinitions}<g id="map-world"><rect x="-1600" y="-1600" width="4400" height="4200" fill="#eaedde"/><rect x="-1600" y="-1600" width="4400" height="4200" fill="url(#pasture)"/><g id="land"></g><g id="buildings"></g><g id="roads"></g><g id="map-labels"></g><g id="territories"></g><g id="team-markers"></g><g id="route-layer"></g></g>`;
const world = $('#map-world');
const land = $('#land');
const roads = $('#roads');
const buildings = $('#buildings');
const labels = $('#map-labels');
const territoryLayer = $('#territories');
const markerLayer = $('#team-markers');
const routeLayer = $('#route-layer');

const landShapes = [
  ['M-60 20 250 10 272 170 220 265 50 255-40 170Z', '#dce5ca'],
  ['M10 35 227 30 241 155 197 226 27 216Z', 'url(#field-lines)'],
  ['M370-90 870-20 825 125 620 165 355 90Z', '#e1e7cf'],
  ['M405-50 823-5 803 102 623 137 387 71Z', 'url(#field-lines)'],
  ['M49 410Q77 373 168 383L270 395 291 511 242 565 91 548Q35 505 49 410Z', '#d6e2bf'],
  ['M371 338Q430 291 510 329L554 401 532 530 422 572 338 511 343 404Z', '#d6e1bf'],
  ['M400 373Q457 345 489 386Q523 420 495 458Q455 487 407 458Q374 423 400 373Z', '#c4dbcf'],
  ['M420 395Q445 381 465 403Q486 423 464 439Q434 450 418 429Z', '#d5e4c6'],
  ['M499 741 713 712 826 800 809 970 622 1035 460 928Z', '#dae3c8'],
  ['M-20 775 280 720 371 861 307 1059-10 1032Z', '#d7e1c3'],
  ['M2 806 251 756 328 872 278 1020 3 995Z', 'url(#field-lines)'],
  ['M927-90Q1042 86 988 235T1003 493T1103 733T1064 1100L1177 1110Q1236 899 1171 725T1095 500T1077 235T1031-90Z', '#c8dcd8'],
];
for (const [d, fill] of landShapes) element('path', { d, fill }, land);
element('path', { d: 'M972-80Q1090 81 1034 235T1049 493T1148 733T1111 1100', stroke: '#e0ece5', 'stroke-width': 3, fill: 'none', opacity: .6 }, land);

// 固定种子，让地图楼块在刷新和测试时保持一致。
let seed = 68;
function random() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
for (let row = 0; row < 14; row++) {
  for (let col = 0; col < 15; col++) {
    const x = 100 + col * 58 + random() * 19;
    const y = 155 + row * 51 + random() * 16;
    if (x > 930 || (x > 340 && x < 545 && y > 325 && y < 560) || (x < 270 && y > 380 && y < 560) || (y > 745 && x > 500 && x < 825) || random() > .88) continue;
    element('rect', { x, y, width: 15 + random() * 25, height: 12 + random() * 18, rx: 2, fill: row % 3 === 0 ? '#dce1d0' : '#e0e3d3', transform: `rotate(${col % 3 === 0 ? -8 : 0} ${x} ${y})` }, buildings);
  }
}

const mainRoads = [
  'M-80 348C199 322 273 285 482 285S775 324 1280 256',
  'M-60 667C190 617 350 649 557 635S894 598 1300 617',
  'M258-100C258 115 302 250 302 447S286 757 376 1100',
  'M737-100C728 160 670 232 680 459S716 778 817 1110',
  'M-90 1040C79 909 139 806 327 727S560 560 733 462S976 365 1260 372',
];
const secondaryRoads = [
  'M-50 164 270 182 468 204 765 174 1005 173',
  'M-40 493 279 481 548 489 701 509 1032 485',
  'M78 1100 119 843 157 633 159 361 173 134-5-68',
  'M503-50 484 195 558 291 573 489 558 633 620 880 641 1100',
  'M897-40 857 173 865 305 900 505 928 750 924 1080',
  'M279 842 577 805 764 835 1134 808',
  'M341 427 370 365 482 344 540 410 523 523 425 554 350 505Z',
];
for (const d of secondaryRoads) {
  element('path', { d, fill: 'none', stroke: '#dce1cf', 'stroke-width': 15, 'stroke-linejoin': 'round' }, roads);
  element('path', { d, fill: 'none', stroke: '#f6f7ee', 'stroke-width': 11, 'stroke-linejoin': 'round' }, roads);
}
for (const d of mainRoads) {
  element('path', { d, fill: 'none', stroke: '#dbe0cc', 'stroke-width': 24, 'stroke-linejoin': 'round' }, roads);
  element('path', { d, fill: 'none', stroke: '#fafaf2', 'stroke-width': 19, 'stroke-linejoin': 'round' }, roads);
  element('path', { d, fill: 'none', stroke: '#ecebd7', 'stroke-width': 2, 'stroke-linejoin': 'round' }, roads);
}
// 桥梁和步道。
element('path', { d: 'M975 284 1078 273M1025 611 1134 613', fill: 'none', stroke: '#f7f8ee', 'stroke-width': 18 }, roads);
element('path', { d: 'M943-40Q1043 105 982 252T1008 528T1103 790T1056 1080', fill: 'none', stroke: '#f1f3e3', 'stroke-width': 5, 'stroke-dasharray': '6 3' }, roads);

function label(text, x, y, className = 'map-label', rotate = 0) {
  const node = element('text', { x, y, class: className, 'text-anchor': 'middle', transform: `rotate(${rotate} ${x} ${y})` }, labels);
  node.textContent = text;
}
label('青 禾 公 园', 439, 413);
label('湖畔步道', 440, 451, 'road-label');
label('小城文化广场', 592, 575);
label('河畔绿道', 922, 720, 'road-label', 75);
label('清 河', 1070, 512, 'map-label', 75);
label('南山运动公园', 663, 887);
label('邻 里 花 园', 158, 463);
label('向 阳 路', 480, 284, 'road-label');
label('小 城 大 道', 462, 643, 'road-label', -2);
label('青 禾 路', 302, 583, 'road-label', 90);
label('滨 河 路', 886, 449, 'road-label', 80);
label('桂 花 巷', 526, 194, 'road-label', -3);
label('书香里', 470, 739);
label('城南街区', 868, 925);

const cells = [];
const side = 29;
const cellWidth = Math.sqrt(3) * side;
const initialTeams = {
  green: [[2,2],[2,3],[2,4],[3,1],[3,2],[3,3],[3,4],[4,1],[4,2],[4,3],[4,4],[5,1],[5,2],[5,3],[5,4],[6,2],[6,3],[6,4]],
  orange: [[0,8],[0,9],[0,10],[1,7],[1,8],[1,9],[1,10],[2,7],[2,8],[2,9],[2,10],[3,7],[3,8],[3,9],[3,10],[4,7],[4,8],[4,9],[5,8],[5,9],[5,10]],
  purple: [[8,8],[8,9],[9,7],[9,8],[9,9],[10,8]],
};
function hexPoints(x, y) {
  return Array.from({ length: 6 }, (_, index) => {
    const angle = (60 * index - 30) * Math.PI / 180;
    return `${x + (side - 1) * Math.cos(angle)},${y + (side - 1) * Math.sin(angle)}`;
  }).join(' ');
}
for (let row = 0; row < 12; row++) {
  for (let col = 0; col < 13; col++) {
    const x = 300 + col * cellWidth + (row % 2) * cellWidth / 2;
    const y = 270 + row * side * 1.5;
    if ((row === 0 && col < 3) || (row > 9 && col < 2) || (row > 9 && col > 10) || (row === 11 && col > 8)) continue;
    const owner = Object.entries(initialTeams).find(([, list]) => list.some(([r, c]) => r === row && c === col))?.[0] || null;
    const node = element('polygon', { points: hexPoints(x, y), 'data-cell': `${row}-${col}`, class: 'territory-cell', 'stroke-width': 1.2 }, territoryLayer);
    const title = element('title', {}, node);
    const cell = { row, col, x, y, node, title, owner };
    cells.push(cell);
    node.addEventListener('click', () => {
      if (!state.drawing && !pointerMoved) showCell(cell);
    });
  }
}

function paintCells() {
  for (const cell of cells) {
    const team = teams[cell.owner];
    cell.node.setAttribute('fill', team ? team.fill : '#fafbf4');
    cell.node.setAttribute('fill-opacity', team ? '.65' : '.05');
    cell.node.setAttribute('stroke', team ? team.stroke : '#aebd97');
    cell.node.setAttribute('stroke-opacity', team ? '.61' : '.23');
    cell.node.style.opacity = state.filter === 'all' || cell.owner === state.filter ? '1' : '.12';
    cell.title.textContent = `${cell.row + 1}-${cell.col + 1}号格 · ${team ? team.name : '暂未占领'}（演示）`;
  }
  territoryLayer.style.display = state.grid ? '' : 'none';
  markerLayer.style.display = state.grid ? '' : 'none';
  updateStats();
}

function addTeamMarker(teamId, x, y) {
  const team = teams[teamId];
  const group = element('g', { class: 'territory-label', 'data-marker': teamId }, markerLayer);
  element('circle', { cx: x, cy: y, r: 24, fill: '#ffffffee', filter: 'url(#label-shadow)' }, group);
  element('path', { d: `M${x - 10} ${y - 14}h20v17l-10 9-10-9Z`, fill: team.stroke }, group);
  element('path', { d: `M${x - 4} ${y + 5}v-13c5-4 7 4 12 0v8c-5 4-7-4-12 0`, fill: 'none', stroke: '#fff', 'stroke-width': 1.4 }, group);
  element('rect', { x: x - 56, y: y + 32, width: 112, height: 31, rx: 8, fill: '#fffffff0', filter: 'url(#label-shadow)' }, group);
  const text = element('text', { x, y: y + 52, fill: team.ink, 'font-size': 12, 'font-weight': 600, 'text-anchor': 'middle', 'letter-spacing': 1 }, group);
  text.textContent = team.name;
}
addTeamMarker('green', 445, 455);
addTeamMarker('orange', 741, 356);
addTeamMarker('purple', 726, 676);

function counts() {
  return Object.keys(teams).map(id => ({ id, ...teams[id], count: cells.filter(cell => cell.owner === id).length })).sort((a, b) => b.count - a.count);
}

function updateStats() {
  const ranking = counts();
  const own = ranking.find(team => team.id === 'green');
  const total = ranking.reduce((sum, team) => sum + team.count, 0);
  $('#own-cells').textContent = own.count;
  $('#own-share').innerHTML = `${Math.round(own.count / Math.max(total, 1) * 100)}<span>%</span>`;
  $('#own-rank').textContent = String(ranking.findIndex(team => team.id === 'green') + 1).padStart(2, '0');
}

function toast(message) {
  clearTimeout(toastTimeout);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimeout = setTimeout(() => { $('#toast').hidden = true; }, 4300);
}

function showDialog(content, eyebrow = 'ZHANGPU KING / 漳浦之王') {
  $('#dialog-eyebrow').textContent = eyebrow;
  $('#dialog-content').innerHTML = content;
  if (!dialog.open) dialog.showModal();
}

function showRules() {
  showDialog(`<h2 id="dialog-title">把路走成圈，<br/>把小城变成主场。</h2><p>共享一张地图，周日晚统一结算。一次圈地结束，队伍的领地争夺仍然继续。</p><div class="rule-list"><div class="rule-item"><span class="rule-number">01</span><div><h3>随时开始，选好出发点</h3><p>当前版本通过点击示意地图落点体验，不读取 GPS。</p></div></div><div class="rule-item"><span class="rule-number">02</span><div><h3>绕回起点，才有圈内领地</h3><p>演示规则：回到起点 40 米内，路线不交叉、范围足够，圈内格子才归青队。未闭合不占地、不保存路线。</p></div></div><div class="rule-item"><span class="rule-number">03</span><div><h3>对手也能来挑战</h3><p>本原型用“新闭环覆盖格子”演示归属变化；正式争夺、区域限制与结算规则仍待你确认。</p></div></div></div><p class="dialog-note">原型中的距离、面积、队伍和地图均为示例。后续真实玩法需要另做定位校验、安全区域及服务端判定。</p>`);
}

function showRank() {
  const total = counts().reduce((sum, team) => sum + team.count, 0);
  const rows = counts().map((team, index) => `<div class="ranking-row${team.id === 'green' ? ' own' : ''}"><span class="position">${String(index + 1).padStart(2, '0')}</span><span class="legend-dot ${team.id}"></span><div>${team.name}<span class="rank-share">已占领地份额 ${Math.round(team.count / total * 100)}%${team.id === 'green' ? ' · 你的演示队伍' : ''}</span></div><strong>${team.count}<span>格</span></strong></div>`).join('');
  showDialog(`<h2 id="dialog-title">本周，谁的小城？</h2><p>演示队伍榜 · 周日晚结算领地数量</p>${rows}<p class="dialog-note">这里展示本机示例数据，没有真实玩家和线上赛季。刷新页面会恢复初始演示领地。</p>`, 'WEEKLY RANKING / 周榜演示');
}

function showSettings() {
  showDialog(`<h2 id="dialog-title">让地图回到你的县城</h2><p>第一步已经能看、能拖、能试圈地。下一步需要确定县城，以及真实地图的接入信息。</p><div class="setting-card"><strong>目前：${state.real ? '高德真实底图预览' : '离线示意地图'}</strong>${state.real ? '真实底图上没有投放虚构领地；闭环玩法请切回示意模式体验。' : '地图、队名和格子均为示例，尚未接入实际定位、账户和线上领地。'}</div><div class="rule-list"><div class="rule-item"><span class="rule-number">01</span><div><h3>确定县城和第一片试点区域</h3><p>你提供县城名后，就能把地图中心和展示区域设置好。</p></div></div><div class="rule-item"><span class="rule-number">02</span><div><h3>接入你自己的高德地图账号</h3><p>申请 Web 端 JS API Key，并由自己的服务器代理保管安全密钥。配置入口：<code>public/map-config.js</code>。</p></div></div></div><div class="setting-actions"><button class="primary-button" id="switch-mode">${state.real ? '返回示意地图' : '检查真实地图配置'}</button><button class="secondary-button" id="reset-demo">重置演示领地</button></div><p class="dialog-note">无需先买服务器。这个原型直接在本机运行；安全密钥和账号密码不要发到聊天或写进网页。</p>`);
  $('#switch-mode').addEventListener('click', () => {
    dialog.close();
    if (state.real) return showDemoMap();
    activateRealMap();
  });
  $('#reset-demo').addEventListener('click', () => {
    clearRoute();
    for (const cell of cells) cell.owner = Object.entries(initialTeams).find(([, list]) => list.some(([r, c]) => r === cell.row && c === cell.col))?.[0] || null;
    setFilter('all');
    paintCells();
    dialog.close();
    if (state.real) showDemoMap();
    toast('已恢复初始演示领地。');
  });
}

function showCell(cell) {
  const team = teams[cell.owner];
  showDialog(`<h2 id="dialog-title">${team ? team.name + '的领地' : '这一格，还在等你'}</h2><p>示意区块 ${cell.row + 1}-${cell.col + 1} · ${team ? '已占领' : '暂未占领'}</p><div class="territory-detail"><div><strong>${team ? team.short : '空白'}</strong>当前归属</div><div><strong>01</strong>示意格子</div></div><p>点击“体验闭环圈地”，围住这个格子的中心，就能看到它变为青队领地。</p><button id="cell-start" class="primary-button">去试试圈地<svg class="icon small"><use href="#i-arrow"/></svg></button><p class="dialog-note">格子是示意图上的游戏单位，不代表真实土地所有权，也不代表可以进入私人或受限区域。</p>`, 'TERRITORY / 领地详情');
  $('#cell-start').addEventListener('click', () => { dialog.close(); startRoute(); });
}

function setFilter(filter) {
  state.filter = filter;
  document.querySelectorAll('[data-team]').forEach(button => {
    const selected = button.dataset.team === filter;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  for (const marker of markerLayer.children) marker.style.opacity = filter === 'all' || marker.dataset.marker === filter ? '1' : '.15';
  paintCells();
}

function transformMap() {
  world.setAttribute('transform', `translate(${600 + state.pan.x} ${500 + state.pan.y}) scale(${state.zoom}) translate(-600 -500)`);
}

function zoomMap(delta) {
  if (state.real) {
    state.map?.setZoom(state.map.getZoom() + delta * 4);
    return;
  }
  state.zoom = Math.max(.8, Math.min(2.4, state.zoom + delta));
  transformMap();
}

function resetView() {
  if (state.real) { state.map?.setZoomAndCenter(config.zoom || 14, config.center); return; }
  state.zoom = 1;
  state.pan = { x: 0, y: 0 };
  transformMap();
}

function formatDistance(units) {
  const meters = Math.round(units * DEMO_METERS_PER_UNIT);
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${meters} m`;
}

function renderRoute() {
  routeLayer.replaceChildren();
  const points = state.points;
  $('#route-length').textContent = formatDistance(routeLength(points));
  $('#route-gap').textContent = points.length > 1 ? formatDistance(distance(points[0], points.at(-1))) : '—';
  $('#undo-point').disabled = !points.length;
  if (!points.length) {
    $('#route-instruction').textContent = '点击地图选一个起点，再依次点出你的路线。';
    return;
  }
  const origin = points[0];
  const closed = points.length >= 4 && distance(origin, points.at(-1)) * DEMO_METERS_PER_UNIT <= CLOSE_DISTANCE_METERS;
  $('#route-instruction').textContent = closed ? '已回到起点附近！点“完成圈地”验证圈内格子。' : `已选 ${points.length} 个路线点。绕一圈后回到起点虚线范围内。`;
  if (closed) element('polygon', { points: points.map(point => `${point.x},${point.y}`).join(' '), class: 'route-fill' }, routeLayer);
  element('circle', { cx: origin.x, cy: origin.y, r: CLOSE_DISTANCE_METERS / DEMO_METERS_PER_UNIT, class: 'route-origin-zone' }, routeLayer);
  element('polyline', { points: points.map(point => `${point.x},${point.y}`).join(' '), class: 'route-line' }, routeLayer);
  points.forEach((point, index) => {
    element('circle', { cx: point.x, cy: point.y, r: index === 0 ? 7 : 4, class: 'route-point' }, routeLayer);
  });
  const text = element('text', { x: origin.x, y: origin.y - 32, 'text-anchor': 'middle', fill: '#365936', 'font-size': 12, 'font-weight': 600, stroke: '#f7faed', 'stroke-width': 4, 'paint-order': 'stroke' }, routeLayer);
  text.textContent = '起点';
}

function startRoute() {
  if (state.real) {
    toast('真实底图尚未接入轨迹采集。已切回示意地图体验。');
    showDemoMap();
  }
  if (state.drawing) { toast('正在圈地：继续点选路线，或点击“完成圈地”。'); return; }
  state.drawing = true;
  state.points = [];
  setFilter('all');
  state.grid = true;
  $('#toggle-grid').setAttribute('aria-pressed', 'true');
  paintCells();
  $('#route-bar').hidden = false;
  svg.classList.add('drawing');
  $('#mobile-start').innerHTML = '<svg class="icon"><use href="#i-check"/></svg>完成本次圈地<svg class="icon small"><use href="#i-arrow"/></svg>';
  $('#start-demo').querySelector('span').textContent = '正在体验圈地…';
  renderRoute();
}

function clearRoute() {
  state.drawing = false;
  state.points = [];
  routeLayer.replaceChildren();
  $('#route-bar').hidden = true;
  svg.classList.remove('drawing');
  $('#mobile-start').innerHTML = '<svg class="icon"><use href="#i-flag"/></svg>体验闭环圈地<svg class="icon small"><use href="#i-arrow"/></svg>';
  $('#start-demo').querySelector('span').textContent = '体验闭环圈地';
}

function finishRoute() {
  if (!state.drawing) return;
  const validation = validateRoute(state.points);
  if (!validation.valid) {
    clearRoute();
    toast(validation.reason);
    return;
  }
  const covered = cells.filter(cell => pointInPolygon(cell, validation.polygon));
  const gained = covered.filter(cell => cell.owner !== 'green').length;
  if (!covered.length) {
    clearRoute();
    toast('闭环成功，但没有圈住可占领格子的中心。试着扩大范围，本次路线未保存。');
    return;
  }
  for (const cell of covered) cell.owner = 'green';
  clearRoute();
  paintCells();
  showDialog(`<div class="success-symbol"><svg class="icon"><use href="#i-check"/></svg></div><h2 id="dialog-title">这片小城，染上你的颜色。</h2><p>闭环验证通过，路线已清除。地图只保留本次演示产生的队伍领地结果。</p><div class="territory-detail"><div><strong>+${gained}</strong>新增领地格数</div><div><strong>${covered.length}</strong>闭环覆盖格数</div></div><button class="primary-button" id="success-close">回地图看看<svg class="icon small"><use href="#i-arrow"/></svg></button><p class="dialog-note">只改变当前页面中的演示数据，刷新即重置，没有同步给其他玩家。</p>`, 'LOOP COMPLETED / 闭环成功');
  $('#success-close').addEventListener('click', () => dialog.close());
}

function sampleRoute() {
  // 一条不穿过自己的示意闭环，便于手机用户直接体验。
  resetView();
  state.points = [{ x: 520, y: 405 }, { x: 665, y: 405 }, { x: 665, y: 555 }, { x: 520, y: 555 }, { x: 520, y: 405 }];
  renderRoute();
  toast('示例闭环已画好，点击“完成圈地”查看结果。');
}

let pointerStart = null;
let pointerMoved = false;
svg.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  const matrix = svg.getScreenCTM();
  pointerStart = { x: event.clientX, y: event.clientY, pan: { ...state.pan }, factor: matrix.a, pointerId: event.pointerId };
  pointerMoved = false;
  svg.setPointerCapture(event.pointerId);
});
svg.addEventListener('pointermove', event => {
  if (!pointerStart || event.pointerId !== pointerStart.pointerId) return;
  const dx = event.clientX - pointerStart.x;
  const dy = event.clientY - pointerStart.y;
  if (Math.hypot(dx, dy) > 7) pointerMoved = true;
  if (!state.drawing && pointerMoved) {
    state.pan.x = Math.max(-800, Math.min(800, pointerStart.pan.x + dx / pointerStart.factor));
    state.pan.y = Math.max(-700, Math.min(700, pointerStart.pan.y + dy / pointerStart.factor));
    transformMap();
  }
});
svg.addEventListener('pointerup', event => {
  if (!pointerStart || event.pointerId !== pointerStart.pointerId) return;
  const wasDrawing = state.drawing;
  if (!pointerMoved && wasDrawing) {
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const transformed = point.matrixTransform(world.getScreenCTM().inverse());
    if (transformed.x < 210 || transformed.x > 1025 || transformed.y < 210 || transformed.y > 850) {
      toast('先在中间的领地网格附近试着围一圈。');
    } else {
      const previous = state.points.at(-1);
      if (!previous || distance(previous, transformed) >= 5) {
        if (state.points.length >= 100) toast('演示最多支持 100 个路线点，可以先完成或退出。');
        else state.points.push({ x: transformed.x, y: transformed.y });
      }
      renderRoute();
    }
  } else if (!pointerMoved && !wasDrawing) {
    // 指针捕获会把 click 重定向到 SVG，用原始屏幕位置做格子命中。
    const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest?.('[data-cell]');
    const cell = hit && cells.find(item => `${item.row}-${item.col}` === hit.dataset.cell);
    if (cell) showCell(cell);
  }
  pointerStart = null;
});
svg.addEventListener('pointercancel', () => { pointerStart = null; });
svg.addEventListener('wheel', event => { event.preventDefault(); zoomMap(event.deltaY < 0 ? .12 : -.12); }, { passive: false });

async function activateRealMap() {
  if (!config.amapKey || !config.securityProxy || !Array.isArray(config.center) || config.center.length !== 2 || !config.center.every(Number.isFinite) || config.center[0] < -180 || config.center[0] > 180 || config.center[1] < -90 || config.center[1] > 90) {
    toast('还未配置县城坐标、地图 Key 和安全代理，目前继续展示示意地图。');
    return;
  }
  let proxy;
  try { proxy = new URL(config.securityProxy); } catch { toast('请填写有效的地图安全代理地址。'); return; }
  if ((!['https:', 'http:'].includes(proxy.protocol)) || !proxy.pathname.endsWith('/_AMapService') || (proxy.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(proxy.hostname))) {
    toast('安全代理需使用 HTTPS，并以 /_AMapService 结尾。');
    return;
  }
  clearRoute();
  toast('正在加载高德真实底图…');
  try {
    if (!window.AMap) {
      window._AMapSecurityConfig = { serviceHost: config.securityProxy };
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(config.amapKey)}`;
        script.onload = () => { clearTimeout(realMapTimeout); window.AMap ? resolve() : reject(new Error('SDK did not initialize')); };
        script.onerror = () => { clearTimeout(realMapTimeout); script.remove(); reject(new Error('Map SDK load failed')); };
        realMapTimeout = setTimeout(() => { script.remove(); reject(new Error('Map SDK timeout')); }, 12000);
        document.head.appendChild(script);
      });
    }
    $('#real-map').hidden = false;
    svg.style.display = 'none';
    if (!state.map) state.map = new window.AMap.Map('real-map', { zoom: config.zoom || 14, center: config.center, viewMode: '2D', resizeEnable: true });
    else state.map.resize();
    state.real = true;
    $('#provider-label').textContent = '真实底图预览';
    $('#place-name').textContent = config.placeName || '县城地图';
    $('#map-disclaimer').textContent = '真实底图预览 · 圈地功能未接入';
    $('#map-scale').hidden = true;
    $('.legend').hidden = true;
    $('#toggle-grid').hidden = true;
    $('#map-message strong').textContent = '县城底图已接入，圈地功能待开发。';
    $('#map-message div>span').textContent = '未读取定位，未向真实地图投放演示领地。';
    toast('当前仅预览真实底图，圈地体验仍使用示意模式。');
  } catch (error) {
    console.warn('真实地图加载失败：', error.message);
    showDemoMap();
    toast('真实地图未能加载。已保留可用的示意地图，请检查地图账号、代理和网络。');
  }
}

function showDemoMap() {
  state.real = false;
  $('#real-map').hidden = true;
  svg.style.display = '';
  $('#provider-label').textContent = '示意地图';
  $('#place-name').textContent = '小城试验场';
  $('#map-disclaimer').textContent = '原创示意图 · 非真实地理位置';
  $('#map-scale').hidden = false;
  $('.legend').hidden = false;
  $('#toggle-grid').hidden = false;
  $('#map-message strong').textContent = '走成一个圈，才算你的地盘。';
  $('#map-message div>span').textContent = '未闭合不占地、不保存路线；这里是玩法演示。';
}

document.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', () => {
  const action = button.dataset.action;
  if (action === 'rules') showRules();
  if (action === 'rank') showRank();
  if (action === 'settings') showSettings();
  if (action === 'map') { if (dialog.open) dialog.close(); resetView(); }
}));
document.querySelectorAll('[data-team]').forEach(button => button.addEventListener('click', () => setFilter(button.dataset.team)));
$('#close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});
$('#zoom-in').addEventListener('click', () => zoomMap(.2));
$('#zoom-out').addEventListener('click', () => zoomMap(-.2));
$('#reset-view').addEventListener('click', resetView);
$('#toggle-grid').addEventListener('click', () => {
  state.grid = !state.grid;
  $('#toggle-grid').setAttribute('aria-pressed', String(state.grid));
  paintCells();
});
$('#start-demo').addEventListener('click', startRoute);
$('#mobile-start').addEventListener('click', () => state.drawing ? finishRoute() : startRoute());
$('#finish-route').addEventListener('click', finishRoute);
$('#cancel-route').addEventListener('click', () => { clearRoute(); toast('已退出圈地，本次路线未保存。'); });
$('#undo-point').addEventListener('click', () => { state.points.pop(); renderRoute(); });
$('#sample-route').addEventListener('click', sampleRoute);
window.addEventListener('pagehide', clearRoute);

paintCells();
transformMap();
if (config.amapKey && config.securityProxy && config.center) activateRealMap();
