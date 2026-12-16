// Chụp ảnh kiểm tra các mô-đun. Chạy: node tools/render.mjs [dsf] [lọc-tên]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
// Playwright cài sẵn toàn cục trong môi trường; nếu cần: npm i -D playwright
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DSF = Number(process.argv[2] || 1);
const FILTER = process.argv[3] || '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(0);
const port = server.address().port;

// Toạ độ: M1/M3/M4 rộng 21,6 m, mặt đứng z=0 hướng +Z. M2 cung từ (0,0,0) tới (4,5;0;-4,5).
export const SHOTS = [
  { name: 'm1_chinh_dien', kind: 'M1', eye: [10.8, 5.4, 75], target: [10.8, 5.4, 0], fov: 20, label: 'M1 · Mặt đứng thẳng · chính diện' },
  { name: 'm1_goc_cheo', kind: 'M1', eye: [34, 12, 28], target: [10.8, 5.4, -0.5], fov: 35, label: 'M1 · góc chéo' },
  { name: 'm1_can_logia_trong', kind: 'M1', eye: [3.35, 3.6 + 0.3 + 1.6, -0.35], target: [6.6, 4.5, -1.5], fov: 78, label: 'M1 · đứng trong lô gia tầng giữa (mắt 1,6 m)' },
  { name: 'm1_can_logia_ngoai', kind: 'M1', eye: [8.0, 5.9, 4.2], target: [4.6, 4.6, -1.2], fov: 55, label: 'M1 · cận lô gia từ ngoài' },
  { name: 'm1_goc_cheo_dem', kind: 'M1', mode: 'night', eye: [34, 12, 28], target: [10.8, 5.4, -0.5], fov: 35, label: 'M1 · góc chéo · đêm' },
  { name: 'm2_chinh_dien', kind: 'M2', eye: [40, 5.4, 40 - 4.5], target: [2.25, 5.4, -2.25], fov: 16, label: 'M2 · Góc kính cong · chính diện theo phân giác 45°' },
  { name: 'm2_goc_cheo', kind: 'M2', eye: [-6, 16, 16], target: [2.2, 5.2, -2.2], fov: 40, label: 'M2 · góc chéo' },
  { name: 'm3_chinh_dien', kind: 'M3', eye: [10.8, 2.6, 60], target: [10.8, 2.6, 0], fov: 18, label: 'M3 · Tầng đế · chính diện' },
  { name: 'm3_goc_cheo', kind: 'M3', eye: [30, 7, 20], target: [10.8, 2.5, 0], fov: 40, label: 'M3 · góc chéo' },
  { name: 'm4_chinh_dien', kind: 'M4', eye: [10.8, 4.5, 65], target: [10.8, 4.5, 0], fov: 20, label: 'M4 · Đỉnh tòa · chính diện' },
  { name: 'm4_goc_cheo', kind: 'M4', eye: [32, 16, 22], target: [10.8, 4.0, -1.5], fov: 38, label: 'M4 · góc chéo' },
  { name: 'lap_dung_ngay', kind: 'stack', eye: [62, 24, 78], target: [10.8, 27, 0], fov: 35, label: 'Lắp thử: M3 + 4×M1 + M4 · ngày' },
  { name: 'lap_dung_dem', kind: 'stack', mode: 'night', eye: [62, 24, 78], target: [10.8, 27, 0], fov: 35, label: 'Lắp thử: M3 + 4×M1 + M4 · đêm' },
  { name: 'm3c_goc_cheo', kind: 'M3C', eye: [14, 5.5, 10], target: [2.2, 2.4, -2.2], fov: 38, label: 'M3C · Tầng đế cong · góc chéo' },
  { name: 'm3c_chinh_dien', kind: 'M3C', eye: [36, 2.6, 31.5], target: [2.25, 2.6, -2.25], fov: 14, label: 'M3C · chính diện theo phân giác 45°' },
  { name: 'm4c_goc_cheo', kind: 'M4C', eye: [14, 9, 10], target: [2.2, 2.8, -2.2], fov: 40, label: 'M4C · Đỉnh tòa cong · góc chéo' },
  { name: 'm4c_goc_cheo_dem', kind: 'M4C', mode: 'night', eye: [14, 9, 10], target: [2.2, 2.8, -2.2], fov: 40, label: 'M4C · góc chéo · đêm' },
  { name: 'lap_toa_goc_ngay', kind: 'tower', eye: [82, 30, 72], target: [22, 27, -8], fov: 38, label: 'Lắp nguyên khối: M3+M3C · 4×(M1+M2) · M4+M4C · ngày' },
  { name: 'lap_toa_goc_dem', kind: 'tower', mode: 'night', eye: [82, 30, 72], target: [22, 27, -8], fov: 38, label: 'Lắp nguyên khối có góc cong · đêm' },
  { name: 'lap_toa_goc_chan', kind: 'tower', eye: [40, 4, 22], target: [22, 4.5, -3], fov: 50, label: 'Chân tòa: M3 → M3C → M3 + mái sảnh' },
  { name: 'lap_toa_goc_chan_dem', kind: 'tower', mode: 'night', eye: [40, 4, 22], target: [22, 4.5, -3], fov: 50, label: 'Chân tòa · đêm: shop sáng đèn sau kính, đèn trần lô gia' },
  { name: 'lap_toa_goc_dinh', kind: 'tower', eye: [48, 58, 30], target: [22, 50, -4], fov: 45, label: 'Đỉnh tòa: M4 → M4C → M4, mái lệch cao độ' },
  { name: 'lap_goc_cong', kind: 'corner', eye: [72, 26, 48], target: [22, 15, -8], fov: 35, label: 'Lắp thử: M1 → M2 → M1 (xoay +90°), 3 lớp' },
  { name: 'lap_goc_cong_xa', kind: 'corner', eye: [150, 70, 130], target: [22, 15, -8], fov: 30, label: 'Lắp thử góc cong · nhìn xa' },
];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: DSF });
page.on('console', m => { if (m.type() === 'error') console.log('console:', m.text()); });
page.on('pageerror', e => console.log('pageerror:', e.message));
await page.goto(`http://localhost:${port}/viewer/index.html?shot=1`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
const outDir = path.join(ROOT, 'renders');
for (const s of SHOTS.filter(s => s.name.includes(FILTER))) {
  await page.evaluate(cfg => window.setup(cfg), s);
  const f = path.join(outDir, `${s.name}.jpg`);
  await page.screenshot({ path: f, type: 'jpeg', quality: 88 });
  console.log('saved', path.relative(ROOT, f));
}
await browser.close();
server.close();
