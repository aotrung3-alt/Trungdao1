// Đóng gói: (1) dist/RoyalWavePark3D_preview.html – 1 file HTML độc lập, mở trực tiếp (file://), không cần mạng
//           (2) dist/royal-wave-park-3d.esm.js     – bundle ESM của module, 'three' là peer dependency (external)
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const rel = (p) => path.join(root, p);
fs.mkdirSync(rel('dist'), { recursive: true });

const app = await build({ entryPoints: [rel('preview/main.js')], bundle: true, format: 'iife', minify: true, write: false, target: 'es2020', legalComments: 'eof' });
const catalog = `{"default":${fs.readFileSync(rel('data/catalog.json'), 'utf8')},"park-priority":${fs.readFileSync(rel('data/catalog.park-priority.json'), 'utf8')}}`;
const texMeta = JSON.parse(fs.readFileSync(rel('textures/textures.json'), 'utf8'));
const tex = {};
for (const [k, f] of Object.entries(texMeta)) { if (k.startsWith('_')) continue; const b = fs.readFileSync(rel('textures/' + f)); tex[k] = `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,${b.toString('base64')}`; }
let html = fs.readFileSync(rel('preview/index.html'), 'utf8');
const inline = `<script>window.__RWP_CATALOGS__=${catalog};window.__RWP_TEXTURES__=${JSON.stringify(tex)};</script>\n<script>${app.outputFiles[0].text.replace(/<\/script/g, '<\\/script')}</script>`;
html = html.replace(/<!--RWP:INLINE-->[\s\S]*<!--\/RWP:INLINE-->/, () => inline);
fs.writeFileSync(rel('dist/RoyalWavePark3D_preview.html'), html);

await build({ entryPoints: [rel('src/RoyalWavePark3D.js')], bundle: true, format: 'esm', minify: false, outfile: rel('dist/royal-wave-park-3d.esm.js'), external: ['three', 'three/addons/*'], target: 'es2020', banner: { js: '/* RoyalWavePark3D – bundle ESM. Peer dependency: three@^0.170 (import map: "three", "three/addons/") */' } });
for (const f of ['RoyalWavePark3D_preview.html', 'royal-wave-park-3d.esm.js']) console.log(f, (fs.statSync(rel('dist/' + f)).size / 1024 / 1024).toFixed(2), 'MB');
