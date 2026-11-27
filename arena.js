import { distance } from './geometry.js';
import { createTownMap, PAPER_MAP, BUILDING_STYLES } from './map-3d.js';
import { attachLocationControl } from './location.js';
import { STATIC_PREVIEW } from './site-runtime.js';
import { CELL_AREA_M2, CELL_SIDE_METERS, PLAY_AREA, createDemoTerritories, rectangleCorners, metersToPlane, planeToMeters, territoryDisplayEdges, validateTownRoute, townClosureDistance } from './territory-grid.js';

const $ = selector => document.querySelector(selector);
const svg = $('#arena-map');
const dialog = $('#arena-dialog');
const NS = 'http://www.w3.org/2000/svg';
const teams = {
  violet: { name: '紫电小队', short: '紫电', color: '#cbb7f8', dark: '#9276bf', glyph: '↗', anchor: { x: 468, y: 393 } },
  lime: { name: '青芒小队', short: '青芒', color: '#bfebd2', dark: '#619e83', glyph: '✳', anchor: { x: 333, y: 571 } },
  orange: { name: '橙浪小队', short: '橙浪', color: '#ffd0b6', dark: '#c08564', glyph: '≈', anchor: { x: 665, y: 585 } },
};
const DEFAULT_SVG_ZOOM = 1.25;
const state = { filter: 'all', grid: true, zoom: DEFAULT_SVG_ZOOM, pan: { x: 0, y: 0 }, drawing: false, points: [], initialized: false, updateIndex: 0 };
let territory = createDemoTerritories();
let revision = -1, mine = null, session = '', submitting = false;
let sharedPlots = [];
const sampleMoves = [];
const invitation = new URL(location.href).hash.match(/^#invite=([\w-]{32})$/)?.[1];
try { session = localStorage.getItem('quanye-arena-session') || ''; } catch {}
const currentTeam = () => mine?.id || 'violet';
let svgTerritoryRevision = -1;
let svgEdgeFilter;
const number = value => new Intl.NumberFormat('zh-CN').format(value);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[character]));
const area = count => number(count * CELL_AREA_M2);
const compactArea = count => count*CELL_AREA_M2>=1000000?`${(count*CELL_AREA_M2/1000000).toFixed(2)} km²`:`${number(count*CELL_AREA_M2)}㎡`;
const events = [
  { team: 'lime', text: '青芒小队 · 西湖公园片区', place: '西湖公园片区', at: '示例' },
  { team: 'orange', text: '橙浪小队 · 龙湖大道片区', place: '龙湖大道片区', at: '示例' },
  { team: 'violet', text: '紫电小队 · 镇区北侧', place: '镇区北侧', at: '示例' },
];
let world, tileLayer, edgeLayer, routeLayer, markerLayer, toastTimer;
let townMap;
if (!STATIC_PREVIEW) {
  const shopLink=document.createElement('a');shopLink.className='shop-manager-link';shopLink.href='./shops.html';shopLink.innerHTML='自定义店铺 <span>管理店名 ↗</span>';$('.sidebar-cta').appendChild(shopLink);
} else {
  const note=document.createElement('p');note.className='static-preview-note';
  note.textContent='户外定位测试版 · 点击右侧准星查看实时位置；圈地为点选演示。';
  $('.map-bottom').prepend(note);
}
const mapContainer=document.createElement('div');mapContainer.id='town-webgl';mapContainer.hidden=true;$('.map-stage').prepend(mapContainer);
const locationButton=document.createElement('button');
locationButton.id='locate-me';locationButton.type='button';locationButton.setAttribute('aria-label','定位到我');locationButton.setAttribute('aria-pressed','false');
locationButton.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/></svg>';
$('.map-controls').insertBefore(locationButton,$('#arena-reset'));
const locationStatus=document.createElement('p');locationStatus.id='location-status';locationStatus.hidden=true;locationStatus.setAttribute('role','status');
$('.map-bottom').prepend(locationStatus);
attachLocationControl({button:locationButton,status:locationStatus,getMap:()=>townMap});
const buildingKey = document.createElement('aside');
buildingKey.className = 'street-building-key';
buildingKey.setAttribute('aria-label', '3D 街区楼体图例');
buildingKey.innerHTML = `<strong>绥安 · 3D 街区</strong><ul>${Object.values(BUILDING_STYLES).map(({ label, color }) => `<li><i style="--building-swatch:${color}" aria-hidden="true"></i>${label}</li>`).join('')}</ul><small>部分楼体和高度为示意</small>`;
$('.team-filters').after(buildingKey);
async function arenaRequest(path, method = 'GET', data, key = session) {
  if (STATIC_PREVIEW) throw new Error('定位测试版暂不提供在线组队。');
  const headers = key ? { 'X-Arena-Session': key } : {};
  if (data) headers['Content-Type'] = 'application/json';
  const response = await fetch(`/api/arena/${path}`, { method, headers, body: data ? JSON.stringify(data) : undefined });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error && response.status !== 401 ? result.error : '组队服务暂不可用，请刷新后重试。');
  return result;
}

