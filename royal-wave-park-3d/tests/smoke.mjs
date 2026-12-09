// Kiểm thử khói toàn module trong Chromium headless (WebGL SwiftShader).
// Cần http server tại gốc dự án: npm run serve  →  node tests/smoke.mjs [http://localhost:8080]
import assert from 'node:assert/strict';
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs')); }
const base = process.argv[2] || 'http://localhost:8080';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
async function open(q) {
  const p = await b.newPage({ viewport: { width: 1000, height: 600 } });
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(`${base}/preview/index.html${q}`); await p.waitForFunction(() => window.__RWP_READY__, null, { timeout: 180000 }); return p;
}
const ok = (name) => console.log('  ✓', name);

const p = await open('?mode=apartment');
const r1 = await p.evaluate(() => {
  const P = window.park; const L = P.layout;
  return {
    features: P.catalog.features.length, objects: P.objects.size, detail: P.detailState, palms: P.stats.palms,
    peakY: P.getHeightAt(...L.mountain.peak), lagoonY: P.getHeightAt(0, -112), geoSet: P.geo.isSet,
    bridgeY: (() => { const pth = P.getFeature('BR_EAST').path; const m = pth[Math.floor(pth.length / 2)]; return P.getHeightAt(m[0], m[1]); })(),
  };
});
assert.equal(r1.features, 68); assert.equal(r1.detail, 'none'); assert.equal(r1.geoSet, false);
const ground0 = await p.evaluate(() => { const P = window.park; return P.getHeightAt(...P.layout.mountain.peak) - P.mountain.field.sample(...P.layout.mountain.peak); }); assert.ok(Math.abs(r1.peakY - ground0 - 30) < 0.05, 'đỉnh núi = 30 m so với nền: ' + (r1.peakY - ground0)); ok(`dựng lớp xa: ${r1.objects} đối tượng, ${r1.palms} cây, đỉnh núi ${r1.peakY.toFixed(2)} m trên mặt hồ = 30 m trên nền`);
assert.ok(r1.bridgeY > 2, 'sàn cầu cao hơn mặt nước: ' + r1.bridgeY); ok(`giữa cầu BR_EAST cao ${r1.bridgeY.toFixed(2)} m`);

// GIS chưa đặt → phải báo lỗi; điểm khống chế → hiệu chỉnh
const r2 = await p.evaluate(() => {
  const P = window.park; let threw = false; try { P.localToLonLat(0, 0); } catch { threw = true; }
  // điểm khống chế GIẢ LẬP (chỉ kiểm tra toán học, không phải toạ độ thật)
  const G = new P.geo.constructor({ originLat: 20.9, originLon: 105.9, rotationDeg: 33 });
  const pairs = [[-400, -150], [420, -160], [430, 160], [-410, 150]].map(([x, z]) => { const q = G.localToLonLat(x, z); return { local: [x, z], lonLat: [q.lon, q.lat] }; });
  const fit = P.calibrateFromControlPoints(pairs); const gj = P.toGeoJSON();
  const r = { threw, rms: fit.rmsM, rot: P.geo.rotationDeg, gj: gj.features.length };
  P.geo.set({}); P.catalog.geoReference = { ...P.catalog.geoReference, status: 'NOT_SET', originLat: null, originLon: null, rotationDeg: null, controlPoints: [] };
  return r;
});
assert.ok(r2.threw); assert.ok(r2.rms < 0.01 && Math.abs(r2.rot - 33) < 1e-3); ok(`GIS: lỗi khi chưa đặt, khớp điểm khống chế RMS ${r2.rms.toExponential(1)} m, GeoJSON ${r2.gj} đối tượng`);

// hiệu chỉnh công trình + đường bao bể (hồi quy lỗi pools.status)
const r3 = await p.evaluate(async () => {
  const P = window.park; const o = P.getObject('SLIDE_TORNADO'); const x0 = o.position.x;
  P.setFeatureTransform('SLIDE_TORNADO', { dx: 5, dz: -2, rotY: 0.3 }); const moved = o.position.x - x0;
  const poly = P.layout.pools.P05.polygon.map(([x, z]) => [x + 3, z]); await P.setLayoutPolygon('pool:P05', poly);
  const kept = P.getObject('SLIDE_TORNADO').position.x - P.getObject('SLIDE_TORNADO').userData.basePosition.x;
  return { moved, kept, poolKeys: Object.keys(P.layout.pools), pools: P.water.group.children.length, cal: Object.keys(P.exportCalibration().overrides) };
});
assert.equal(r3.moved, 5); assert.equal(r3.kept, 5); assert.deepEqual(r3.poolKeys, ['P01', 'P02', 'P03', 'P04', 'P05', 'P06']); assert.equal(r3.pools, 7);
ok('hiệu chỉnh công trình giữ sau khi dựng lại; sửa đường bao bể không làm hỏng danh sách bể');

// lớp chi tiết lười + GLB
const r4 = await p.evaluate(async () => { const P = window.park; await P.loadDetail(); const g = await P.exportGLB({ lod: 'detail' }); return { state: P.detailState, furn: P.stats.furniture, glb: g.byteLength }; });
assert.equal(r4.state, 'loaded'); assert.ok(r4.glb > 100000); ok(`lớp chi tiết: ${JSON.stringify(r4.furn)}; GLB chi tiết ${(r4.glb / 1e6).toFixed(2)} MB`);

// camera ngang tầm mắt + hiệu chỉnh UI
const r5 = await p.evaluate(() => { window.rig.setMode('eye'); window.camera.position.set(-232, 50, 84); window.rig.update(1); const y = window.camera.position.y; window.rig.setMode('flycam'); return { y, ground: window.park.getHeightAtWorld(window.camera.position) }; });
assert.ok(Math.abs(r5.y - (r5.ground + 1.65)) < 0.6, JSON.stringify(r5)); ok(`camera ngang tầm mắt bám nền (${r5.y.toFixed(2)} m)`);
await p.close();

const p2 = await open('?catalog=park-priority&mode=apartment');
const r6 = await p2.evaluate(() => window.park.catalog.layoutReport);
assert.equal(r6.strategy, 'park'); assert.equal(r6.areasHa.parkBoundary.model, 18); ok(`phương án ưu tiên 18 ha: Laguna ${r6.areasHa.lagoon.model} ha`);
await p2.close(); await b.close();
assert.deepEqual(errors, [], 'lỗi trang: ' + errors.join('\n'));
console.log('smoke OK');
