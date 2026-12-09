// Usage: npm i @gltf-transform/core@3 @gltf-transform/extensions@3 @gltf-transform/functions@3 && node tools/optimize-glb.mjs /abs/path/models/*.glb
// Run after tools/export-glb.js. Lossless-looking quantization (KHR_mesh_quantization, read natively by three r128 GLTFLoader, no decoder).
// Quantize GLBs in place, keeping images external (../textures/<sha1-16>.ext) and extras.
import { NodeIO, Format } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, quantize, prune } from '@gltf-transform/functions';
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const files = process.argv.slice(2); let a = 0, b = 0;
for (const f of files) {
  const s0 = fs.statSync(f).size, TEX = path.join(path.dirname(f), '..', 'textures');
  const doc = await io.read(f);
  await doc.transform(dedup(), prune({ keepExtras: true }), weld({ tolerance: 0.0001 }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));
  const { json, resources } = await io.writeJSON(doc, { format: Format.GLTF });
  for (const img of json.images || []) {
    const buf = resources[img.uri]; const ext = img.mimeType === 'image/png' || /\.png$/.test(img.uri) ? 'png' : 'jpg';
    const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '.' + ext, out = path.join(TEX, name);
    if (!fs.existsSync(out)) fs.writeFileSync(out, buf);
    img.uri = '../textures/' + name; delete img.mimeType;
  }
  if (json.buffers.length !== 1) throw new Error('buffers ' + json.buffers.length);
  const bin = resources[json.buffers[0].uri]; delete json.buffers[0].uri; json.buffers[0].byteLength = bin.length;
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]);
  const bb = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]);
  const h = Buffer.alloc(12); h.writeUInt32LE(0x46546C67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + js.length + 8 + bb.length, 8);
  const c = (len, type) => { const x = Buffer.alloc(8); x.writeUInt32LE(len, 0); x.writeUInt32LE(type, 4); return x; };
  fs.writeFileSync(f, Buffer.concat([h, c(js.length, 0x4E4F534A), js, c(bb.length, 0x004E4942), bb]));
  const s1 = fs.statSync(f).size; a += s0; b += s1;
  console.log(path.basename(f), (s0/1e6).toFixed(2), '->', (s1/1e6).toFixed(2));
}
console.log('total', (a/1e6).toFixed(1), '->', (b/1e6).toFixed(1));