function rebuildTerritory() {
  territory = createDemoTerritories();
  for (const move of sampleMoves) {
    if (move.polygon) territory.claimPolygon(move.polygon, move.owner);
    else territory.claimSpan(move.row, move.col, move.col + 2, move.owner);
  }
  for (const plot of sharedPlots) territory.claimPolygon(validateTownRoute(plot.points).polygon, plot.owner, plot.id);
  svgTerritoryRevision = -1;
}

async function refreshArena() {
  if (STATIC_PREVIEW) return;
  const key = session;
  const next = await arenaRequest(`state?revision=${revision}`, 'GET', null, key);
  if (key !== session || !Number.isInteger(next.revision) || next.revision < revision) return;
  const membershipChanged = JSON.stringify(mine) !== JSON.stringify(next.mine);
  mine = next.mine;
  if (next.teams && next.revision !== revision) {
    for (const team of next.teams) {
      const color = `hsl(${(190 + team.colorIndex * 137.5) % 360}, 84%, 72%)`;
      teams[team.id] = { name: team.name, short: [...team.name].slice(0, 4).join(''), color, dark: `hsl(${(190 + team.colorIndex * 137.5) % 360}, 45%, 43%)`, glyph: '◆' };
    }
    sharedPlots = next.plots;
    rebuildTerritory();
  } else if (membershipChanged && mine && sampleMoves.length) {
    sampleMoves.length = 0;
    rebuildTerritory();
  } else if (!membershipChanged && next.revision === revision) return;
  revision = next.revision;
  if (state.initialized) paint();
  const members = $('#team-roster');
  if (members && mine) {
    members.textContent = `${mine.members.join(' ＋ ')} · ${mine.members.length}/2`;
    if (mine.members.length === 2 && $('#team-invite-box')) $('#team-invite-box').hidden = true;
    updateTeamPlots();
  }
}

function el(tag, attrs = {}, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent?.appendChild(node);
  return node;
}
function textLabel(text, x, y, className = 'map-label', rotation = 0, parent = world) {
  const node = el('text', { x, y, class: className, transform: `rotate(${rotation} ${x} ${y})`, 'text-anchor': 'middle' }, parent);
  node.textContent = text;
}
function pathString(points) { return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' '); }
function hexPoints(x, y) {
  return Array.from({ length: 6 }, (_, index) => {
    const angle = (60 * index - 30) * Math.PI / 180;
    return `${x + 29.4 * Math.cos(angle)},${y + 29.4 * Math.sin(angle)}`;
  }).join(' ');
}

