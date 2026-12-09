// Usage: node tools/export-glb.js [id ...]      (needs `python3 -m http.server 8765` running in this folder)
// Exports every module at its default size to models/<id>.glb (glTF 2.0 binary). Textures are written once to
// textures/<hash>.(jpg|png) and referenced by relative URI from each GLB, so shared materials are not duplicated.
// What is exported: the full-detail level (merged per material), real tree meshes in place of the plant markers,
// water as a tinted transparent PBR surface, light fixtures as empty nodes (extras.fixture). Collision, LOD proxies
// and particle jets are runtime-only and are left out; module metadata (size, footprint, colliders…) goes in
// the root node's extras.tdoa so a DCC tool or another engine can still read them.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), MODELS = path.join(ROOT, 'models'), TEX = path.join(ROOT, 'textures');
fs.mkdirSync(MODELS, { recursive: true }); fs.mkdirSync(TEX, { recursive: true });

function toGLB(gltf, file) {
  const b0 = gltf.buffers && gltf.buffers[0]; let bin = Buffer.alloc(0);
  if (b0 && b0.uri) { bin = Buffer.from(b0.uri.split(',')[1], 'base64'); delete b0.uri; b0.byteLength = bin.length; }
  (gltf.images || []).forEach(img => {
    if (!img.uri || !img.uri.startsWith('data:')) return;
    const [head, data] = img.uri.split(','), buf = Buffer.from(data, 'base64'), ext = head.includes('jpeg') ? 'jpg' : 'png';
    const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '.' + ext, out = path.join(TEX, name);
    if (!fs.existsSync(out)) fs.writeFileSync(out, buf);
    img.uri = '../textures/' + name; delete img.mimeType;
  });
  let json = Buffer.from(JSON.stringify(gltf)); const jp = (4 - json.length % 4) % 4; json = Buffer.concat([json, Buffer.alloc(jp, 0x20)]);
  const bp = (4 - bin.length % 4) % 4; bin = Buffer.concat([bin, Buffer.alloc(bp, 0)]);
  const total = 12 + 8 + json.length + (bin.length ? 8 + bin.length : 0), h = Buffer.alloc(12); h.writeUInt32LE(0x46546C67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(total, 8);
  const cj = Buffer.alloc(8); cj.writeUInt32LE(json.length, 0); cj.writeUInt32LE(0x4E4F534A, 4);
  const parts = [h, cj, json]; if (bin.length) { const cb = Buffer.alloc(8); cb.writeUInt32LE(bin.length, 0); cb.writeUInt32LE(0x004E4942, 4); parts.push(cb, bin); }
  fs.writeFileSync(file, Buffer.concat(parts)); return total;
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  let page = null, n = 0;
  const open = async () => { if (page) await page.close(); page = await b.newPage(); page.on('pageerror', e => console.error('pageerror', e.message)); await page.goto('http://127.0.0.1:8765/index.html?m=furniture.bench&q=high&shot=1'); await page.waitForTimeout(2500); await page.addScriptTag({ url: 'lib/GLTFExporter.js' }); await page.evaluate(() => TDOA.loadAll()); };
  await open();
  let ids = process.argv.slice(2); if (!ids.length) ids = (await page.evaluate(() => TDOA.ids())).filter(i => !i.startsWith('dev.'));
  const index = [];
  for (const id of ids) {
    if (++n % 8 === 0) await open();
    const gltf = await page.evaluate(async (id) => {
      const T = THREE, VEG = TDOA.vegetation, U = T.BufferGeometryUtils, { object, meta } = TDOA.create(id, {});
      const root = new T.Group(); root.name = id;
      const detail = object.getObjectByName('detail'); detail.parent && detail.parent.remove(detail); detail.position.set(0, 0, 0); root.add(detail);
      const plants = object.getObjectByName('plants'); const pg = new T.Group(); pg.name = 'plants'; root.add(pg);
      if (plants) plants.children.forEach(k => { const p = VEG.createPlant(k.userData.plant.species, { variant: k.userData.plant.variant }); p.position.copy(k.position); p.quaternion.copy(k.quaternion); p.scale.multiply(k.scale); pg.add(p); });
      const fx = object.getObjectByName('fixtures'); if (fx) { fx.parent.remove(fx); fx.children.forEach(f => { f.name = 'light'; f.userData = { fixture: Object.assign({}, f.userData.fixture) }; }); root.add(fx); }
      const kill = [], swap = [];
      root.traverse(o => {
        if (o.isPoints || o.isLine || o.isSprite) { kill.push(o); return; }
        if (o.isInstancedMesh) { swap.push(o); return; }
        if (!o.isMesh) return;
        const fixMat = m => {
          if (m.isShaderMaterial) { const w = new T.MeshStandardMaterial({ color: 0x3f8fae, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.78, name: 'water' }); w.userData = {}; return w; }
          const opaque = !m.transparent && !(m.alphaTest > 0);
          if (opaque) ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap'].forEach(k => { if (m[k]) m[k].format = T.RGBFormat; });
          return m;
        };
        o.material = Array.isArray(o.material) ? o.material.map(fixMat) : fixMat(o.material);
      });
      kill.forEach(o => o.parent && o.parent.remove(o));
      swap.forEach(im => {             // glTF core has no instancing: bake instances into one mesh
        const geos = []; const m4 = new T.Matrix4(); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m4); const g = im.geometry.clone().applyMatrix4(m4); if (g.attributes.uv2 && g.attributes.uv2 === g.attributes.uv) g.deleteAttribute('uv2'); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'uv2', 'color'].includes(k)) g.deleteAttribute(k); geos.push(g); }
        const merged = geos.length ? U.mergeBufferGeometries(geos, false) : null;
        if (merged) { const mm = new T.Mesh(merged, im.material); mm.position.copy(im.position); mm.quaternion.copy(im.quaternion); mm.scale.copy(im.scale); mm.name = im.name; im.parent.add(mm); }
        im.parent.remove(im);
      });
      root.userData = { tdoa: { id: meta.id, name: meta.name, category: meta.category, size: meta.size, origin: meta.origin, front: meta.front, footprint: meta.footprint, bbox: meta.bbox, colliders: meta.colliders, excavations: meta.excavations, units: 'metres, Y-up' } };
      const exp = new T.GLTFExporter();
      return await new Promise(res => exp.parse(root, r => res(r), { binary: false, embedImages: true, maxTextureSize: 1024, onlyVisible: true }));
    }, id);
    const bytes = toGLB(gltf, path.join(MODELS, id + '.glb'));
    index.push({ id, file: 'models/' + id + '.glb', bytes, meshes: (gltf.meshes || []).length, materials: (gltf.materials || []).length, images: (gltf.images || []).length });
    console.log(id, (bytes / 1e6).toFixed(2) + ' MB');
  }
  if (process.argv.length <= 2) fs.writeFileSync(path.join(MODELS, 'index.json'), JSON.stringify(index, null, 1));
  await b.close();
})();
