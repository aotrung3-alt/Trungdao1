// Sinh data/catalog.json từ toạ độ dò trên bản đồ chính thức (tools/map-trace.mjs)
// 1) Nắn phối cảnh bản đồ bằng homography 4 góc → hình chữ nhật đơn vị
// 2) Đổi ra mét theo tỷ lệ cạnh MAP_ASPECT (GIẢ ĐỊNH, cần hiệu chỉnh theo vệ tinh)
// 3) Khớp diện tích với thông số kiểm soát: Laguna 9.3 ha, 6 bể sóng 5.4 ha, Sandy Park 1 ha
// 4) Báo cáo sai lệch (đặc biệt tổng 18 ha) – KHÔNG ép số liệu mâu thuẫn
// Chạy: node tools/build-layout.mjs
import fs from 'node:fs';
import { MAP_IMAGE, PLATE_CORNERS, POLYGONS, BRIDGES, POINTS } from './map-trace.mjs';
import { FEATURES } from './features.mjs';

const SPEC = { parkHa: 18, lagoonHa: 9.3, wavePoolsHa: 5.4, mountainHeightM: 30, waterfallHeightM: 15, sandyParkHa: 1.0 };
const MAP_ASPECT = 2.9; // dài/rộng của đế công viên sau khi nắn — GIẢ ĐỊNH (bản đồ là tranh phối cảnh)

// ---------- homography (DLT 4 điểm) ----------
function solve(A, b) { // Gauss
  const n = b.length; const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const h = solve(A, b); return [...h, 1];
}
const H = homography(PLATE_CORNERS, [[0, 0], [1, 0], [1, 1], [0, 1]]);
const toUnit = ([x, y]) => { const w = H[6] * x + H[7] * y + 1; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };

// ---------- hình học ----------
const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a) / 2; };
const centroid = (p) => { let a = 0, cx = 0, cy = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; const c = x1 * y2 - x2 * y1; a += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c; } a /= 2; return [cx / (6 * a), cy / (6 * a)]; };
const scaleAbout = (p, c, k) => p.map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]);
const r2 = (v) => Math.round(v * 100) / 100;
const R = (p) => p.map(([x, y]) => [r2(x), r2(y)]);

// đơn vị → mét (gốc tại tâm đế công viên), X = phải bản đồ, Z = xuống bản đồ
function makeMeter(sx, sz) { return ([u, v]) => [(u - 0.5) * sx, (v - 0.5) * sz]; }

// Bước 1: kích thước sơ bộ theo 18 ha + aspect
let D0 = Math.sqrt((SPEC.parkHa * 1e4) / MAP_ASPECT), W0 = D0 * MAP_ASPECT;
const conv0 = (pts) => pts.map(toUnit).map(makeMeter(W0, D0));
const lagoonArea = (s) => (area(conv0(POLYGONS.lagoonOuter)) - area(conv0(POLYGONS.island))) * s * s;
// Bước 2: hệ số tỷ lệ chung k sao cho Laguna = 9.3 ha
// Chiến lược tỷ lệ chung (bản đồ minh hoạ KHÔNG thể khớp đồng thời 18 ha & 9.3 ha – xem layoutReport):
//   lagoon (mặc định): Laguna = 9.3 ha  → data/catalog.json
//   park             : ranh giới = 18 ha → data/catalog.park-priority.json   (node tools/build-layout.mjs --strategy=park)
const STRATEGY = (process.argv.find((a) => a.startsWith('--strategy=')) || '--strategy=lagoon').split('=')[1];
const kGlobal = STRATEGY === 'park'
  ? Math.sqrt((SPEC.parkHa * 1e4) / area(conv0(POLYGONS.parkBoundary)))
  : Math.sqrt((SPEC.lagoonHa * 1e4) / lagoonArea(1));
const W = W0 * kGlobal, D = D0 * kGlobal;
const toM = (pts) => pts.map(toUnit).map(makeMeter(W, D));
const ptM = (p) => toM([p])[0].map(r2);

