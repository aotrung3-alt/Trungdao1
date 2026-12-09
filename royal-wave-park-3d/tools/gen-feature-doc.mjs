// Sinh docs/FEATURES.md (bảng tiện ích + trạng thái dữ liệu) từ data/catalog.json
import fs from 'node:fs';
const c = JSON.parse(fs.readFileSync(new URL('../data/catalog.json', import.meta.url)));
const fmt = (v) => (v && typeof v === 'object' && 'value' in v ? `${Array.isArray(v.value) ? v.value.join('×') : v.value} (${v.status})` : '');
const dims = (f) => ['areaM2', 'heightM', 'towerHeightM', 'maxHeightM', 'railHeightM', 'radiusM', 'footprintM', 'deckWidthM', 'clearanceM', 'columnHeightM', 'widthM', 'depthM', 'waveHeightM'].filter((k) => f[k]).map((k) => `${k}=${fmt(f[k])}`).join('<br>');
let md = `# Danh mục tiện ích – RoyalWavePark3D v${c.version}\n\nSinh tự động từ \`data/catalog.json\` (\`node tools/gen-feature-doc.mjs\`). Toạ độ: park-local (m), X = phải bản đồ, Z = xuống bản đồ.\n\n`;
md += `Trạng thái: **spec** = thông số kiểm soát · **map-derived** = dò từ bản đồ chính thức · **photo-ref** = kiểu dáng theo ảnh · **simulated** = MÔ PHỎNG, cần hiệu chỉnh · **unconfirmed** = chưa xác nhận\n\n`;
md += `| ID | Tên | Số bản đồ | Loại | Vị trí [x, z] | Kích thước | Trạng thái | LOD |\n|---|---|---|---|---|---|---|---|\n`;
for (const f of c.features) md += `| \`${f.id}\` | ${f.name} | ${f.mapMarker ?? ''} | ${f.type} | ${f.position ? f.position.join(', ') : f.path ? 'polyline' : '—'} | ${dims(f)} | ${(f.status || []).join(', ')} | ${f.lodGroup} |\n`;
md += `\n## Kiểm soát tỷ lệ\n\n| Hạng mục | Mô hình (ha) | Thông số (ha) |\n|---|---|---|\n`;
for (const [k, v] of Object.entries(c.layoutReport.areasHa)) md += `| ${k} | ${v.model} | ${v.spec ?? '—'} |\n`;
md += `\n${c.layoutReport.notes.map((n) => `- ${n}`).join('\n')}\n`;
fs.writeFileSync(new URL('../docs/FEATURES.md', import.meta.url), md); console.log('docs/FEATURES.md', c.features.length, 'features');