async function buildMap() {
  try {
    const response = await fetch(new URL('./assets/suian-arena-map.json',import.meta.url));
    if (!response.ok) throw new Error(`Map data: ${response.status}`);
    const data = await response.json();
    const { left, top, right, bottom } = PLAY_AREA;
    svg.innerHTML = `<defs><filter id="marker-shadow"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#423455" flood-opacity=".2"/></filter><clipPath id="arena-extent"><rect x="${left}" y="${top}" width="${right-left}" height="${bottom-top}"/></clipPath></defs>`;
    world = el('g', { id: 'arena-world' }, svg);
    el('rect', { x: -1500, y: -1500, width: 4000, height: 4000, fill: PAPER_MAP.ground }, world);
    const geography = el('g', { 'clip-path': 'url(#arena-extent)' }, world);
    for (const feature of data.features.filter(f => f.park || f.water)) el('path', { d: pathString(feature.points) + 'Z', fill: feature.park ? PAPER_MAP.park : PAPER_MAP.water }, geography);
    for (const feature of data.features.filter(f => f.waterway)) el('path', { d: pathString(feature.points), stroke: PAPER_MAP.water, 'stroke-width': feature.waterway === 'river' ? 29 : 4, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, geography);
    const widths = { motorway: 8, trunk: 8, primary: 5, secondary: 4, tertiary: 2.8, residential: 1.4, service: .8, unclassified: 1.4, footway: .7, path: .5 };
    for (const feature of data.features.filter(f => f.road && widths[f.road])) {
      const major = ['motorway', 'trunk', 'primary', 'secondary'].includes(feature.road);
      el('path', { d: pathString(feature.points), stroke: major ? PAPER_MAP.highway : PAPER_MAP.street, 'stroke-opacity': major ? '.78' : '.35', 'stroke-width': widths[feature.road], fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, geography);
    }
    tileLayer = el('g', { id: 'arena-territories' }, world);
    edgeLayer = el('g', { 'pointer-events': 'none' }, world);
    el('rect', {x:left,y:top,width:right-left,height:bottom-top,fill:'none',stroke:'#317c59','stroke-width':2,'vector-effect':'non-scaling-stroke','pointer-events':'none'}, world);
    svg.dataset.cellAreaM2 = String(CELL_AREA_M2);
    svg.dataset.cellSideMeters = String(CELL_SIDE_METERS);
    markerLayer = el('g', { id: 'arena-markers' }, world);
    for (const [id, team] of Object.entries(teams)) if (team.anchor) addTeamMarker(id, team.anchor.x, team.anchor.y);
    const labels = el('g', {}, world);
    textLabel('西湖公园', 308, 538, 'map-label', 0, labels);
    textLabel('漳浦文庙', 468, 618, 'map-label', 0, labels);
    textLabel('绥安镇', 527, 510, 'map-label', 0, labels);
    textLabel('金浦大道', 398, 304, 'road-label', -82, labels);
    textLabel('龙 湖 大 道', 650, 662, 'road-label', 10, labels);
    textLabel('鹿 溪', 172, 756, 'road-label', 40, labels);
    textLabel('江滨公园', 386, 803, 'road-label', 0, labels);
    routeLayer = el('g', { id: 'arena-route' }, world);
    state.initialized = true;
    paint();
    renderTransform();
    if(new URLSearchParams(location.search).get('renderer') !== '2d') initialize3D();
  } catch (error) {
    $('#map-error').hidden = false;
    console.error('地图未载入', error.message);
  }
}

function addTeamMarker(id, x, y) {
  const team = teams[id];
  const marker = el('g', { class: 'territory-marker', 'data-marker': id }, markerLayer);
  el('polygon', { points: hexPoints(x, y), fill: team.color, stroke: '#fffdf9', 'stroke-width': 4, filter: 'url(#marker-shadow)' }, marker);
  const symbol = el('text', { x, y: y + 10, fill: '#372754', 'font-size': 30, 'text-anchor': 'middle', 'font-weight': 700 }, marker);
  symbol.textContent = team.glyph;
  const label = `${team.short}主场`;
  const labelWidth = Math.max(86, Math.min(160, label.length * 11 + 22));
  el('rect', { x: x - labelWidth / 2, y: y + 39, width: labelWidth, height: 25, fill: '#fffdf9', stroke: team.dark, 'stroke-width': 1, rx: 8 }, marker);
  const name = el('text', { x, y: y + 56, fill: '#372754', 'font-size': 12, 'font-weight': 750, 'text-anchor': 'middle' }, marker);
  name.textContent = label;
}

function rankTeams() {
  const stats = territory.stats();
  return Object.keys(teams).map(id => ({ id, ...teams[id], count: stats[id]?.count || 0, areaM2: stats[id]?.areaM2 || 0 })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}
function rankingMarkup() {
  return rankTeams().map((team, i) => `<div class="ranking-row${team.id === currentTeam() ? ' own' : ''}"><span class="rank-number">${String(i + 1).padStart(2, '0')}</span><span class="team-dot ${team.id}" style="background:${team.color}"></span><span class="row-name">${escapeHtml(team.name)}${team.id === currentTeam() ? '<small>我的</small>' : ''}<span class="rank-cell-count">${number(team.count)} 格</span></span><strong class="row-count" title="${number(team.areaM2)}平方米">${compactArea(team.count)}</strong></div>`).join('');
}
function paint() {
  tileLayer.style.display = state.grid ? '' : 'none';
  edgeLayer.style.display = state.grid ? '' : 'none';
  markerLayer.style.display = state.grid ? '' : 'none';
  const territoryChanged = svgTerritoryRevision !== territory.revision;
  if(territoryChanged) {
    tileLayer.replaceChildren();
    const rectangles = territory.rectangles();
    for(const teamId of Object.keys(teams)) {
      const rects=rectangles.filter(rect=>rect.owner===teamId);
      const d=rects.map(rect=>pathString(rectangleCorners(rect).map(metersToPlane).map(p=>[p.x,p.y]))+'Z').join('');
      el('path',{d,fill:teams[teamId].color,'fill-opacity':'.79',class:'territory-region','data-owner':teamId,'data-display':'merged-4m2-cells'},tileLayer);
    }
    svgTerritoryRevision=territory.revision;
  }
  if (territoryChanged || svgEdgeFilter !== state.filter) {
    edgeLayer.replaceChildren();
    const paths = new Map();
    for (const edge of territoryDisplayEdges(territory, state.filter)) {
      const color = edge.owner ? teams[edge.owner].dark : PAPER_MAP.sharedEdge;
      const segment = pathString(edge.points.map(metersToPlane).map(({x,y}) => [x,y]));
      paths.set(color, (paths.get(color) || '') + segment);
    }
    for (const d of paths.values()) el('path', { d, fill:'none', stroke:'#fffdf9', 'stroke-width':5, 'vector-effect':'non-scaling-stroke' }, edgeLayer);
    for (const [color, d] of paths) el('path', { d, fill:'none', stroke:color, 'stroke-width':1.5, 'vector-effect':'non-scaling-stroke' }, edgeLayer);
    svgEdgeFilter = state.filter;
  }
  for(const region of tileLayer.children)region.style.display=state.filter==='all'||region.dataset.owner===state.filter?'':'none';
  for (const marker of markerLayer.querySelectorAll('[data-marker]')) {
    const id = marker.dataset.marker;
    const matches = state.filter === 'all' || state.filter === id;
    marker.style.display = matches && territory.cellAtPlane(teams[id].anchor)?.owner === id ? '' : 'none';
  }
  const anchors = territory.plotAnchors();
  const labels = sharedPlots.filter(plot => plot.name && anchors.has(plot.id) && (state.filter === 'all' || state.filter === plot.owner))
    .map(plot => ({ ...plot, anchor: anchors.get(plot.id), color: teams[plot.owner].color }));
  markerLayer.querySelectorAll('.plot-label-svg').forEach(node => node.remove());
  for (const plot of labels) {
    const marker = el('g', { class: 'plot-label-svg', 'data-plot': plot.id }, markerLayer);
    const { x, y } = plot.anchor;
    const width = [...plot.name].length * 15 + 12;
    el('rect', { x: x - width / 2, y: y - 12, width, height: 24, rx: 7, fill: '#fffdf9', stroke: plot.color }, marker);
    el('text', { x, y: y + 5, 'text-anchor': 'middle', fill: '#372754', 'font-size': 14 }, marker).textContent = plot.name;
  }
  const ranks = rankTeams();
  const myRank = ranks.findIndex(team => team.id === currentTeam());
  const own = ranks[myRank];
  const total = ranks.reduce((sum, team) => sum + team.count, 0);
  $('#squad-count').textContent = own.count;
  $('#squad-count').title = `${number(own.areaM2)} 平方米；每格 ${CELL_AREA_M2} 平方米`;
  $('#squad-count').hidden=true;
  let countDisplay=$('#squad-count-display');if(!countDisplay){countDisplay=document.createElement('strong');countDisplay.id='squad-count-display';$('#squad-count').after(countDisplay);}
  countDisplay.textContent=new Intl.NumberFormat('zh-CN',{notation:'compact',maximumFractionDigits:1}).format(own.count);
  countDisplay.title=number(own.count)+'格';
  $('.squad-bottom>span:first-child').textContent = `${number(own.areaM2)}㎡ · 每格4㎡`;
  $('#squad-rank').textContent = String(myRank + 1).padStart(2, '0');
  $('#squad-share').textContent = `${Math.round(100 * own.count / Math.max(1, total))}%`;
  $('#squad-name').textContent = mine?.name || '紫电小队 · 试玩';
  $('#squad-members').textContent = mine ? `${mine.members.join(' ＋ ')} · ${mine.members.length}/2` : '建队后可邀请 1 名队友';
  $('#edit-team').textContent = mine ? '管理队伍 ↗' : '创建双人队 ↗';
  const ownFilter = $('[data-own-filter]');
  ownFilter.hidden = !mine;
  if (mine) ownFilter.dataset.filter = mine.id;
  $('#sidebar-ranking').innerHTML = rankingMarkup();
  townMap?.setTerritoryGrid(territory,teams,state.filter,state.grid);
  townMap?.setPlotLabels(state.grid ? labels : []);
}

function toast(message) {
  clearTimeout(toastTimer);
  $('#arena-toast').textContent = message;
  $('#arena-toast').hidden = false;
  toastTimer = setTimeout(() => { $('#arena-toast').hidden = true; }, 4300);
}
function openDialog(html) {
  $('#arena-dialog-content').innerHTML = html;
  if (!dialog.open) dialog.showModal();
}
function showRules() {
  openDialog(`<h2 id="arena-dialog-title">圈起来，才算你的。</h2><p>跑步和骑行遵循同一个规则：从起点出发，绕一圈回到起点。</p><div class="rule-row"><b>01</b><div><h3>点选地图，模拟一条路线</h3><p>现在可以手动落点，也可以载入一条示例路线。</p></div></div><div class="rule-row"><b>02</b><div><h3>回到起点，闭环才占地</h3><p>演示以回到起点 40 米内为准，路线不能交叉，范围要足够。未闭合的路线不会占地。</p></div></div><div class="rule-row"><b>03</b><div><h3>每格 4㎡</h3><p>只计完整圈住的小格。看全景时，相邻小格会合并显示。</p></div></div><div class="rule-row"><b>04</b><div><h3>周日晚结算</h3><p>演示倒计时暂用北京时间周日 22:00。</p></div></div><p class="dialog-footnote">路线通过地图点选模拟；双人队伍的地盘会同步给其他玩家。</p>`);
}
function showRank() {
  openDialog(`<h2 id="arena-dialog-title">本周，谁的小城？</h2><p>绥安主场 · 本机模拟排行</p>${rankingMarkup()}<p class="dialog-footnote">包含双人队伍的共享领地和地图自带的演示队伍。</p>`);
}
function showTeam(invite = '') {
  if (STATIC_PREVIEW) {
    openDialog('<h2 id="arena-dialog-title">户外定位测试版</h2><p>点击地图右侧的准星，允许位置权限，即可查看蓝色位置点和定位误差。带到室外走动，观察蓝点是否跟随。</p><p>本页可测试地图、定位和手动圈地演示。在线组队、共享地盘和店铺管理需要后端服务。</p>');
    return;
  }
  if (!mine) {
    openDialog(`<h2 id="arena-dialog-title">${invite ? '加入朋友的双人队' : '创建双人队'}</h2><p>${invite ? '填个游戏昵称就能加入。' : '每队两人。建队后，发邀请链接给一位朋友。两人的领地按每格 4㎡ 一起计分。'}</p><form class="team-editor" id="team-editor">${invite ? '' : '<label>队伍名称<input name="name" maxlength="18" placeholder="例如：绥安双星" required></label>'}<label>你的游戏昵称<input name="nickname" maxlength="12" required></label><p class="form-error" role="alert" hidden></p><button class="primary-cta" type="submit">${invite ? '加入队伍' : '创建队伍'} ↗</button></form>`);
    bindForm('#team-editor', async data => {
      const result = await arenaRequest(invite ? 'join' : 'teams', 'POST', { ...data, ...(invite ? { invite } : {}) });
      session = result.session;
      try { localStorage.setItem('quanye-arena-session', session); } catch {}
      sampleMoves.length = 0;
      revision = -1;
      await refreshArena();
      if (invite && mine) history.replaceState(null, '', location.pathname + location.search);
      showTeam();
    });
    return;
  }
  openDialog(`<h2 id="arena-dialog-title">${escapeHtml(mine.name)}</h2><p id="team-roster">${escapeHtml(mine.members.join(' ＋ '))} · ${mine.members.length}/2</p><p>两个人可以分别圈地，面积一起计入队伍成绩。每格 4㎡。</p>${mine.invite ? '<div class="team-editor" id="team-invite-box"><label>一次性邀请链接<input id="team-invite-link" readonly></label><button type="button" class="secondary-cta" id="copy-team-invite">复制邀请链接</button><p id="invite-note" role="status">发给一位朋友，加入后链接自动失效。</p></div>' : ''}<div id="team-plots"></div><a class="art-link" href="/shops.html">管理地图店铺 ↗</a>`);
  const inviteInput = $('#team-invite-link');
  if (inviteInput) {
    const link = new URL('/arena.html', location.origin);
    link.hash = `invite=${mine.invite}`;
    inviteInput.value = link.href;
    $('#copy-team-invite').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(inviteInput.value); $('#invite-note').textContent = '已复制邀请链接。'; }
      catch { inviteInput.focus(); inviteInput.select(); $('#invite-note').textContent = '链接已选中，可以手动复制。'; }
    });
    inviteInput.addEventListener('click', () => inviteInput.select());
  }
  updateTeamPlots();
  refreshArena().catch(() => {});
}
function updateTeamPlots() {
  const target = $('#team-plots');
  if (!target || !mine) return;
  const stats = territory.stats()[mine.id];
  const anchors = territory.plotAnchors();
  const owned = sharedPlots.filter(plot => plot.owner === mine.id && anchors.has(plot.id)).reverse();
  target.innerHTML = `<div class="dialog-metrics"><div><strong>${number(stats?.areaM2 || 0)}</strong>占领面积（㎡）</div><div><strong>${owned.length}</strong>现有地盘</div></div>${owned.length ? `<div class="plot-list" aria-label="队伍地盘">${owned.map((plot, i) => `<button type="button" class="secondary-cta" data-rename="${plot.id}">${escapeHtml(plot.name || `未命名地盘 ${i + 1}`)} · 改名 ↗</button>`).join('')}</div>` : '<p>队伍满员后，完成一次闭环就能圈地。</p>'}`;
  target.querySelectorAll('[data-rename]').forEach(button => button.addEventListener('click', () => showPlotEditor(sharedPlots.find(plot => plot.id === button.dataset.rename))));
}
function bindForm(selector, submit) {
  const form = $(selector);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]'), feedback = form.querySelector('.form-error');
    button.disabled = true;
    feedback.hidden = true;
    try { await submit(Object.fromEntries(new FormData(form))); }
    catch (error) { feedback.textContent = error.message; feedback.hidden = false; }
    finally { button.disabled = false; }
  });
}
function plotForm(plot) {
  return `<form class="team-editor" id="plot-editor"><label>地盘显示文字<input name="name" maxlength="14" value="${escapeHtml(plot.name)}" placeholder="例如：西湖骑行据点" required><small>最多 14 个字，其他玩家也能在地图上看到。</small></label><p class="form-error" role="alert" hidden></p><button type="submit" class="primary-cta">保存地盘文字 ↗</button></form>`;
}
function bindPlotEditor(plot) {
  bindForm('#plot-editor', async data => {
    await arenaRequest(`plots/${plot.id}`, 'PATCH', data);
    await refreshArena();
    dialog.close();
    toast('地盘文字已更新。');
  });
}
function showPlotEditor(plot) {
  if (!plot || plot.owner !== mine?.id) return;
  openDialog(`<h2 id="arena-dialog-title">给这块地起名</h2>${plotForm(plot)}`);
  bindPlotEditor(plot);
}
function showCell(cell) {
  if (cell.owner && state.filter !== 'all' && cell.owner !== state.filter) return;
  const team = teams[cell.owner];
  const plot = cell.plotId && sharedPlots.find(item => item.id === cell.plotId);
  openDialog(`<h2 id="arena-dialog-title">${escapeHtml(plot?.name || (team ? `${team.name}的领地` : '这一格，你来改写。'))}</h2><p>绥安镇区 · 细格 ${cell.row + 1}-${cell.col + 1}</p><div class="dialog-metrics"><div><strong>${escapeHtml(team?.name || '空白')}</strong>当前归属</div><div><strong>4㎡</strong>约 2米 × 2米 / 1格</div></div>${plot && mine?.id === plot.owner ? '<button class="primary-cta" id="rename-plot">编辑地盘文字 ↗</button>' : '<button class="primary-cta" id="detail-capture">体验圈地 ↗</button>'}`);
  $('#rename-plot')?.addEventListener('click', () => showPlotEditor(plot));
  $('#detail-capture')?.addEventListener('click', () => { dialog.close(); startCapture(); });
}
function feedMarkup(large = false) {
  if (large) return events.map(event => `<li><span style="color:${teams[event.team].color}">${escapeHtml(event.text)}</span><br/>${escapeHtml(event.place)}<time>${event.at}</time></li>`).join('');
  return events.slice(0, 2).map(event => `<li><span class="event-square" style="background:${teams[event.team].color}"></span><span>${escapeHtml(event.text)}</span><time>${event.at}</time></li>`).join('');
}
function renderFeed() { $('#activity-list').innerHTML = feedMarkup(); }
function showFeed() {
  openDialog(`<h2 id="arena-dialog-title">主场有新动静。</h2><p>显示本次打开页面后的圈地记录和演示动态。</p><ul class="dialog-feed">${feedMarkup(true)}</ul><button class="primary-cta" id="dialog-simulate">模拟下一次领地变化 ↗</button><p class="dialog-footnote">双人队的领地会同步到地图。</p>`);
  $('#dialog-simulate').addEventListener('click', () => { simulateUpdate(); showFeed(); });
}
function addEvent(team, text, place) {
  const at = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Shanghai' }).format(new Date());
  events.unshift({ team, text, place, at });
  events.splice(8);
  renderFeed();
}
function simulateUpdate() {
  if (mine) { toast('组队后只记录队伍提交的闭环。'); return; }
  if (!state.initialized) { toast('地图正在载入，请稍后。'); return; }
  const teamId = ['orange', 'lime', 'violet'][state.updateIndex++ % 3];
  const anchor = { orange: { x: 590, y: 535 }, lime: { x: 430, y: 565 }, violet: { x: 510, y: 475 } }[teamId];
  const cell = territory.cellAtPlane(anchor);
  sampleMoves.push({ row: cell.row, col: cell.col, owner: teamId });
  rebuildTerritory();
  paint();
  addEvent(teamId, `${teams[teamId].name} · 模拟边界变化`, '镇区交界 · 模拟事件');
  toast('已更新示例队伍的领地。');
}

