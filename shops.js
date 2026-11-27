import { createTownMap, toLngLat } from './map-3d.js';
const $ = selector => document.querySelector(selector);
let token = '', records = [], editingVersion = null, townMap, selectionMarker;
const fields = ['name','lng','lat','category','visible','minzoom','note'];
const feedback = (message, error = false) => { $('#shop-feedback').textContent=message;$('#shop-feedback').style.color=error?'#efa6b2':'#b9cba6'; };
async function api(path, options = {}) {
  const response=await fetch(path,{...options,headers:{'Content-Type':'application/json','X-Admin-Token':token,...options.headers}});
  const body=await response.json(); if(!response.ok) throw new Error(body.error || '请求失败'); return body;
}
function selectLocation(lng,lat) {
  $('#shop-lng').value=Number(lng).toFixed(7);$('#shop-lat').value=Number(lat).toFixed(7);
  if (townMap) { selectionMarker?.remove();selectionMarker=new maplibregl.Marker({color:'#c3f569',draggable:true}).setLngLat([lng,lat]).addTo(townMap.map);selectionMarker.on('dragend',()=>{const p=selectionMarker.getLngLat();$('#shop-lng').value=p.lng.toFixed(7);$('#shop-lat').value=p.lat.toFixed(7);}); }
}
function reset() { $('#shop-form').reset();$('#shop-id').value='';editingVersion=null;$('#delete-shop').hidden=true;selectionMarker?.remove();feedback('先点击地图选位置，再填写店铺名。'); }
function edit(shop) {
  $('#shop-id').value=shop.id;editingVersion=shop.version;
  for(const field of fields) {const input=$(`#shop-${field}`);const value=field==='minzoom'?shop.minZoom:shop[field];if(field==='visible')input.checked=value;else input.value=value;}
  selectLocation(shop.lng,shop.lat);townMap?.map.easeTo({center:[shop.lng,shop.lat],zoom:16,duration:500});$('#delete-shop').hidden=false;feedback('正在修改店铺，保存后地图会更新。');$('#shop-name').focus();
}
async function refresh() {
  records=(await api('/api/admin/shops')).shops;
  const list=$('#shop-list');list.replaceChildren();
  if(!records.length) { const p=document.createElement('p');p.className='empty';p.textContent='尚未添加店铺。添加后，放大到街区即可显示店名。';list.appendChild(p); }
  for(const shop of records) {
    const row=document.createElement('div');row.className='shop-row';row.dataset.shopId=shop.id;
    const info=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('small');name.textContent=shop.name;meta.textContent=`${shop.visible?'显示中':'已隐藏'} · 层级 ${shop.minZoom}`;info.append(name,meta);
    const button=document.createElement('button');button.textContent='编辑';button.addEventListener('click',()=>edit(shop));row.append(info,button);list.appendChild(row);
  }
  townMap?.setShops(records);
}
async function connect() {
  try { const response=await fetch('/api/admin/session');const session=await response.json();if(!response.ok){$('#auth-panel').hidden=false;feedback('请填写管理令牌后进入管理。');return;}token=session.token;await refresh();$('#save-shop').disabled=false;feedback('已连接本机管理接口。先在地图点选位置。'); }
  catch(error){feedback(error.message,true);}
}
$('#admin-login').addEventListener('click',async()=>{token=$('#admin-token').value.trim();try{await refresh();$('#auth-panel').hidden=true;$('#admin-token').value='';$('#save-shop').disabled=false;feedback('已验证，可以管理店铺。');}catch(error){feedback(error.message,true);}});
$('#shop-form').addEventListener('submit',async event=>{
  event.preventDefault();if(!token)return;$('#save-shop').disabled=true;
  const data={name:$('#shop-name').value,lng:Number($('#shop-lng').value),lat:Number($('#shop-lat').value),category:$('#shop-category').value,minZoom:Number($('#shop-minzoom').value),visible:$('#shop-visible').checked,note:$('#shop-note').value};
  try {const id=$('#shop-id').value;const result=await api(id?`/api/admin/shops/${id}`:'/api/admin/shops',{method:id?'PATCH':'POST',headers:id?{'If-Match':String(editingVersion)}:{},body:JSON.stringify(data)});await refresh();edit(result.shop);feedback('已保存。玩家地图会在 10 秒内更新，刷新后也会保留。');}
  catch(error){feedback(error.message,true);}finally{$('#save-shop').disabled=false;}
});
$('#delete-shop').addEventListener('click',async()=>{const id=$('#shop-id').value;if(!id||!window.confirm('确定删除这家店铺？地图上的名称也会移除。'))return;try{await api(`/api/admin/shops/${id}`,{method:'DELETE',headers:{'If-Match':String(editingVersion)}});reset();await refresh();feedback('店铺已删除。');}catch(error){feedback(error.message,true);}});
$('#new-shop').addEventListener('click',reset);
$('#refresh-shops').addEventListener('click',()=>refresh().then(()=>feedback('列表已刷新。')).catch(error=>feedback(error.message,true)));
$('#editor-overview').addEventListener('click',()=>{townMap?.setMode('2d');townMap?.map.fitBounds([[117.588,24.098],[117.637,24.139]],{padding:30});});
$('#editor-street').addEventListener('click',()=>townMap?.street());
try{townMap=await createTownMap({container:'shop-map',mode:'admin',onClick:point=>{const [lng,lat]=toLngLat(point);selectLocation(lng,lat);feedback('位置已选择。填写店铺名称后点击保存。');}});await connect();}
catch(error){feedback(`地图载入失败：${error.message}。仍可输入坐标管理店铺。`,true);await connect();}
