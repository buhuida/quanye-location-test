import { isInPlayArea, lngLatToPlane } from './territory-grid.js';

// Browser coordinates and our OSM basemap both use WGS84. Never apply the
// GCJ-02 offset used by some Chinese map providers to these coordinates.
export function locationFix(position) {
  const {longitude,latitude,accuracy} = position.coords;
  if (![longitude,latitude,accuracy].every(Number.isFinite) || Math.abs(longitude)>180 || Math.abs(latitude)>90 || accuracy<0) {
    throw new Error('手机返回的位置无效，请重新定位。');
  }
  return {lng:longitude,lat:latitude,accuracy,timestamp:position.timestamp,inPlayArea:isInPlayArea(lngLatToPlane([longitude,latitude]))};
}

export function accuracyRing({lng,lat,accuracy}) {
  const angular=accuracy/6371008.8, phi=lat*Math.PI/180, lambda=lng*Math.PI/180;
  return Array.from({length:65},(_,i)=>{
    const bearing=i%64*Math.PI/32;
    const p=Math.asin(Math.sin(phi)*Math.cos(angular)+Math.cos(phi)*Math.sin(angular)*Math.cos(bearing));
    const l=lambda+Math.atan2(Math.sin(bearing)*Math.sin(angular)*Math.cos(phi),Math.cos(angular)-Math.sin(phi)*Math.sin(p));
    return [l*180/Math.PI,p*180/Math.PI];
  });
}

export function attachLocationControl({button,status,getMap}) {
  let watch=null,active=false,requestId=0;
  const message=text=>{ status.textContent=text; status.hidden=false; };
  function stop() {
    requestId++;
    if(watch!==null) navigator.geolocation.clearWatch(watch);
    watch=null; active=false;
    button.setAttribute('aria-pressed','false');
    button.setAttribute('aria-label','定位到我');
    button.removeAttribute('aria-busy');
  }
  button.addEventListener('click',()=>{
    if(active) {stop();getMap()?.clearLocation();message('定位已关闭');return;}
    if(!getMap()) {message('地图正在载入，请稍后再定位。');return;}
    if(!window.isSecureContext) {message('手机定位需要 HTTPS 网址，局域网 HTTP 地址无法申请权限。');return;}
    if(!navigator.geolocation) {message('此浏览器不支持定位，请用手机系统浏览器打开。');return;}
    active=true;
    const id=++requestId;
    let first=true;
    button.setAttribute('aria-pressed','true');
    button.setAttribute('aria-label','关闭实时定位');
    button.setAttribute('aria-busy','true');
    message('正在申请定位，请允许浏览器使用位置…');
    watch=navigator.geolocation.watchPosition(position=>{
      if(id!==requestId)return;
      try {
        const fix=locationFix(position);
        getMap().setLocation(fix,{center:first});first=false;
        button.removeAttribute('aria-busy');
        const precision=Math.max(1,Math.round(fix.accuracy));
        message(`定位误差约 ${precision} 米 · ${fix.inPlayArea?'试玩范围内':'试玩范围外'}${fix.accuracy>50?' · 建议到室外再试':''}`);
      } catch(error) {stop();message(error.message);}
    },error=>{
      if(id!==requestId)return;
      if(error.code===1) {
        stop();getMap()?.clearLocation();
        message('定位权限未开启，请在浏览器的网站设置中允许位置权限。');
      } else {
        getMap()?.clearLocation();first=true;
        button.removeAttribute('aria-busy');
        message(error.code===2?'暂时无法获取位置，正在重试；请打开手机定位并到室外。':'定位超时，正在等待新位置；请到室外再试。');
      }
    },{enableHighAccuracy:true,maximumAge:0,timeout:20000});
  });
  // Leaving/backgrounding the page stops the watch. Resume only on another tap.
  const pause=()=>{if(active){stop();getMap()?.clearLocation();message('定位已暂停，点击定位按钮继续。');}};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('pagehide',pause);
}
