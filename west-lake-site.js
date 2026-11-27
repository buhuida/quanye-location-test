// The entrances and tower have no named survey points in the local map data.
// The gate is aligned with the east access walk, and the tower with the island shore.
export const WEST_LAKE = {
  gate: {
    name: '西湖东门', coordinates: [117.60655, 24.116718],
    width: 25, depth: 11, height: 9.5, facing: 90,
    scale: [1.42, 1.32, 1.18],
  },
  tower: {
    name: '湖边楼阁', coordinates: [117.604638, 24.118371],
    width: 21, depth: 19, height: 34, facing: -90,
  },
};

export function offsetWestLake([lng, lat], east, north) {
  const metersPerDegree = Math.PI / 180 * 6378137;
  return [lng + east / (metersPerDegree * Math.cos(lat * Math.PI / 180)), lat + north / metersPerDegree];
}

export function westLakeFootprint({ coordinates, width, depth, facing, scale = [1, 1, 1] }) {
  const angle = facing * Math.PI / 180;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  return [[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([side,front]) => {
    const x = side * width/2 * scale[0], z = front * depth/2 * scale[2];
    return offsetWestLake(coordinates, x*cos + z*sin, x*sin - z*cos);
  });
}
