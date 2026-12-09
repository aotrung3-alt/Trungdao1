// node tests/geo.test.mjs – kiểm thử chuyển đổi GIS & hiệu chỉnh điểm khống chế (dữ liệu GIẢ LẬP chỉ để test toán học)
import assert from 'node:assert/strict';
import { GeoReference } from '../src/geo.js';

// 1) chưa đặt geoReference → phải báo lỗi (không tự suy diễn)
assert.throws(() => new GeoReference().localToLonLat(0, 0), /chưa có geoReference/);

// 2) khứ hồi local ↔ WGS84 với góc xoay bất kỳ
const g = new GeoReference({ originLat: 10, originLon: 100, originAltM: 2, rotationDeg: 37 });
for (const [x, z] of [[0, 0], [500, -120], [-330, 170]]) {
  const q = g.localToLonLat(x, z, 5); const r = g.lonLatToLocal(q.lon, q.lat, q.alt);
  assert.ok(Math.hypot(r.x - x, r.z - z) < 1e-6, 'roundtrip'); assert.ok(Math.abs(r.y - 5) < 1e-9);
}
// 3) rotationDeg = 0 → -Z local là hướng Bắc: điểm (0,-100) phải nằm phía Bắc gốc
const g0 = new GeoReference({ originLat: 10, originLon: 100, rotationDeg: 0 });
assert.ok(g0.localToLonLat(0, -100).lat > 10 && Math.abs(g0.localToLonLat(0, -100).lon - 100) < 1e-12);
// rotationDeg = 90 → "lên bản đồ" hướng Đông
const g90 = new GeoReference({ originLat: 10, originLon: 100, rotationDeg: 90 });
assert.ok(g90.localToLonLat(0, -100).lon > 100);

// 4) hiệu chỉnh từ điểm khống chế: sinh điểm từ 1 phép biến đổi đã biết rồi khôi phục
const truth = new GeoReference({ originLat: 10.5, originLon: 106.2, rotationDeg: 212.5 });
const pts = [[-400, -150], [420, -160], [430, 160], [-410, 150], [0, 0]].map(([x, z]) => { const q = truth.localToLonLat(x, z); return { local: [x, z], lonLat: [q.lon, q.lat] }; });
const fit = GeoReference.fromControlPoints(pts);
assert.ok(fit.rmsM < 0.01, 'rms ' + fit.rmsM);
assert.ok(Math.abs(fit.geo.rotationDeg - 212.5) < 1e-4, 'rot ' + fit.geo.rotationDeg);
assert.ok(Math.abs(fit.geo.originLat - 10.5) < 1e-8 && Math.abs(fit.geo.originLon - 106.2) < 1e-8);
// 5) có tỷ lệ
const sc = new GeoReference({ originLat: 10.5, originLon: 106.2, rotationDeg: 15, scale: 0.93 });
const pts2 = [[-400, -150], [420, -160], [430, 160]].map(([x, z]) => { const q = sc.localToLonLat(x, z); return { local: [x, z], lonLat: [q.lon, q.lat] }; });
const fit2 = GeoReference.fromControlPoints(pts2, { allowScale: true });
assert.ok(Math.abs(fit2.geo.scale - 0.93) < 1e-6 && fit2.rmsM < 0.01);
console.log('geo tests OK');

// 6) ma trận đặt module vào sa bàn ENU (X=Đông, Z=Nam) khớp với chuyển đổi WGS84
const THREE = await import('three');
const { RoyalWavePark3D } = await import('../src/RoyalWavePark3D.js');
const geo = new GeoReference({ originLat: 20.95, originLon: 105.98, originAltM: 3, rotationDeg: 128 });
const M = RoyalWavePark3D.prototype.getPlacementMatrix.call({ geo }, { sceneOriginLon: 105.975, sceneOriginLat: 20.955, sceneOriginAltM: 0 });
const scene0 = new GeoReference({ originLat: 20.955, originLon: 105.975, rotationDeg: 0 });
for (const [x, z] of [[0, 0], [300, -100], [-250, 140]]) {
  const v = new THREE.Vector3(x, 0, z).applyMatrix4(M); const q = geo.localToLonLat(x, z); const e = scene0.lonLatToLocal(q.lon, q.lat);
  assert.ok(Math.hypot(v.x - e.x, v.z - e.z) < 0.02, `placement ${v.x},${v.z} vs ${e.x},${e.z}`); assert.ok(Math.abs(v.y - 3) < 1e-9);
}
console.log('placement matrix OK');