const park = toM(POLYGONS.parkBoundary), lagoonOuter = toM(POLYGONS.lagoonOuter), island = toM(POLYGONS.island);
// Bước 3: 6 bể — giữ tỷ lệ tương đối theo bản đồ, nhân chung để tổng = 5.4 ha
const poolsRaw = Object.fromEntries(Object.entries(POLYGONS.pools).map(([k, v]) => [k, toM(v.pts)]));
const poolsRawSum = Object.values(poolsRaw).reduce((s, p) => s + area(p), 0);
// phương án 'park': giữ kích thước bể theo bản đồ (phóng tới 5.4 ha sẽ làm bể chồng lên núi và nhau)
const kPools = STRATEGY === 'park' ? 1 : Math.sqrt((SPEC.wavePoolsHa * 1e4) / poolsRawSum);
const pools = {};
for (const [k, p] of Object.entries(poolsRaw)) {
  const c = centroid(p); const scaled = scaleAbout(p, c, kPools);
  pools[k] = { polygon: R(scaled), areaM2: Math.round(area(scaled)), waveOrigin: ptM(POLYGONS.pools[k].waveOrigin).map((v, i) => r2(c[i] + (v - c[i]) * kPools)) };
}
// Sandy Park 1 ha
const sp0 = toM(POLYGONS.sandyParkCandidate); const kSp = Math.sqrt(1e4 * SPEC.sandyParkHa / area(sp0));
const sandy = scaleAbout(sp0, centroid(sp0), kSp);

const report = {
  mapAspectAssumed: MAP_ASPECT,
  parkExtentM: { widthX: r2(W), depthZ: r2(D) },
  strategy: STRATEGY,
  globalScaleSource: STRATEGY === 'park' ? 'Ranh giới công viên = 18 ha (Laguna nhỏ hơn thông số)' : 'Hồ Laguna = 9.3 ha (ưu tiên đường bao hồ khi nhìn từ căn hộ)',
  areasHa: {
    parkBoundary: { model: r2(area(park) / 1e4), spec: SPEC.parkHa },
    lagoon: { model: r2((area(lagoonOuter) - area(island)) / 1e4), spec: SPEC.lagoonHa },
    island: { model: r2(area(island) / 1e4), spec: null },
    wavePoolsTotal: { model: r2(Object.values(pools).reduce((s, p) => s + p.areaM2, 0) / 1e4), spec: SPEC.wavePoolsHa },
    sandyPark: { model: r2(area(sandy) / 1e4), spec: SPEC.sandyParkHa },
  },
  poolScaleFactorVsMap: r2(kPools),
  notes: [],
};
const landHa = report.areasHa.parkBoundary.model - report.areasHa.lagoon.model;
if (STRATEGY === 'park') report.notes.push(`PHƯƠNG ÁN ƯU TIÊN RANH GIỚI 18 ha: Laguna chỉ còn ${report.areasHa.lagoon.model} ha (thông số 9.3 ha).`);
else report.notes.push(`Đế công viên theo bản đồ sau khi khớp Laguna 9.3 ha = ${report.areasHa.parkBoundary.model} ha (thông số 18 ha). Sai lệch do bản đồ là tranh minh hoạ, cần đối chiếu ranh giới 18 ha trên ảnh vệ tinh/CAD.`);
if (STRATEGY === 'park') report.notes.push(`Bể sóng giữ kích thước theo bản đồ (tổng ${report.areasHa.wavePoolsTotal.model} ha, thông số 5.4 ha) để không chồng lên núi.`); else report.notes.push(`Bể sóng trên bản đồ vẽ nhỏ hơn thực tế: phải phóng ${r2(kPools)} lần (tuyến tính) để đạt 5.4 ha. Hình dạng giữ theo bản đồ, kích thước = MÔ PHỎNG.`);
report.notes.push(`Kiểm tra cân đối: 18 − 9.3 − 5.4 = 3.3 ha cho toàn bộ đất (vành ngoài, bãi cát đảo, núi, Sandy Park 1 ha, công trình). Mô hình hiện có ${r2(landHa)} ha đất trong đế → cần xác nhận phạm vi "18 ha" (có/không gồm bãi xe, nhà hàng ngoài đế).`);
report.notes.push('Hướng Bắc: CHƯA CÓ DỮ LIỆU — trục -Z = hướng "lên" của bản đồ, không phải hướng Bắc.');

