// Xuất model GLB bằng chính module (chạy trong Chromium headless để có WebGL/Canvas):
//   models/RoyalWavePark3D_far.glb     – lớp xa (đường bao hồ, bể, núi 30 m, thác, cầu, công trình nổi bật, cây LOD)
//   models/RoyalWavePark3D_detail.glb  – lớp chi tiết (kiosk, chòi, sân chơi, kayak, ô dù, ghế, chòi cứu hộ) → dùng cho option detailGlbUrl
// Yêu cầu: đang chạy http server tại gốc dự án (npm run serve) hoặc truyền URL: node tools/export-glb.mjs http://localhost:8080
import fs from 'node:fs';
import path from 'node:path';
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs')); }
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const base = process.argv[2] || 'http://localhost:8080';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 500 } });
p.on('pageerror', (e) => console.error('page error', e.message));
await p.goto(base + '/preview/index.html?mode=apartment');
await p.waitForFunction(() => window.__RWP_READY__, null, { timeout: 180000 });
await p.waitForTimeout(3000); // chờ texture tải xong
fs.mkdirSync(path.join(root, 'models'), { recursive: true });
for (const lod of ['far', 'detail']) {
  const b64 = await p.evaluate(async (lod) => {
    const buf = await window.park.exportGLB({ lod }); const u8 = new Uint8Array(buf); let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }, lod);
  const out = path.join(root, 'models', `RoyalWavePark3D_${lod}.glb`); fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  console.log(out, (fs.statSync(out).size / 1024 / 1024).toFixed(2), 'MB');
}
await b.close();
