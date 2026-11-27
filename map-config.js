// 未配置时展示可离线操作的示意地图，不申请定位权限。
// 真实地图：在高德开放平台申请 Web 端（JS API）Key，并配置自己的代理服务。
// securityProxy 必须以 /_AMapService 结尾，安全密钥应由代理服务器保存。
// 不要在这里填写 Web 服务 Key、账号密码或服务端安全密钥。
window.MAP_CONFIG = Object.freeze({
  amapKey: '',
  securityProxy: '',
  center: null, // 确认县城后填写 GCJ-02 坐标：[经度, 纬度]
  zoom: 14,
  placeName: '',
});
