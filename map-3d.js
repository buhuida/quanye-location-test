import { CELL_AREA_M2, TOWN_BOUNDS as BOUNDS, PLAY_AREA, planeToLngLat, lngLatToPlane, metersToLngLat, rectangleCorners, territoryDisplayEdges, visibleFineGrid } from './territory-grid.js';
import { mallLngLat } from './mall-site.js';
import { WEST_LAKE, offsetWestLake } from './west-lake-site.js';
import { SCHOOL_ORIGIN, SCHOOL_SITE, schoolLngLat } from './longhu-school-site.js';
import { TOWN_LANDMARK_ART } from './town-landmark-art.js';
import { YONGJIA_NAME, yongjiaLngLat } from './yongjia-site.js';
import { NO1_NAME, NO1_SITE, NO1_GATE, no1LngLat } from './zhangpu-no1-site.js';
import { FUQIAN_BRIDGE, FUQIAN_STREET, fuqianLngLat } from './fuqian-site.js';
import { accuracyRing } from './location.js';
import { STATIC_PREVIEW } from './site-runtime.js';
const { left, top, right, bottom } = PLAY_AREA;
const OPEN_TOWN = [[left,top],[left,bottom],[right,bottom],[right,top],[left,top]].map(([x,y]) => planeToLngLat({x,y}));
const OPEN_TOWN_EXTENT = [OPEN_TOWN[1], OPEN_TOWN[3]];
const TOWN_EXTENT = [[BOUNDS[0], BOUNDS[1]], [BOUNDS[2], BOUNDS[3]]];
const COUNTY_ZOOM = 11;
const MALL_DETAIL_ZOOM = 15.6;
export const toLngLat = planeToLngLat;
export const toPlane = ({ lng, lat }) => lngLatToPlane([lng,lat]);
const fc = features => ({ type: 'FeatureCollection', features });
export const BUILDING_STYLES = {
  commercial: { label: '商业', color: '#f4ac80' },
  residential: { label: '住宅', color: '#a7cdbb' },
  school: { label: '学校', color: '#efcc66' },
  public: { label: '公建', color: '#99bce7' },
  landmark: { label: '地标', color: '#c9afe5' },
  unknown: { label: '示意楼体', color: '#ba9c91', shades: ['#ca9484','#bfaa83','#cfaba3','#a8a3bb','#baa9a1'] },
};
export const PAPER_MAP = {
  ground: '#f7f2e9', park: '#cce2b9', water: '#9acfdc', roadCase: '#cfc4b5',
  highway: '#fff7e4', street: '#fffdf6', grid: '#837894', footprint: '#d2c9e6',
  building: '#fff8ee', inferredBuilding: '#e7dff0', sharedEdge: '#897e99', route: '#5431a8',
};