const points = Object.fromEntries(Object.entries(POINTS).map(([k, v]) => [k, ptM(v)]));
const bridges = Object.fromEntries(Object.entries(BRIDGES).map(([k, v]) => [k, { path: R(toM(v.pts)), mapNote: v.mapNote }]));

const catalog = {
  $schema: './catalog.schema.json',
  module: 'RoyalWavePark3D',
  version: '1.0.0',
  generated: new Date().toISOString().slice(0, 10),
  project: { name: 'Royal Wave Park (VinWonders Wave Park / Wonder Wave Park)', site: 'Vinhomes Ocean Park 2', client: 'Trung Đào Property – sa bàn ảo Masteri Grand Coast' },
  units: 'meter', upAxis: 'Y',
  localFrame: {
    origin: 'Tâm đế công viên trên bản đồ chính thức (sau nắn phối cảnh)',
    axisX: 'Hướng sang PHẢI của bản đồ chính thức',
    axisZ: 'Hướng XUỐNG của bản đồ chính thức (+Z); -Z = hướng "lên" bản đồ',
    north: null, northStatus: 'UNKNOWN – không tự suy diễn; đặt qua geoReference.rotationDeg hoặc calibrateFromControlPoints()',
  },
  geoReference: { status: 'NOT_SET', crs: 'EPSG:4326 (WGS84) ↔ local ENU tangent plane', originLat: null, originLon: null, originAltM: null, rotationDeg: null, scale: 1, controlPoints: [] },
  spec: SPEC,
  sourceDocuments: [
    { id: 'MAP', file: MAP_IMAGE.file, use: 'vị trí tương đối mọi hạng mục, hình dạng hồ/đảo/bể' },
    { id: 'FLY_BRIDGE', file: 'reference/flycam-bridge-topdown.jpg', use: 'cầu khung vòng tròn, sàn uốn lượn, quảng trường xoắn ốc đầu cầu' },
    { id: 'FLY_POOLS', file: 'reference/flycam-wavepools-topdown.jpg', use: 'hình dạng bể sóng, dải màu bãi thoải, núi đá dạng nhánh, ô dù' },
    { id: 'PHOTO_TUNNEL', file: 'reference/photo-bridge-tunnel-arch.jpg', use: 'cầu vòm ống tấm màu, nhà hàng mái lá, núi + cột Hoàng Gia + thác' },
    { id: 'PHOTO_HOOP', file: 'reference/photo-bridge-hoop-sunset.jpg', use: 'cầu khung cột màu + vòng, nhà hàng mái lá ven hồ, hoàng hôn' },
  ],
  layoutReport: report,
  layout: {
    parkBoundary: { polygon: R(park), status: 'map-derived', calibration: 'required' },
    lagoonOuter: { polygon: R(lagoonOuter), status: 'map-derived, scaled to 9.3 ha', calibration: 'required' },
    island: { polygon: R(island), status: 'map-derived', calibration: 'required' },
    mountain: { polygon: R(toM(POLYGONS.mountain)), peak: ptM(POLYGONS.mountainPeak), heightM: SPEC.mountainHeightM, status: 'footprint map-derived, height = spec 30 m' },
    stormyBayBasin: { polygon: R(toM(POLYGONS.stormyBayBasin)), status: 'map-derived' },
    sandyPark: { polygon: R(sandy), areaM2: Math.round(area(sandy)), status: 'POSITION UNCONFIRMED – vị trí ứng viên, diện tích = spec 1 ha' },
    pools,
    bridges,
    points,
  },
  features: FEATURES(points, pools, bridges),
  calibration: { overrides: {}, note: 'dx/dz/rotY/scale theo từng featureId, áp dụng lúc runtime; xuất bằng park.exportCalibration()' },
};
fs.writeFileSync(new URL(STRATEGY === 'park' ? '../data/catalog.park-priority.json' : '../data/catalog.json', import.meta.url), JSON.stringify(catalog, null, 1));
console.log(JSON.stringify(report, null, 2));
