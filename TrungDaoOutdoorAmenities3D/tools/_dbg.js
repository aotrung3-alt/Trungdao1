const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  p.on('pageerror', e => console.log('pageerror', e.message)); p.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) console.log(m.text().slice(0, 400)); });
  await p.goto('http://127.0.0.1:8765/index.html?m=plant.tree&q=high'); await p.waitForTimeout(4000);
  const r0 = await p.evaluate(() => { const { site } = window.__tdoa; const out = []; site.root.traverse(o => { if (o.userData.plant) { let q = o; while (q) { out.push(q.name + " s=" + q.scale.toArray() + " p=" + q.position.toArray() + " r=" + q.rotation.y); q = q.parent; } } }); return out; }); console.log(r0);
  const r = await p.evaluate(() => { const { engine, renderer, scene, camera } = window.__tdoa; const f = engine.forest.root;
    renderer.render(scene, camera); const a = renderer.info.render.triangles;
    const m = f.children[2]; const info = { cnt: m.count, bs: m.geometry.boundingSphere, idx: m.geometry.index && m.geometry.index.count, pos: m.geometry.attributes.position.count, mat: m.material.type, mtx: Array.from(m.instanceMatrix.array.slice(0, 16)).map(v => +v.toFixed(2)) };
    f.children.forEach(c => c.frustumCulled = false); renderer.render(scene, camera); const b2 = renderer.info.render.triangles;
    return { a, b2, info, cam: camera.position.toArray().map(v => +v.toFixed(1)) }; });
  console.log(JSON.stringify(r)); await b.close();
})();