export async function createTownMap({ container, onClick = () => {}, onReady = () => {}, mode = 'game' }) {
  if (!window.maplibregl) throw new Error('地图引擎未载入');
  const isGame = mode === 'game';
  const countyRequest = isGame ? fetch(new URL('./assets/zhangpu-county.json',import.meta.url)).then(response => response.ok ? response.json() : null).catch(() => null) : null;
  const response = await fetch(new URL('./assets/suian-3d.json',import.meta.url));
  if (!response.ok) throw new Error('立体地图数据未载入');
  const data = await response.json();
  const countyData = await countyRequest;
  const countyBounds = countyData?.features[0].geometry.coordinates.flat(2).reduce((bounds, point) => bounds.extend(point), new maplibregl.LngLatBounds());
  const palette = isGame ? PAPER_MAP : {
    ground: '#dae1e6', park: '#b0c9ac', water: '#94bccb', roadCase: '#bcc7d0',
    highway: '#f9faf3', street: '#edf1ee', grid: '#817fa0', footprint: '#b9c4d1',
    building: '#e8e8f3', inferredBuilding: '#e3e7ed',
  };
  let cameraMode = isGame ? '3d' : 'auto';
  const streetCenter = [117.6062,24.1171];
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const map = new maplibregl.Map({ container, center: [117.611,24.117], zoom: 14, minZoom: isGame ? 7 : 10.4, maxZoom: 22, maxBounds: isGame ? [[110,19],[125,29]] : [[117.30,23.80],[117.95,24.43]], pitch: 0, maxPitch: 65, bearing: 0, ...(isGame && { dragRotate:false, touchPitch:false }), attributionControl: false, localIdeographFontFamily: 'Microsoft YaHei', style: { version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': palette.ground } }] } });
  const targetPitch = z => {
    if (cameraMode === '2d') return 0;
    if (cameraMode === '3d') return 56;
    if (cameraMode === 'west-lake') return 42;
    if (cameraMode === 'no1' && z >= 15.6) return Math.min(57,40+12*Math.max(0,z-17.2));
    if (cameraMode === 'yongjia' && z >= 16.3) return 51;
    if (cameraMode.startsWith('fuqian-') && z >= 16.4) return cameraMode === 'fuqian-bridge' ? 55 : 53;
    return Math.max(0,Math.min(56,(z-14.6)/1.4*56));
  };
  map.transformCameraUpdate = next => ({ pitch:targetPitch(next.zoom), ...(isGame && { bearing:0 }) });
  if (isGame) {
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
  }
  function defaultGameView() {
    const narrowScreen = map.getContainer().getBoundingClientRect().width < 600;
    return { center:[117.6087,24.1165], zoom:narrowScreen ? 15.65 : 15.85, pitch:56, bearing:0 };
  }
  function countyView() {
    if (!countyBounds) return null;
    const height = map.getContainer().clientHeight;
    const view = map.cameraForBounds(countyBounds, { padding:{top:Math.min(145,height*.26), bottom:Math.min(155,height*.26), left:30, right:46}, bearing:0 });
    // cameraForBounds can use the current pitched transform; keep a margin when flattening it.
    return view && { ...view, zoom: Math.min(view.zoom, map.getContainer().clientWidth < 600 ? 8.35 : 9.15) };
  }
  function streetView() {
    const zoom = 16.1;
    return { center:streetCenter, zoom, bearing:isGame ? 0 : -18, pitch:targetPitch(zoom) };
  }
  let loaded = false;
  let shops = [];
  let locationMarker;
  const shopMarkers = new Map();
  const labels = [];
  const overviewLandmarks = new Map();
  let countyScopeLabel;
  let townScopeLabel;
  let showingBuildings;
  let mallLayerReady = false;
  let yongjiaLayerReady = false;
  let showingMall = false;
  const showMallModel = () => mallLayerReady && map.getPitch() > 3 && map.getZoom() >= MALL_DETAIL_ZOOM;
  const showYongjiaModel = () => yongjiaLayerReady && map.getPitch() > 3 && map.getZoom() >= MALL_DETAIL_ZOOM;
  let westLakeLayerReady = false;
  let schoolLayerReady = false;
  let no1LayerReady = false;
  let fuqianLayerReady = false;
  const fuqianDetailZoom = 16.4;
  const [fqWest,fqSouth] = fuqianLngLat(-198,-97);
  const [fqEast,fqNorth] = fuqianLngLat(191,-152);
  function showFuqianModel() {
    if (!fuqianLayerReady || map.getPitch() <= 3 || map.getZoom() < fuqianDetailZoom) return false;
    const b = map.getBounds();
    return b.getWest() <= fqEast && b.getEast() >= fqWest && b.getSouth() <= fqNorth && b.getNorth() >= fqSouth;
  }
  const no1DetailZoom = 16.2;
  const no1Bounds = NO1_SITE.reduce((bounds, point) => bounds.extend(point), new maplibregl.LngLatBounds());
  function showNo1Model() {
    if (!no1LayerReady || map.getPitch() <= 3 || map.getZoom() < no1DetailZoom) return false;
    const bounds = map.getBounds();
    return bounds.getWest() <= no1Bounds.getEast() && bounds.getEast() >= no1Bounds.getWest() &&
      bounds.getSouth() <= no1Bounds.getNorth() && bounds.getNorth() >= no1Bounds.getSouth();
  }
  const schoolDetailZoom = 16.8;
  const schoolBounds = SCHOOL_SITE.reduce((bounds, point) => bounds.extend(point), new maplibregl.LngLatBounds());
  function schoolInView() {
    const bounds = map.getBounds();
    return bounds.getWest() <= schoolBounds.getEast() && bounds.getEast() >= schoolBounds.getWest()
      && bounds.getSouth() <= schoolBounds.getNorth() && bounds.getNorth() >= schoolBounds.getSouth();
  }
  let westLakeFocus;
  let clearTowerView = false;
  const westLakeDetailZoom = 15.8;
  const territoryStickers = new Map();
  const plotMarkers = [];
  const SHOP_LABEL_MIN_ZOOM=16;
  function layoutShops() {
    const z=map.getZoom(),size=map.getContainer().getBoundingClientRect(),occupied=[];
    const candidates=[...shopMarkers.values()].sort((a,b)=>(a.shop.priority||0)-(b.shop.priority||0)||a.shop.id.localeCompare(b.shop.id));
    let count=0;
    for(const {marker,shop} of candidates) {
      const node=marker.getElement(),p=map.project([shop.lng,shop.lat]);
      const width=Math.min(180,40+[...shop.name].length*11),height=29;
      const rect={left:p.x-width/2,right:p.x+width/2,top:p.y-height,bottom:p.y};
      const overlaps=occupied.some(other=>rect.left<other.right+10&&rect.right>other.left-10&&rect.top<other.bottom+9&&rect.bottom>other.top-9);
      const shown=z>=Math.max(SHOP_LABEL_MIN_ZOOM,shop.minZoom)&&rect.right>0&&rect.left<size.width&&rect.bottom>0&&rect.top<size.height&&!overlaps&&count<35;
      node.hidden=!shown;
      if(shown){occupied.push(rect);count++;}
    }
    document.getElementById(container).dataset.visibleShopLabels=String(count);
    document.getElementById(container).dataset.shopLabelMinZoom=String(SHOP_LABEL_MIN_ZOOM);
  }
  let gridVisible=true,gridTimer;
  function updateFineGrid() {
    if(!loaded||!map.getSource('fine-grid'))return;
    const b=map.getBounds();
    const result=gridVisible?visibleFineGrid([b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],map.getZoom()):{lines:[],reason:'hidden'};
    map.getSource('fine-grid').setData(fc(result.lines.length?[{type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:result.lines}}]:[]));
    const panel=document.getElementById(container);panel.dataset.cellAreaM2=String(CELL_AREA_M2);panel.dataset.fineGridLines=String(result.lines.length);panel.dataset.fineGridState=result.reason;
  }
  function camera() {
    if (!loaded) return;
    const z = map.getZoom();
    const panel = document.getElementById(container);
    panel.dataset.pitch = map.getPitch().toFixed(1);
    panel.dataset.zoom = z.toFixed(2);
    panel.dataset.bearing = map.getBearing().toFixed(1);
    const in3D = z >= 14.8 && map.getPitch() > 3;
    if (in3D !== showingBuildings) {
      showingBuildings = in3D;
      map.setLayoutProperty('buildings', 'visibility', in3D ? 'visible' : 'none');
    }
    showingMall = isGame && showMallModel();
    const showMallIllustration = z >= COUNTY_ZOOM && (showingMall ? z < 16.3 : z < 18.3);
    const mallFallback = in3D && !showingMall && !(isGame && showMallIllustration) ? 'visible' : 'none';
    if (map.getLayoutProperty('mall-fallback','visibility') !== mallFallback) map.setLayoutProperty('mall-fallback','visibility',mallFallback);
    const yongjiaDetail = showYongjiaModel();
    const showYongjiaIllustration = z >= COUNTY_ZOOM && (yongjiaDetail ? z < 16.3 : z < 18.3);
    const yongjiaFallback = in3D && !yongjiaDetail && !(isGame && showYongjiaIllustration) ? 'visible' : 'none';
    if (map.getLayoutProperty('yongjia-fallback','visibility') !== yongjiaFallback) map.setLayoutProperty('yongjia-fallback','visibility',yongjiaFallback);
    const showWestLakeDetail = in3D && westLakeLayerReady && z >= westLakeDetailZoom;
    const showLakeIllustration = z >= COUNTY_ZOOM && (showWestLakeDetail ? z < 17.1 : z < 18.3);
    const westLakeFallback = in3D && !showWestLakeDetail && !(isGame && showLakeIllustration) ? 'visible' : 'none';
    if (map.getLayoutProperty('west-lake-fallback','visibility') !== westLakeFallback) map.setLayoutProperty('west-lake-fallback','visibility',westLakeFallback);
    const schoolFallback = in3D && !(schoolLayerReady && z >= schoolDetailZoom) ? 'visible' : 'none';
    if (map.getLayoutProperty('longhu-school-fallback','visibility') !== schoolFallback) map.setLayoutProperty('longhu-school-fallback','visibility',schoolFallback);
    const no1Fallback = in3D && !(no1LayerReady && z >= no1DetailZoom) ? 'visible' : 'none';
    if (map.getLayoutProperty('zhangpu-no1-fallback','visibility') !== no1Fallback) map.setLayoutProperty('zhangpu-no1-fallback','visibility',no1Fallback);
    if (data.fuqian) {
      const fallback = in3D && !(fuqianLayerReady && z >= fuqianDetailZoom) ? 'visible' : 'none';
      if (map.getLayoutProperty('fuqian-fallback','visibility') !== fallback) map.setLayoutProperty('fuqian-fallback','visibility',fallback);
      const roofs = in3D ? 'none' : 'visible';
      if (map.getLayoutProperty('fuqian-roofs','visibility') !== roofs) map.setLayoutProperty('fuqian-roofs','visibility',roofs);
    }
    const westLakePreview = cameraMode === 'west-lake';
    panel.dataset.westLakePreview = String(westLakePreview);
    panel.dataset.yongjiaPreview = String(cameraMode === 'yongjia' && z >= 16.3);
    panel.dataset.no1Preview = String(cameraMode === 'no1');
    const fuqianPreview = cameraMode.startsWith('fuqian-') && z >= 16.4;
    panel.dataset.fuqianPreview = String(fuqianPreview);
    const clearForeground = westLakePreview && westLakeFocus === 'tower' && showWestLakeDetail;
    if (clearForeground !== clearTowerView) {
      clearTowerView = clearForeground;
      map.setFilter('buildings', clearForeground ? ['!', ['has','westLakeForeground']] : null);
    }
    panel.dataset.streetScene = String(in3D && z >= 15.6 && z < 19 && !westLakePreview && cameraMode !== 'no1' && !fuqianPreview);
    const gridVisibility = westLakePreview ? 'none' : 'visible';
    if (map.getLayoutProperty('fine-grid-lines','visibility') !== gridVisibility) map.setLayoutProperty('fine-grid-lines','visibility',gridVisibility);
    panel.dataset.mapRegion = z < COUNTY_ZOOM ? 'county' : 'town';
    layoutShops();
    if (overviewLandmarks.has('lake')) overviewLandmarks.get('lake').hidden = !showLakeIllustration;
    if (overviewLandmarks.has('mall')) overviewLandmarks.get('mall').hidden = !showMallIllustration;
    if (overviewLandmarks.has('yongjia')) overviewLandmarks.get('yongjia').hidden = !showYongjiaIllustration;
    const showNo1Illustration = z >= COUNTY_ZOOM && z < 15.55;
    if (overviewLandmarks.has('no1')) overviewLandmarks.get('no1').hidden = !showNo1Illustration;
    const showFuqianIllustration = z >= 13.5 && z < 15.55;
    if (overviewLandmarks.has('fuqian')) overviewLandmarks.get('fuqian').hidden = !showFuqianIllustration;
    labels.forEach(({marker,minZoom,maxZoom,name}) => {
      marker.getElement().hidden = z < minZoom || z > maxZoom ||
        (name === '西湖公园' && overviewLandmarks.has('lake') && showLakeIllustration) ||
        (name === FUQIAN_STREET.name && overviewLandmarks.has('fuqian') && showFuqianIllustration) ||
        (name === NO1_NAME && (z >= 17.5 && cameraMode === 'no1' || overviewLandmarks.has('no1') && showNo1Illustration));
    });
    if (countyScopeLabel) countyScopeLabel.getElement().hidden = z >= COUNTY_ZOOM;
    if (townScopeLabel) townScopeLabel.getElement().hidden = z >= COUNTY_ZOOM;
    territoryStickers.forEach(({ node, active }) => { node.hidden = !active || z >= 18.4 || z < COUNTY_ZOOM; });
    layoutPlotLabels();
  }
  function layoutPlotLabels() {
    const zoom = map.getZoom();
    const { clientWidth, clientHeight } = map.getContainer();
    const placed = [];
    for (const { node, anchor } of plotMarkers) {
      const point = map.project(toLngLat(anchor));
      node.hidden = zoom >= 19 || point.x < 0 || point.x > clientWidth || point.y < 0 || point.y > clientHeight;
      if (node.hidden) continue;
      const width = node.offsetWidth / 2 + 5, height = node.offsetHeight / 2 + 4;
      const box = [point.x - width, point.y - height, point.x + width, point.y + height];
      node.hidden = placed.some(([left, top, right, bottom]) => left < box[2] && right > box[0] && top < box[3] && bottom > box[1]);
      if (!node.hidden) placed.push(box);
    }
  }
  function setPlotLabels(plots) {
    for (const { marker } of plotMarkers.splice(0)) marker.remove();
    for (const { id, anchor, name, color } of plots.slice().reverse()) {
      const node = document.createElement('span');
      node.className = 'plot-map-label';
      node.dataset.plot = id;
      node.textContent = name;
      node.style.setProperty('--plot-color', color);
      const marker = new maplibregl.Marker({ element: node }).setLngLat(toLngLat(anchor)).addTo(map);
      plotMarkers.push({ node, anchor, marker });
    }
    layoutPlotLabels();
  }
  map.on('zoom', camera);
  map.on('move',()=>{if(loaded){layoutShops();showingMall=isGame && showMallModel();}});
  map.addControl(new maplibregl.ScaleControl({maxWidth:85,unit:'metric'}),'bottom-left');
  map.on('moveend',()=>{clearTimeout(gridTimer);gridTimer=setTimeout(updateFineGrid,60);camera();});
  map.on('pitchend', camera);
  map.on('click', event => onClick(toPlane(event.lngLat), event));
  await new Promise((resolve, reject) => {
    const fail = event => { if (!loaded) reject(new Error(event.error?.message || 'WebGL 地图无法初始化')); };
    map.on('error', fail);
    map.once('load', () => {
      try {
        for (const name of ['parks','water','rivers','roads','buildings']) map.addSource(name, { type: 'geojson', data: data[name] });
        if (countyData) {
          map.addSource('county-activity', { type:'geojson', data:countyData });
          map.addLayer({ id:'county-activity-fill', type:'fill', source:'county-activity', paint:{'fill-color':'#e3d6ef','fill-opacity':['interpolate',['linear'],['zoom'],9,.83,COUNTY_ZOOM,.12]} });
          map.addLayer({ id:'county-activity-boundary', type:'line', source:'county-activity', layout:{'line-cap':'round','line-join':'round'}, paint:{'line-color':'#a989c9','line-width':['interpolate',['linear'],['zoom'],10,2,14,4,18,7],'line-dasharray':[2,1],'line-opacity':.86} });
          const scopeNode = document.createElement('span');
          scopeNode.className = 'county-scope-label';
          scopeNode.textContent = '漳浦县 · 县域轮廓';
          countyScopeLabel = new maplibregl.Marker({ element: scopeNode, anchor:'center' }).setLngLat([117.76,24.04]).addTo(map);
        }
        map.addLayer({ id:'parks', type:'fill', source:'parks', paint:{'fill-color':palette.park,'fill-opacity':.8} });
        map.addSource('schools', { type:'geojson', data:data.schools });
        map.addLayer({ id:'school-grounds', type:'fill', source:'schools', minzoom:15, paint:{'fill-color':'#f4e7b6','fill-opacity':.6} });
        map.addLayer({ id:'water', type:'fill', source:'water', paint:{'fill-color':palette.water} });
        map.addLayer({ id:'water-edge', type:'line', source:'water', minzoom:15, paint:{'line-color':'#639dab','line-opacity':.55,'line-width':1.2} });
        map.addLayer({ id:'rivers', type:'line', source:'rivers', paint:{'line-color':palette.water,'line-width':['interpolate',['linear'],['zoom'],13,['case',['==',['get','kind'],'river'],11,1],17,['case',['==',['get','kind'],'river'],130,8]],'line-opacity':.95} });
        const major = ['in',['get','kind'],['literal',['motorway','trunk','primary','secondary']]];
        map.addLayer({ id:'road-case', type:'line', source:'roads', layout:{'line-cap':'round','line-join':'round'}, paint:{'line-color':palette.roadCase,'line-width':['interpolate',['linear'],['zoom'],13,['case',major,3.6,1.3],18,['case',major,24,10],22,['case',major,90,35]], ...(isGame && {'line-opacity':['interpolate',['linear'],['zoom'],14,.54,16,1]})} });
        map.addLayer({ id:'roads', type:'line', source:'roads', layout:{'line-cap':'round','line-join':'round'}, paint:{'line-color':['case',major,palette.highway,palette.street],'line-width':['interpolate',['linear'],['zoom'],13,['case',major,1.8,.5],18,['case',major,19,7],22,['case',major,78,28]], ...(isGame && {'line-opacity':['interpolate',['linear'],['zoom'],14,['case',major,.78,.24],16,['case',major,.95,.8]]})} });
        if (isGame) map.addLayer({ id:'avenue-markings', type:'line', source:'roads', minzoom:15.7, filter:major, paint:{'line-color':'#a99878','line-dasharray':[3,3],'line-width':['interpolate',['linear'],['zoom'],15.7,.6,18,1.2],'line-opacity':.52} });
        map.addSource('longhu-school-ground',{type:'geojson',data:data.longhuSchool?.ground ?? fc([]),tolerance:0,maxzoom:20});
        map.addLayer({id:'longhu-school-ground',type:'fill',source:'longhu-school-ground',minzoom:14.8,paint:{'fill-color':['get','color']}});
        map.addSource('longhu-school-markings',{type:'geojson',data:data.longhuSchool?.markings ?? fc([]),tolerance:0,maxzoom:20});
        map.addLayer({id:'longhu-school-markings',type:'line',source:'longhu-school-markings',minzoom:16.5,paint:{
          'line-color':'#f8e9cc','line-width':['interpolate',['linear'],['zoom'],16.5,.45,19,1.15],'line-opacity':.9,
        }});
        map.addSource('zhangpu-no1-ground',{type:'geojson',data:data.zhangpuNo1?.ground ?? fc([]),tolerance:0,maxzoom:20});
        map.addLayer({id:'zhangpu-no1-ground',type:'fill',source:'zhangpu-no1-ground',minzoom:14.8,paint:{'fill-color':['get','color']}});
        map.addSource('zhangpu-no1-markings',{type:'geojson',data:data.zhangpuNo1?.markings ?? fc([]),tolerance:0,maxzoom:20});
        map.addLayer({id:'zhangpu-no1-markings',type:'line',source:'zhangpu-no1-markings',minzoom:16.2,paint:{
          'line-color':'#fff2d9','line-width':['interpolate',['linear'],['zoom'],16.2,.35,19,1.25],'line-opacity':.93,
        }});
        if (data.fuqian) {
          map.addSource('fuqian-ground',{type:'geojson',data:data.fuqian.ground});
          map.addLayer({id:'fuqian-ground',type:'fill',source:'fuqian-ground',minzoom:14.8,paint:{'fill-color':['get','color'],'fill-opacity':.74}},'roads');
        }
        map.addSource('territories', { type:'geojson', data:fc([]),tolerance:0,maxzoom:22 });
        map.addLayer({ id:'territory-fill', type:'fill', source:'territories', paint:{'fill-color':['get','color'],'fill-antialias':false,'fill-opacity':['interpolate',['linear'],['zoom'],14,isGame ? .81 : .3,16,isGame ? .38 : .16,19,.12]} });
        if (isGame) {
          map.addLayer({id:'west-lake-water',type:'fill',source:'water',minzoom:COUNTY_ZOOM,filter:['==',['get','osmRelation'],11971869],paint:{
            'fill-color':palette.water,'fill-opacity':.78,
          }});
          map.addLayer({id:'west-lake-shore',type:'line',source:'water',minzoom:COUNTY_ZOOM,filter:['==',['get','osmRelation'],11971869],paint:{
            'line-color':'#5b9bac','line-width':['interpolate',['linear'],['zoom'],COUNTY_ZOOM,.65,16,1.4],'line-opacity':.66,
          }});
        }
        map.addSource('territory-boundaries',{type:'geojson',data:fc([]),tolerance:0,maxzoom:22});
        if (isGame) {
          map.addLayer({ id:'territory-paper-rim', type:'line', source:'territory-boundaries', layout:{'line-cap':'round'}, paint:{'line-color':'#fffdf9','line-width':['interpolate',['linear'],['zoom'],14,6,17,3],'line-opacity':['interpolate',['linear'],['zoom'],14,.96,17,.27]} });
        }
        map.addLayer({ id:'territory-edge', type:'line', source:'territory-boundaries', layout:{'line-cap':'round'}, paint:{'line-color':['get','color'],'line-width':isGame ? ['interpolate',['linear'],['zoom'],14,1.6,18,1] : 2,'line-opacity':.95} });
        if (isGame) {
          map.addSource('open-town', { type:'geojson', data:{ type:'Feature', properties:{}, geometry:{ type:'Polygon', coordinates:[OPEN_TOWN] } } });
          map.addLayer({ id:'open-town-fill', type:'fill', source:'open-town', maxzoom:COUNTY_ZOOM, paint:{'fill-color':'#bfe9d2','fill-opacity':.45} });
          map.addLayer({ id:'open-town-boundary', type:'line', source:'open-town', paint:{'line-color':'#317c59','line-width':['interpolate',['linear'],['zoom'],9,2,16,3]} });
          const townNode = document.createElement('span');
          townNode.className = 'town-scope-label';
          townNode.textContent = '绥安 · 开放试玩';
          townScopeLabel = new maplibregl.Marker({ element: townNode, anchor:'bottom', offset:[0,-7] }).setLngLat([117.6125,24.119]).addTo(map);
        }
        map.addSource('fine-grid',{type:'geojson',data:fc([])});
        map.addLayer({id:'fine-grid-lines',type:'line',source:'fine-grid',minzoom:19,paint:{'line-color':palette.grid,'line-width':.6,'line-opacity':.32}});
        map.addSource('greenery', { type:'geojson', data:data.greenery || fc([]) });
        map.addLayer({ id:'tree-canopies', type:'circle', source:'greenery', minzoom:15, maxzoom:19, paint:{
          'circle-color':['match',['get','tone'],0,'#608f70',1,'#7ca47c','#94b485'], 'circle-stroke-color':'#e1eccf',
          'circle-stroke-width':1, 'circle-radius':['interpolate',['exponential',1.4],['zoom'],15,2,18,10],
          'circle-pitch-alignment':'map','circle-pitch-scale':'map',
        } });
        const { shades, color } = BUILDING_STYLES.unknown;
        const streetColor = ['match',['get','tone'],0,shades[0],1,shades[1],2,shades[2],3,shades[3],4,shades[4],color];
        const buildingColor = ['match',['get','category'],...Object.entries(BUILDING_STYLES).filter(([id])=>id!=='unknown').flatMap(([id,style])=>[id,style.color]),streetColor];
        map.addLayer({ id:'building-footprints',type:'fill',source:'buildings',minzoom:14.8,paint:{'fill-color':buildingColor,'fill-outline-color':'#826f75','fill-opacity':['interpolate',['linear'],['zoom'],14.8,.28,15.8,.81]} });
        map.addLayer({ id:'buildings', type:'fill-extrusion', source:'buildings', minzoom:14.8,paint:{'fill-extrusion-color':buildingColor,'fill-extrusion-height':['interpolate',['linear'],['zoom'],14.8,0,16.4,['get','height']],'fill-extrusion-base':0,'fill-extrusion-opacity':1,'fill-extrusion-vertical-gradient':true} });
        map.addSource('mall-footprints',{ type:'geojson', data:data.mall ?? fc([]) });
        map.addLayer({ id:'mall-footprints',type:'fill',source:'mall-footprints',minzoom:14.8,paint:{'fill-color':['coalesce',['get','color'],'#e5bb98'],'fill-outline-color':'#9d766b','fill-opacity':.93} },'buildings');
        map.addLayer({ id:'mall-fallback',type:'fill-extrusion',source:'mall-footprints',minzoom:14.8,layout:{visibility:'none'},paint:{'fill-extrusion-color':'#d1b494','fill-extrusion-height':['interpolate',['linear'],['zoom'],14.8,0,16.4,['get','height']]} });
        map.addSource('yongjia-footprints',{type:'geojson',data:data.yongjia ?? fc([])});
        map.addLayer({id:'yongjia-footprints',type:'fill',source:'yongjia-footprints',minzoom:14.8,paint:{'fill-color':['get','color'],'fill-outline-color':'#95827a','fill-opacity':.91}},'buildings');
        map.addLayer({id:'yongjia-fallback',type:'fill-extrusion',source:'yongjia-footprints',minzoom:14.8,layout:{visibility:'none'},paint:{'fill-extrusion-color':['get','color'],'fill-extrusion-height':['get','height']}});
        map.addSource('west-lake-landmarks',{type:'geojson',data:data.westLake ?? fc([])});
        map.addLayer({id:'west-lake-footprints',type:'fill',source:'west-lake-landmarks',minzoom:15.6,
          paint:{'fill-color':'#565667','fill-outline-color':'#504b57','fill-opacity':.83}},'buildings');
        map.addLayer({id:'west-lake-fallback',type:'fill-extrusion',source:'west-lake-landmarks',minzoom:15.6,layout:{visibility:'none'},
          paint:{'fill-extrusion-color':'#8a778f','fill-extrusion-height':['get','height']}});
        map.addSource('longhu-school-blocks',{type:'geojson',data:data.longhuSchool?.buildings ?? fc([]),tolerance:0,maxzoom:20});
        map.addLayer({id:'longhu-school-footprints',type:'fill',source:'longhu-school-blocks',minzoom:14.8,
          paint:{'fill-color':['get','color'],'fill-outline-color':'#88675b','fill-opacity':.83}},'buildings');
        map.addLayer({id:'longhu-school-fallback',type:'fill-extrusion',source:'longhu-school-blocks',minzoom:14.8,layout:{visibility:'none'},
          paint:{'fill-extrusion-color':['get','color'],'fill-extrusion-height':['get','height']}});
        map.addSource('zhangpu-no1-blocks',{type:'geojson',data:data.zhangpuNo1?.buildings ?? fc([]),tolerance:0,maxzoom:20});
        map.addLayer({id:'zhangpu-no1-footprints',type:'fill',source:'zhangpu-no1-blocks',minzoom:14.8,
          paint:{'fill-color':['get','color'],'fill-outline-color':'#a48778','fill-opacity':.89}},'buildings');
        map.addLayer({id:'zhangpu-no1-fallback',type:'fill-extrusion',source:'zhangpu-no1-blocks',minzoom:14.8,layout:{visibility:'none'},
          paint:{'fill-extrusion-color':['get','color'],'fill-extrusion-height':['get','height']}});
        if (data.fuqian) {
          map.addSource('fuqian-roofs',{type:'geojson',data:data.fuqian.buildings});
          map.addLayer({id:'fuqian-roofs',type:'fill',source:'fuqian-roofs',minzoom:14.8,paint:{'fill-color':['get','color'],'fill-opacity':.86}},'buildings');
          map.addLayer({id:'fuqian-fallback',type:'fill-extrusion',source:'fuqian-roofs',minzoom:14.8,layout:{visibility:'none'},
            paint:{'fill-extrusion-color':['get','color'],'fill-extrusion-height':['get','height'],'fill-extrusion-base':['get','base']}});
        }
        map.addSource('capture', { type:'geojson', data:fc([]) });
        map.addLayer({ id:'capture-line', type:'line', source:'capture', filter:['==',['geometry-type'],'LineString'], paint:{'line-color':isGame ? palette.route : '#e9ddff','line-width':4,'line-dasharray':[2,1]} });
        map.addLayer({ id:'capture-points', type:'circle', source:'capture', filter:['==',['geometry-type'],'Point'], paint:{'circle-radius':5,'circle-color':isGame ? '#fffdf9' : '#d1baff','circle-stroke-width':2,'circle-stroke-color':isGame ? palette.route : '#251b3e'} });
        map.setLight({ anchor:'map', color:'#fff7ed', intensity:.52, position:[1.5,235,46] });
        if (isGame) for (const {id,name,position,anchor,offset} of [
          {id:'lake',name:'西湖公园',position:[117.603663,24.117234],anchor:'top-right',offset:[-7,9]},
          {id:'mall',name:'新都',position:mallLngLat(0,40),anchor:'bottom-left',offset:[4,-14]},
          ...(data.yongjia ? [{id:'yongjia',name:YONGJIA_NAME,position:yongjiaLngLat(0,0),anchor:'top-left',offset:[5,6]}] : []),
          ...(data.zhangpuNo1 ? [{id:'no1',name:NO1_NAME,position:no1LngLat(-121,349),anchor:'top-right',offset:[-4,6]}] : []),
          ...(data.fuqian ? [{id:'fuqian',name:FUQIAN_STREET.name,position:fuqianLngLat(19,FUQIAN_STREET.z),anchor:'bottom',offset:[0,-7]}] : []),
        ]) {
          const node = document.createElement('span');
          node.className = 'town-landmark-art';
          node.dataset.landmark = id;
          node.innerHTML = `${TOWN_LANDMARK_ART[id]}<b>${name}</b>`;
          node.hidden = true;
          new maplibregl.Marker({element:node,anchor,offset}).setLngLat(position).addTo(map);
          overviewLandmarks.set(id,node);
        }
        const placeLabels = [...data.labels];
        if (isGame && data.westLake) placeLabels.push(...Object.values(WEST_LAKE).map(site=>({...site,kind:'landmark',minZoom:17.6,maxZoom:18.9})));
        if (isGame && data.longhuSchool) placeLabels.push({name:'龙湖中学',kind:'landmark',coordinates:schoolLngLat(-13,-98),minZoom:14.5,maxZoom:19.8});
        if (data.zhangpuNo1) placeLabels.push({name:NO1_NAME,kind:'landmark',coordinates:no1LngLat(-95,420),minZoom:14.8,maxZoom:18.4});
        if (data.fuqian) placeLabels.push(
          {name:FUQIAN_BRIDGE.name,kind:'landmark',coordinates:fuqianLngLat(FUQIAN_BRIDGE.x,FUQIAN_BRIDGE.z+18),minZoom:16.05,maxZoom:19.25},
          {name:FUQIAN_STREET.name,kind:'landmark',coordinates:fuqianLngLat(71,FUQIAN_STREET.z+24),minZoom:14.9,maxZoom:19.25},
        );
        for (const item of placeLabels) {
          const label = document.createElement('span');
          label.className = 'town-map-label'; label.textContent = item.name;
          label.dataset.kind = item.kind || 'place';
          const marker = new maplibregl.Marker({ element:label }).setLngLat(item.coordinates).addTo(map);
          labels.push({marker,name:item.name,minZoom:item.minZoom ?? (isGame ? 12.8 : 0),maxZoom:item.maxZoom ?? 17.6});
        }
        loaded = true;
        if (isGame && data.mall) import('./mall-model.js').then(({ createMallLayer }) => {
          map.addLayer(createMallLayer(() => showingMall),'capture-line');
          mallLayerReady=true;
          camera();
        }).catch(error => console.warn('商城模型未载入，使用简化建筑。',error));
        if (isGame && data.yongjia) import('./yongjia-model.js').then(({createYongjiaLayer})=>{
          map.addLayer(createYongjiaLayer(showYongjiaModel),'capture-line');
          yongjiaLayerReady = true;
          camera();
        }).catch(error=>console.warn('永嘉天地模型未载入，使用简化建筑。',error));
        if (isGame && data.westLake) import('./west-lake-model.js').then(({createWestLakeLayer})=>{
          map.addLayer(createWestLakeLayer(()=>map.getPitch()>3 && map.getZoom()>=westLakeDetailZoom),'capture-line');
          westLakeLayerReady = true;
          camera();
        }).catch(error => console.warn('西湖模型未载入，使用简化建筑。',error));
        if (isGame && data.longhuSchool) import('./longhu-school-model.js').then(({createLonghuSchoolLayer})=>{
          map.addLayer(createLonghuSchoolLayer(()=>map.getPitch()>3 && map.getZoom()>=schoolDetailZoom && schoolInView()),'capture-line');
          schoolLayerReady = true;
          camera();
        }).catch(error => console.warn('龙湖中学模型未载入，使用简化建筑。',error));
        if (isGame && data.zhangpuNo1) import('./zhangpu-no1-model.js').then(({createZhangpuNo1Layer})=>{
          map.addLayer(createZhangpuNo1Layer(showNo1Model),'capture-line');
          no1LayerReady = true;
          camera();
        }).catch(error => console.warn('漳浦一中模型未载入，使用简化建筑。',error));
        if (isGame && data.fuqian) import('./fuqian-model.js').then(({createFuqianLayer})=>{
          map.addLayer(createFuqianLayer(showFuqianModel),'capture-line');
          fuqianLayerReady = true;
          camera();
        }).catch(error => console.warn('府前唐街与网红桥模型未载入，使用简化建筑。',error));
        if (isGame) map.jumpTo(defaultGameView());
        else map.jumpTo({ center:[117.6107,24.115], zoom:15.6 });
        camera();updateFineGrid(); onReady(); resolve();
      } catch (error) { reject(error); }
    });
  });
  function setTerritoryGrid(grid, teams, filter = 'all', visible = true) {
    gridVisible=visible;
    const features=visible?grid.rectangles().filter(rect=>filter==='all'||rect.owner===filter).map(rect=>{
      const ring=rectangleCorners(rect).map(metersToLngLat);ring.push(ring[0]);
      return {type:'Feature',properties:{color:teams[rect.owner].color,cellAreaM2:CELL_AREA_M2},geometry:{type:'Polygon',coordinates:[ring]}};
    }):[];
    map.getSource('territories').setData(fc(features));
    const edgeGroups = new Map();
    if (visible) for (const edge of territoryDisplayEdges(grid, filter)) {
      const color = edge.owner ? (isGame ? teams[edge.owner].dark : teams[edge.owner].color) : (isGame ? palette.sharedEdge : '#e0edf3');
      if (!edgeGroups.has(color)) edgeGroups.set(color, []);
      edgeGroups.get(color).push(edge.points.map(metersToLngLat));
    }
    map.getSource('territory-boundaries').setData(fc([...edgeGroups].map(([color, coordinates]) => ({
      type:'Feature', properties:{color}, geometry:{type:'MultiLineString', coordinates},
    }))));
    if (isGame) {
      for (const [id, team] of Object.entries(teams)) {
        if (!team.anchor) continue;
        if (!territoryStickers.has(id)) {
          const node = document.createElement('span');
          node.className = 'territory-sticker';
          node.style.setProperty('--sticker-color', team.color);
          const emblem = document.createElement('span');
          emblem.className = `team-dot ${id}`;
          emblem.setAttribute('aria-hidden', 'true');
          const name = document.createElement('span');
          name.textContent = `${team.short}主场`;
          node.append(emblem, name);
          new maplibregl.Marker({ element: node }).setLngLat(toLngLat(team.anchor)).addTo(map);
          territoryStickers.set(id, { node, active: false });
        }
        const sticker = territoryStickers.get(id);
        sticker.active = visible && (filter === 'all' || filter === id) && grid.cellAtPlane(team.anchor)?.owner === id;
        sticker.node.hidden = !sticker.active || map.getZoom() >= 18.4 || map.getZoom() < COUNTY_ZOOM;
      }
    }
    document.getElementById(container).dataset.territoryCellCount=String(Object.values(grid.stats()).reduce((sum,t)=>sum+t.count,0));
    updateFineGrid();
  }
  function setRoute(points) {
    const features = points.map(p => ({ type:'Feature',properties:{},geometry:{type:'Point',coordinates:toLngLat(p)} }));
    if (points.length > 1) features.push({ type:'Feature',properties:{},geometry:{type:'LineString',coordinates:points.map(toLngLat)} });
    map.getSource('capture').setData(fc(features));
  }
  function setShops(next) {
    shops = next;
    for (const item of shopMarkers.values()) item.marker.remove();
    shopMarkers.clear();
    for (const shop of shops.filter(s => s.visible)) {
      const label = document.createElement('button'); label.className = 'custom-shop-marker';
      const dot = document.createElement('span'); dot.textContent=shop.category==='drink'?'◒':shop.category==='food'?'◈':shop.category==='sport'?'↗':'▰';
      const name = document.createElement('span'); name.textContent=shop.name;
      label.append(dot,name); label.title=shop.name;label.setAttribute('aria-label',`店铺：${shop.name}`);label.dataset.shopId=shop.id;
      label.addEventListener('click',event => { event.stopPropagation(); const content=document.createElement('strong'); content.textContent=shop.name; new maplibregl.Popup({offset:15}).setLngLat([shop.lng,shop.lat]).setDOMContent(content).addTo(map); });
      const marker = new maplibregl.Marker({ element:label, anchor:'bottom' }).setLngLat([shop.lng,shop.lat]).addTo(map);
      shopMarkers.set(shop.id,{marker,shop});
    }
    camera();
  }
  let lastShops='';
  async function refreshShops() { if(STATIC_PREVIEW)return;const response=await fetch('/api/shops'); if(!response.ok)throw new Error('店铺载入失败');const next=(await response.json()).shops,serialized=JSON.stringify(next);if(serialized!==lastShops){setShops(next);lastShops=serialized;} }
  return { map, setTerritoryGrid, setPlotLabels, setRoute, setShops, refreshShops,
    setLocation(fix,{center=false}={}) {
      if(!map.getSource('user-accuracy')) {
        map.addSource('user-accuracy',{type:'geojson',data:fc([])});
        map.addLayer({id:'user-accuracy-fill',type:'fill',source:'user-accuracy',paint:{'fill-color':'#3989ef','fill-opacity':.13}});
        map.addLayer({id:'user-accuracy-edge',type:'line',source:'user-accuracy',paint:{'line-color':'#3989ef','line-width':1.3,'line-opacity':.65}});
      }
      map.getSource('user-accuracy').setData(fc([{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[accuracyRing(fix)]}}]));
      if(!locationMarker) {
        const node=document.createElement('span');
        node.className='user-location-dot';node.setAttribute('role','img');node.setAttribute('aria-label','我的位置');
        locationMarker=new maplibregl.Marker({element:node,pitchAlignment:'viewport'}).setLngLat([fix.lng,fix.lat]).addTo(map);
      }
      locationMarker.setLngLat([fix.lng,fix.lat]);
      if(center) {
        cameraMode='3d';
        // Allow a real location outside the town map to be shown rather than
        // silently clamping it to the town (or even another province).
        map.setMaxBounds(null);
        map.easeTo({center:[fix.lng,fix.lat],zoom:17,pitch:56,bearing:0,duration:motionPreference.matches?0:650});
      }
    },
    clearLocation() {
      locationMarker?.remove();locationMarker=null;
      map.getSource('user-accuracy')?.setData(fc([]));
    },
    zoom(delta) { map.easeTo({zoom:map.getZoom()+delta,duration:400}); },
    reset() { cameraMode=isGame ? '3d' : 'auto';map.easeTo({...(isGame ? defaultGameView() : {center:[117.611,24.117],zoom:14,pitch:0,bearing:0}),duration:motionPreference.matches?0:500}); },
    scope() {
      const overview = countyView();
      if (!overview) return false;
      cameraMode = 'auto';
      map.easeTo({center:overview.center, zoom:overview.zoom, bearing:0, pitch:0, duration:550});
      return true;
    },
    enterTown() {
      cameraMode = 'auto';
      const destination = streetView();
      const overview = countyView();
      if (!overview || motionPreference.matches) { map.jumpTo(destination); return; }
      map.jumpTo({center:overview.center, zoom:overview.zoom, bearing:0, pitch:0});
      map.flyTo({...destination, duration:2600, curve:1.25, easing:t=>{
        const progress = Math.max(0,(t-.18)/.82);
        return progress*progress*(3-2*progress);
      }});
    },
    setMode(value) { cameraMode=value;map.jumpTo({pitch:targetPitch(map.getZoom())});camera(); },
    street() { cameraMode='auto';map.easeTo({...streetView(),duration:850}); },
    mall() {
      cameraMode='3d';
      const narrow=map.getContainer().clientWidth<600;
      map.easeTo({center:mallLngLat(narrow?-20:0,narrow?48:20),zoom:narrow?17.05:17.65,bearing:0,pitch:56,duration:motionPreference.matches?0:850});
    },
    yongjia() {
      cameraMode='yongjia';
      const narrow=map.getContainer().clientWidth<600;
      const zoom=narrow?16.95:17.65;
      map.easeTo({center:yongjiaLngLat(narrow?9:30,-20),zoom,bearing:0,pitch:targetPitch(zoom),duration:motionPreference.matches?0:850});
    },
    school() {
      cameraMode = '3d';
      const narrow = map.getContainer().clientWidth < 600;
      map.easeTo({center:SCHOOL_ORIGIN,zoom:narrow?17.12:17.85,bearing:0,pitch:56,duration:motionPreference.matches?0:850});
    },
    zhangpuNo1({gate = false} = {}) {
      cameraMode = 'no1';
      const narrow = map.getContainer().clientWidth < 600;
      const zoom = gate ? (narrow ? 18.56 : 19.02) : (narrow ? 16.24 : 17.05);
      const center = gate ? no1LngLat(NO1_GATE.x+(narrow ? 2 : 20),NO1_GATE.z+(narrow ? -16 : -9)) : no1LngLat(narrow ? -151 : -155,416);
      map.easeTo({center,zoom,bearing:0,pitch:targetPitch(zoom),duration:motionPreference.matches?0:850});
    },
    fuqian(place) {
      const narrow = map.getContainer().clientWidth < 600;
      const bridge = place === 'bridge';
      cameraMode = bridge ? 'fuqian-bridge' : 'fuqian-street';
      const viewWidth = map.getContainer().clientWidth;
      const zoom = bridge ? (narrow ? Math.min(18.02,18.02+Math.log2(viewWidth/390)) : 18.93) :
        (narrow ? Math.max(16.4,Math.min(16.66,16.66+Math.log2(viewWidth/390))) : 18.14);
      const zShift = narrow ? (bridge ? 22 : -58) : 11;
      const x = bridge ? FUQIAN_BRIDGE.x : (FUQIAN_STREET.west+FUQIAN_STREET.east)/2;
      const center = fuqianLngLat(x,(bridge ? FUQIAN_BRIDGE.z : FUQIAN_STREET.z)+zShift);
      map.easeTo({center,zoom,bearing:0,pitch:targetPitch(zoom),duration:motionPreference.matches?0:850});
    },
    playArea() {
      cameraMode = 'auto';
      const narrow = map.getContainer().clientWidth < 600;
      const view = map.cameraForBounds(OPEN_TOWN_EXTENT, {bearing:0, padding:narrow ? {top:145,bottom:90,left:24,right:50} : {top:100,bottom:90,left:55,right:65}});
      if (view) map.easeTo({...view,pitch:0,duration:motionPreference.matches?0:650});
    },
    westLake(place) {
      const site = WEST_LAKE[place];
      const gate = place === 'gate';
      const narrow = map.getContainer().clientWidth < 600;
      cameraMode = 'west-lake';
      westLakeFocus = place;
      const center = offsetWestLake(site.coordinates, gate ? (narrow ? 6 : 28) : 2, gate ? -2 : 3);
      const zoom = gate ? 19.1 : 18.95;
      map.easeTo({center,zoom,bearing:0,pitch:targetPitch(zoom),duration:motionPreference.matches?0:850});
    },
    fine() { cameraMode='2d';map.easeTo({center:[117.6107,24.114],zoom:20.2,bearing:0,pitch:0,duration:800}); },
    shops() { const shop=shops.find(s=>s.visible);if(!shop)return false;cameraMode='auto';map.easeTo({center:[shop.lng,shop.lat],zoom:Math.max(16.6,shop.minZoom),bearing:0,duration:800});return true; },
    captureMode(active) { document.getElementById(container).classList.toggle('map-capturing',active); }
  };
}