function updateCountdown() {
  const now = Date.now();
  const shifted = new Date(now + 8 * 3600000);
  const days = (7 - shifted.getUTCDay()) % 7;
  let target = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() + days, 22) - 8 * 3600000;
  if (target <= now) target += 7 * 86400000;
  const remaining = Math.floor((target - now) / 1000);
  const d = Math.floor(remaining / 86400), h = Math.floor(remaining % 86400 / 3600), m = Math.floor(remaining % 3600 / 60);
  $('#season-countdown').textContent = `${String(d).padStart(2, '0')}天 ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
function renderTransform() {
  if (world) world.setAttribute('transform', `translate(${500 + state.pan.x} ${500 + state.pan.y}) scale(${state.zoom}) translate(-500 -500)`);
}
function setZoom(value) { if(townMap)townMap.zoom((value-state.zoom)*2.5);state.zoom = Math.max(.8, Math.min(2.7, value)); renderTransform(); }
function resetView() { state.zoom = DEFAULT_SVG_ZOOM; state.pan = { x: 0, y: 0 }; renderTransform();townMap?.reset(); }
function setFilter(value) {
  state.filter = value;
  document.querySelectorAll('[data-filter]').forEach(button => { button.classList.toggle('selected', button.dataset.filter === value); button.setAttribute('aria-pressed', String(button.dataset.filter === value)); });
  if (state.initialized) paint();
}

function startCapture() {
  if (!state.initialized) { toast('地图正在载入，请稍后。'); return; }
  if (mine?.members.length === 1) { showTeam(); return; }
  if (state.drawing) { toast('继续点选路线，回到起点附近后完成圈地。'); return; }
  state.drawing = true;
  state.points = [];
  state.grid = true;
  $('#arena-grid').setAttribute('aria-pressed', 'true');
  setFilter('all');
  svg.classList.add('capturing');
  $('#capture-panel').hidden = false;
  $('#start-capture span').textContent = '正在圈地演示…';
  $('#mobile-capture span').textContent = '完成本次圈地';
  renderRoute();
  townMap?.captureMode(true);
}
function clearCapture() {
  state.drawing = false;
  state.points = [];
  routeLayer?.replaceChildren();
  svg.classList.remove('capturing');
  $('#capture-panel').hidden = true;
  $('#start-capture span').textContent = '出发圈地';
  $('#mobile-capture span').textContent = '出发圈地';
  townMap?.setRoute([]);townMap?.captureMode(false);
}
function renderRoute() {
  routeLayer.replaceChildren();
  const points = state.points;
  townMap?.setRoute(points);
  $('#capture-points').textContent = points.length;
  $('#undo-capture').disabled = !points.length;
  const closed = points.length >= 4 && townClosureDistance(points) <= 40;
  $('#capture-closure').textContent = closed ? '已回到起点 ✓' : points.length ? '等待回到起点' : '尚未开始';
  $('#capture-instruction').textContent = closed ? '闭环已形成！点击完成，查看领地与排名变化。' : '点击地图依次落点，绕回起点虚线范围内。';
  if (!points.length) return;
  const origin=planeToMeters(points[0]);
  const zone=Array.from({length:48},(_,i)=>metersToPlane({x:origin.x+40*Math.cos(i/48*Math.PI*2),y:origin.y+40*Math.sin(i/48*Math.PI*2)}));
  el('polygon', { points:zone.map(p=>`${p.x},${p.y}`).join(' '), class:'route-zone' }, routeLayer);
  el('polyline', { points: points.map(p => `${p.x},${p.y}`).join(' '), class: 'route-line' }, routeLayer);
  points.forEach((point, index) => el('circle', { cx: point.x, cy: point.y, r: index ? 3.5 : 6, class: 'route-dot' }, routeLayer));
  const label = el('text', { x: points[0].x, y: points[0].y - 28, fill: '#d6c5ff', 'font-size': 10, 'font-weight': 600, 'text-anchor': 'middle', stroke: '#191725', 'stroke-width': 4, 'paint-order': 'stroke' }, routeLayer);
  label.textContent = '起点';
}
function sampleCapture() {
  resetView();
  state.points = [[477,505],[538,482],[571,515],[617,506],[642,553],[604,582],[621,618],[535,644],[514,609],[472,620],[453,571],[477,505]].map(([x,y]) => ({x,y}));
  renderRoute();
  if(townMap)townMap.map.fitBounds([[117.611,24.112],[117.620,24.120]],{padding:60,duration:500});
  toast('路线已载入。绕回起点，圈下你的主场。');
}
async function finishCapture() {
  if (!state.drawing || submitting) return;
  const result = validateTownRoute(state.points);
  if (!result.valid) { clearCapture(); toast(result.reason); return; }
  let change, plot;
  const owner = currentTeam();
  if (mine) {
    submitting = true;
    $('#finish-capture').disabled = true;
    $('#cancel-capture').disabled = true;
    try { ({ change, plot } = await arenaRequest('plots', 'POST', { points: state.points })); }
    catch (error) { toast(error.message); return; }
    finally { submitting = false; $('#finish-capture').disabled = false; $('#cancel-capture').disabled = false; }
  } else {
    change = territory.claimPolygon(result.polygon, owner);
    if (change.covered) {
      sampleMoves.push({ polygon: result.polygon, owner });
      rebuildTerritory();
    }
  }
  clearCapture();
  if (!change.covered) { toast('没有完整围住任何 4㎡ 小格，本次不占地。'); return; }
  if (plot) await refreshArena().catch(() => {});
  else paint();
  addEvent(owner, `${teams[owner].name} · 刚刚圈下 ${area(change.gained)}㎡`, plot ? '队伍闭环' : '你的新主场');
  openDialog(`<div class="success-badge">↗</div><h2 id="arena-dialog-title">${plot ? '圈地成功，给它起个名字' : '这片主场，变紫了。'}</h2><p>按每格 4㎡ 计算，只计完整落在闭环内的小格。</p><div class="dialog-metrics"><div><strong>+${area(change.gained)}</strong>新增面积（㎡）</div><div><strong>${number(change.covered)}</strong>覆盖细格（每格4㎡）</div></div>${plot ? plotForm(plot) : '<p class="dialog-footnote">本次为单人演示。创建双人队后可以保存和命名地盘。</p>'}<button id="capture-success-close" class="${plot ? 'secondary-cta' : 'primary-cta'}">${plot ? '稍后命名' : '回地图看看'} ↗</button>`);
  if (plot) bindPlotEditor(plot);
  $('#capture-success-close').addEventListener('click', () => dialog.close());
}

const pointers = new Map();
let gesture;
let moved = false;
function beginGesture() {
  const points = [...pointers.values()];
  if (points.length === 1) gesture = { x: points[0].x, y: points[0].y, pan: { ...state.pan }, factor: svg.getScreenCTM().a };
  else if (points.length >= 2) gesture = { distance: distance(points[0], points[1]), zoom: state.zoom };
}
svg.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !world) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  svg.setPointerCapture(event.pointerId);
  if (pointers.size === 1) moved = false;
  else moved = true;
  beginGesture();
});
svg.addEventListener('pointermove', event => {
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const points = [...pointers.values()];
  if (points.length >= 2 && gesture.distance) { moved = true; setZoom(gesture.zoom * distance(points[0], points[1]) / Math.max(gesture.distance, 1)); }
  else if (points.length === 1 && gesture.pan) {
    const dx = points[0].x - gesture.x, dy = points[0].y - gesture.y;
    if (Math.hypot(dx, dy) > 7) moved = true;
    if (moved && !state.drawing) {
      state.pan.x = Math.max(-700, Math.min(700, gesture.pan.x + dx / gesture.factor));
      state.pan.y = Math.max(-700, Math.min(700, gesture.pan.y + dy / gesture.factor));
      renderTransform();
    }
  }
});
svg.addEventListener('pointerup', event => {
  if (!pointers.has(event.pointerId)) return;
  if (!moved && pointers.size === 1) {
    const point = svg.createSVGPoint();
    point.x = event.clientX; point.y = event.clientY;
    const location = point.matrixTransform(world.getScreenCTM().inverse());
    if (state.drawing) {
      if (location.x < 130 || location.x > 890 || location.y < 190 || location.y > 825) toast('请先在可见的领地网格内体验圈地。');
      else if (state.points.length >= 100) toast('最多 100 个演示落点，请完成或退出。');
      else if (!state.points.length || distance(state.points.at(-1), location) >= 4) { state.points.push({ x: location.x, y: location.y }); renderRoute(); }
    } else if (state.grid) {
      const cell=territory.cellAtPlane(location);if(cell)showCell(cell);
    }
  }
  pointers.delete(event.pointerId);
  if (pointers.size) beginGesture(); else gesture = null;
});
svg.addEventListener('pointercancel', event => { pointers.delete(event.pointerId); moved = true; if (pointers.size) beginGesture(); else gesture = null; });
svg.addEventListener('wheel', event => { event.preventDefault(); setZoom(state.zoom * (event.deltaY < 0 ? 1.12 : 1 / 1.12)); }, { passive: false });

document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
  const view = button.dataset.view;
  if (view === 'map') { if (dialog.open) dialog.close(); resetView(); }
  else if (!state.initialized && view !== 'rules') toast('地图正在载入，请稍后。');
  else if (view === 'rank') showRank();
  else if (view === 'rules') showRules();
  else if (view === 'team') showTeam();
  else if (view === 'feed') showFeed();
}));
document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => setFilter(button.dataset.filter)));
$('#arena-dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
});
$('#arena-zoom-in').addEventListener('click', () => setZoom(state.zoom + .2));
$('#arena-zoom-out').addEventListener('click', () => setZoom(state.zoom - .2));
$('#arena-reset').addEventListener('click', resetView);
$('#show-county-scope')?.addEventListener('click', () => {
  if (townMap?.scope()) return;
  else if (townMap) toast('县域轮廓暂不可用，仍可在绥安试玩。');
  else toast('地图正在载入，请稍后查看漳浦范围。');
});
$('#arena-grid').addEventListener('click', () => { state.grid = !state.grid; $('#arena-grid').setAttribute('aria-pressed', String(state.grid)); if (state.initialized) paint(); });
$('#simulation-status').addEventListener('click', () => toast(STATIC_PREVIEW ? '右侧准星可测试实时定位；圈地仍通过地图点选演示。' : '圈地通过地图点选演示；右侧准星可单独测试实时定位。'));
$('#simulate-update').addEventListener('click', simulateUpdate);
$('#start-capture').addEventListener('click', startCapture);
$('#edit-team').addEventListener('click', () => showTeam());
$('#mobile-capture').addEventListener('click', () => state.drawing ? finishCapture() : startCapture());
$('#cancel-capture').addEventListener('click', () => { clearCapture(); toast('本次路线已丢弃，没有产生领地。'); });
$('#undo-capture').addEventListener('click', () => { state.points.pop(); renderRoute(); });
$('#sample-capture').addEventListener('click', sampleCapture);
$('#finish-capture').addEventListener('click', finishCapture);
window.addEventListener('pagehide', clearCapture);
renderFeed();
updateCountdown();
setInterval(updateCountdown, 30000);
buildMap();
refreshArena().catch(() => {}).finally(() => { if (invitation && !mine) showTeam(invitation); });
if (!STATIC_PREVIEW) setInterval(() => { if (!document.hidden || (dialog.open && $('#team-roster'))) refreshArena().catch(() => {}); }, 3500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshArena().catch(() => {}); });

async function initialize3D() {
  try {
    if(!window.maplibregl) await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('./vendor/maplibre/maplibre-gl.js',import.meta.url).href;script.onload=resolve;script.onerror=reject;document.head.appendChild(script);});
    mapContainer.hidden=false;
    townMap=await createTownMap({container:'town-webgl',onClick:location=>{
      if(state.drawing){
        if(location.x<130||location.x>890||location.y<190||location.y>825){toast('请在中间的领地网格内体验。');return;}
        if(state.points.length<100&&(!state.points.length||distance(state.points.at(-1),location)>=4)){state.points.push(location);renderRoute();}
      } else if(state.grid){const cell=territory.cellAtPlane(location);if(cell)showCell(cell);}
    }});
    svg.style.visibility='hidden';
    paint();
    await townMap.refreshShops().catch(()=>toast('店铺接口暂时未连接，当前继续显示无店名地图。'));
    if (!STATIC_PREVIEW) setInterval(()=>townMap.refreshShops().catch(()=>{}),10000);
  } catch(error) {
    mapContainer.hidden=true;svg.style.visibility='visible';
    toast('立体地图暂时不可用，已保留 2D 地图。');
    console.warn('3D fallback:',error.message);
  }
}
$('.landing-enter').addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  $('#arena-game').scrollIntoView({ block:'start', behavior:'instant' });
  if (!state.drawing) townMap?.reset();
});
