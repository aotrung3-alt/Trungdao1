// Usage: node tools/build-catalog.js   (needs `python3 -m http.server 8765` running in this folder)
// Loads every module headless and writes catalog.json (modules, materials, vegetation species, conventions).
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); p.on('pageerror', e => console.error('pageerror', e.message));
  await p.goto('http://127.0.0.1:8765/index.html?m=furniture.bench&q=low&shot=1'); await p.waitForTimeout(2500);
  const cat = await p.evaluate(async () => {
    const TD = window.TDOA; await TD.loadAll();
    const mats = TD.materials.list(), veg = TD.vegetation.list();
    return {
      library: 'TrungDaoOutdoorAmenities3D', version: TD.version, generated: new Date().toISOString().slice(0, 10),
      conventions: {
        units: 'metres', plan: 'x → east/right, y → north/up (CAD drawing axes)', world: 'three.js Y-up; world = (x − originX, elevation + z, −(y − originY))',
        moduleOrigin: 'centre of footprint at ground level', axes: 'length L along local +X, width W along local +Z, height H along +Y',
        front: 'local +Z; at rotation 0 the front faces plan −y (bottom of drawing)', rotation: 'degrees, counter-clockwise on plan',
        anchor: "'center' (default) or 'corner' = (x,y) is the plan corner at local (−L/2, +W/2)",
      },
      modules: TD.catalog(), materials: mats, vegetation: veg,
    };
  });
  fs.writeFileSync(path.join(__dirname, '..', 'catalog.json'), JSON.stringify(cat, null, 1));
  console.log('modules', cat.modules.length, 'materials', (cat.materials || []).length, 'species', (cat.vegetation || []).length);
  await b.close();
})();
