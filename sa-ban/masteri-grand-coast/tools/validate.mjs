// Kiểm tra GLB bằng Khronos glTF-Validator + liệt kê vật liệu / nút nối.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import validator from 'gltf-validator';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of fs.readdirSync(path.join(ROOT, 'glb')).filter(f => f.endsWith('.glb'))) {
  const buf = new Uint8Array(fs.readFileSync(path.join(ROOT, 'glb', f)));
  const r = await validator.validateBytes(buf);
  const i = r.info;
  console.log(`${f}: errors=${r.issues.numErrors} warnings=${r.issues.numWarnings} tris=${i.totalTriangleCount} draws=${i.drawCallCount} materials=${i.materialCount} ext=${(i.extensionsUsed || []).join(',') || '-'}`);
  for (const m of r.issues.messages.filter(m => m.severity <= 1)) console.log('   ', m.code, m.message, m.pointer);
}
