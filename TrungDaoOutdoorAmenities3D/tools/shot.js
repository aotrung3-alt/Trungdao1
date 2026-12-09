// Usage: node tools/shot.js <outDir> <moduleId|site> [query] [waitMs]
// Renders the showroom headless (SwiftShader) and saves a screenshot + console errors.
const { chromium } = require('playwright');
(async () => {
  const [out = 'shots', id = 'furniture.bench', extra = '', wait = '6000', cam = ''] = process.argv.slice(2);   // cam = 'px,py,pz,tx,ty,tz' (world)
  require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); }); p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  const url = `http://127.0.0.1:8765/index.html?${id === 'site' ? 'site=1' : 'm=' + id}&q=high&shot=1${extra}`;
  await p.goto(url); await p.waitForTimeout(+wait);
  const info = await p.evaluate(() => { const r = window.__tdoa && window.__tdoa.renderer; return r ? { calls: r.info.render.calls, tris: r.info.render.triangles, geos: r.info.memory.geometries, tex: r.info.memory.textures } : null; });
  if (cam) await p.evaluate(c => { const v = c.split(',').map(Number), T = THREE; window.__tdoa.rig.lookFrom(new T.Vector3(v[0], v[1], v[2]), new T.Vector3(v[3], v[4], v[5])); }, cam);
  await p.evaluate(() => { document.querySelectorAll('.panel,#top,.tog').forEach(e => e.style.display = 'none'); });
  await p.waitForTimeout(1500);
  const f = `${out}/${id}${extra.replace(/[^a-z0-9]+/gi, '_')}${cam ? '_cam' : ''}.png`; await p.screenshot({ path: f });
  console.log(JSON.stringify({ f, info, errs: errs.slice(0, 15) }));
  await b.close();
})();
