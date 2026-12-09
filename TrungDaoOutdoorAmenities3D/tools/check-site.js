// Usage: node tools/check-site.js [outDir] [query]   — loads examples/layout-example.json headless, reports overlaps,
// timings, draw calls, console errors, and saves flycam + eye-level screenshots.
const { chromium } = require('playwright');
(async () => {
  const [out = 'shots', extra = ''] = process.argv.slice(2); require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 200)); }); p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await p.goto(`http://127.0.0.1:8765/index.html?site=1&shot=1${extra}`); await p.waitForTimeout(25000);
  const r = await p.evaluate(() => { const t = window.__tdoa, ri = t.renderer.info; return { items: t.site.list().length, overlaps: t.site.overlaps(), calls: ri.render.calls, tris: ri.render.triangles, geos: ri.memory.geometries, tex: ri.memory.textures, trees: t.engine.forest.stats() }; });
  await p.evaluate(() => document.querySelectorAll('.panel,#top,.tog').forEach(e => e.style.display = 'none'));
  await p.screenshot({ path: `${out}/site-fly${extra.replace(/[^a-z0-9]+/gi, '_')}.png` });
  await p.evaluate(() => { const T = THREE, t = window.__tdoa; t.rig.lookFrom(new T.Vector3(-10, 1.65, -10), new T.Vector3(10, 1.2, -40)); });
  await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/site-eye${extra.replace(/[^a-z0-9]+/gi, '_')}.png` });
  console.log(JSON.stringify(r)); console.log(JSON.stringify(errs.filter(e => !/GPU stall|willRead/.test(e)).slice(0, 20)));
  await b.close();
})();
