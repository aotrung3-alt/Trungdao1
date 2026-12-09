import * as THREE from 'three';
import { RoyalWavePark3D, CameraRig, createEnvironment } from '../src/RoyalWavePark3D.js';
import { CalibrationEditor } from './calibration.js';

const $ = (s) => document.querySelector(s);
function setStatus(t) { $('#status').textContent = t; }
const STATUS_LABEL = { spec: 'Thông số', 'spec-area': 'DT thông số', 'spec-height': 'Cao thông số', 'map-derived': 'Theo bản đồ', 'photo-ref': 'Theo ảnh', simulated: 'MÔ PHỎNG', 'simulated-size': 'KT mô phỏng', unconfirmed: 'Chưa xác nhận', 'unconfirmed-name': 'Tên chưa gán', 'unconfirmed-position': 'Vị trí chưa xác nhận' };
const CAT_LABEL = { water: 'Mặt nước', land: 'Nền', landmark: 'Núi – Thác – Cột', bridge: 'Cầu', 'attraction-water': 'Trò chơi nước', 'attraction-land': 'Trò chơi trên cạn', building: 'Nhà hàng – Mái lá', service: 'Dịch vụ', entrance: 'Cổng vào', parking: 'Bãi đỗ xe', plaza: 'Quảng trường', poi: 'Điểm chụp hình', landscape: 'Cảnh quan', furniture: 'Tiện nghi bãi biển' };

// ?catalog=park-priority → phương án ưu tiên ranh giới 18 ha (mặc định: ưu tiên Laguna 9.3 ha)
const CATALOG_NAME = new URLSearchParams(location.search).get('catalog') === 'park-priority' ? 'park-priority' : 'default';
async function loadCatalog() {
  if (window.__RWP_CATALOGS__) return window.__RWP_CATALOGS__[CATALOG_NAME];
  return (await fetch(CATALOG_NAME === 'default' ? '../data/catalog.json' : '../data/catalog.park-priority.json')).json();
}

async function main() {
  const catalog = await loadCatalog();
  const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: false, preserveDrawingBuffer: !!window.__RWP_CAPTURE__ });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight); $('#app').appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 30000);
  const env = createEnvironment({ renderer, scene });

  const params = new URLSearchParams(location.search);
  const park = new RoyalWavePark3D({ catalog, textureBaseUrl: '../textures/', textureUrls: window.__RWP_TEXTURES__ || {}, quality: params.get('q') || 'high', viewMode: params.get('mode') || 'auto' });
  park.addEventListener('detail-loading', () => setStatus('Đang tải lớp chi tiết…'));
  park.addEventListener('detail-loaded', () => setStatus('Đã tải lớp chi tiết'));
  await park.init(); scene.add(park.root);
  window.park = park; window.camera = camera; window.renderer = renderer; window.scene = scene;
  env.apply('day', park);

  const rig = new CameraRig({ camera, domElement: renderer.domElement, park }); window.rig = rig;
  const VIEWS = {
    overview: { label: 'Toàn cảnh', pos: [-160, 480, 640], target: [0, 0, 0] },
    mountain: { label: 'Núi & thác', pos: [10, 42, 70], target: [165, 14, -25] },
    pools: { label: 'Bể sóng (flycam)', pos: [175, 330, 120], target: [170, 0, -10] },
    bridgeE: { label: 'Cầu phía đông', pos: [375, 32, 60], target: [425, 3, -7] },
    bridgeNW: { label: 'Cầu tây bắc', pos: [-310, 28, -30], target: [-240, 3, -100] },
    bridgeS: { label: 'Cầu phía nam', pos: [-150, 22, 150], target: [-207, 3, 120] },
    games: { label: 'Khu trò chơi', pos: [-370, 60, 150], target: [-290, 3, 40] },
  };
  const setView = (k, instant) => { const v = VIEWS[k]; if (instant) { camera.position.fromArray(v.pos); rig.orbit.target.fromArray(v.target); camera.lookAt(rig.orbit.target); } else { if (rig.mode !== 'flycam') setMode('flycam'); rig.flyTo(new THREE.Vector3(...v.pos), new THREE.Vector3(...v.target)); } };
  setView(params.get('view') || 'overview', true); window.setView = setView; window.env = env;

  // ---------- UI
  const bar = $('#views'); for (const [k, v] of Object.entries(VIEWS)) { const b = document.createElement('button'); b.textContent = v.label; b.onclick = () => setView(k); bar.appendChild(b); }
  document.querySelectorAll('[data-tod]').forEach((b) => (b.onclick = () => env.apply(b.dataset.tod, park)));
  park.addEventListener('timeofday', (e) => sel('[data-tod]', document.querySelector(`[data-tod="${e.value}"]`)));
  const cat = $('#catSel'); cat.value = CATALOG_NAME; cat.onchange = () => { const u = new URL(location.href); if (cat.value === 'default') u.searchParams.delete('catalog'); else u.searchParams.set('catalog', cat.value); location.href = u.href; };
  const cal = new CalibrationEditor({ park, scene, camera, rig, renderer }); window.cal = cal;
  $('#calBtn').onclick = () => { const on = cal.toggle(); $('#calBtn').classList.toggle('on', on); document.body.classList.toggle('cal-open', on); };
  park.addEventListener('ready', () => setStatus(`Đã dựng lại trong ${park.stats.buildMs} ms`));
  const setMode = (m) => { rig.setMode(m); sel('[data-cam]', document.querySelector(`[data-cam="${m}"]`)); $('#hint').textContent = m === 'eye' ? 'Ngang tầm mắt: kéo chuột để nhìn · WASD/mũi tên đi bộ · Shift chạy' : 'Flycam: kéo chuột xoay · cuộn zoom · chuột phải dời · WASD/QE bay'; };
  document.querySelectorAll('[data-cam]').forEach((b) => (b.onclick = () => setMode(b.dataset.cam)));
  document.querySelectorAll('[data-vm]').forEach((b) => (b.onclick = () => { park.setViewMode(b.dataset.vm); sel('[data-vm]', b); }));
  $('#refl').onchange = (e) => park.enablePlanarReflection(e.target.checked);
  function sel(q, el) { document.querySelectorAll(q).forEach((x) => x.classList.toggle('on', x === el)); }
  sel('[data-tod]', document.querySelector('[data-tod="day"]')); sel('[data-vm]', document.querySelector(`[data-vm="${park.opts.viewMode}"]`)); setMode('flycam');

  // danh mục tiện ích
  const groups = {}; for (const f of catalog.features) (groups[f.category] ||= []).push(f);
  const list = $('#features');
  for (const [cat, fs] of Object.entries(groups)) {
    const h = document.createElement('div'); h.className = 'cat'; h.textContent = CAT_LABEL[cat] || cat; list.appendChild(h);
    for (const f of fs) {
      const d = document.createElement('div'); d.className = 'feat'; const sim = (f.status || []).some((s) => /simulated|unconfirmed/.test(s));
      d.innerHTML = `<span>${f.mapMarker ? `<b class="mk">${f.mapMarker}</b>` : ''}${f.name}</span>${sim ? '<i class="tag sim">MP</i>' : '<i class="tag ok">TL</i>'}`;
      d.onclick = () => showFeature(f.id, true); list.appendChild(d);
    }
  }
  function showFeature(id, fly) {
    const f = park.getFeature(id); const box = $('#meta');
    const tags = (f.status || []).map((s) => `<i class="tag ${/simulated|unconfirmed/.test(s) ? 'sim' : 'ok'}">${STATUS_LABEL[s] || s}</i>`).join(' ');
    let geo = ''; try { if (f.position && park.geo.isSet) { const q = park.localToLonLat(...f.position); geo = `<div>WGS84: ${q.lat.toFixed(7)}, ${q.lon.toFixed(7)}</div>`; } } catch { /* chưa có GIS */ }
    box.innerHTML = `<h3>${f.name}</h3><div class="mono">${f.id}</div><div>${tags}</div>${f.description ? `<p>${f.description}</p>` : ''}${geo || '<div class="warn">Chưa có geoReference – toạ độ GIS chưa xác định</div>'}<pre>${JSON.stringify(f, null, 1)}</pre>`;
    box.style.display = 'block'; cal.select(id);
    if (fly) {
      const c = park.getFeatureCenter(id); if (!c) return; const p = new THREE.Vector3(...c).applyMatrix4(park.root.matrixWorld);
      const big = ['LAGOON', 'ISLAND', 'PALMS', 'WHITE_BEACH', 'WALKWAYS'].includes(id) ? 500 : f.category === 'bridge' || f.type === 'mountain' ? 140 : 60;
      rig.flyTo(p.clone().add(new THREE.Vector3(-big * 0.7, big * 0.55, big * 0.7)), p);
    }
  }
  // click chọn công trình
  const ray = new THREE.Raycaster(); let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
    const hit = park.pick(ray); if (hit?.feature) showFeature(hit.feature.id, false);
    if (hit) { const l = hit.point.clone().applyMatrix4(park.root.matrixWorld.clone().invert()); $('#coord').textContent = `park-local x=${l.x.toFixed(1)} y=${l.y.toFixed(1)} z=${l.z.toFixed(1)} m`; }
  });
  // báo cáo kiểm soát tỷ lệ
  const R = catalog.layoutReport; const rows = Object.entries(R.areasHa).map(([k, v]) => `<tr><td>${k}</td><td>${v.model}</td><td>${v.spec ?? '–'}</td><td class="${v.spec && Math.abs(v.model - v.spec) / v.spec > 0.05 ? 'bad' : 'good'}">${v.spec ? ((v.model - v.spec) / v.spec * 100).toFixed(0) + '%' : ''}</td></tr>`).join('');
  $('#report').innerHTML = `<h4>Kiểm soát tỷ lệ (ha)</h4><table><tr><th>Hạng mục</th><th>Mô hình</th><th>Thông số</th><th>Lệch</th></tr>${rows}<tr><td>Núi (m)</td><td>${catalog.spec.mountainHeightM}</td><td>30</td><td class="good">0%</td></tr><tr><td>Thác (m)</td><td>${catalog.spec.waterfallHeightM}</td><td>15</td><td class="good">0%</td></tr></table><ul>${R.notes.map((n) => `<li>${n}</li>`).join('')}</ul>`;
  $('#reportBtn').onclick = () => $('#report').classList.toggle('open');

  // ---------- vòng lặp
  const clock = new THREE.Clock(); let frames = 0, acc = 0;
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1); rig.update(dt); park.update(dt, camera, renderer, scene);
    env.update(rig.mode === 'flycam' ? rig.orbit.target : camera.position);
    renderer.render(scene, camera);
    frames++; acc += dt; if (acc > 1) { $('#fps').textContent = `${Math.round(frames / acc)} fps · ${renderer.info.render.calls} draw · ${(renderer.info.render.triangles / 1e6).toFixed(2)}M tri`; frames = 0; acc = 0; }
  });
  setStatus(`Đã dựng lớp xa trong ${park.stats.buildMs} ms · ${park.stats.palms} cây`);
  window.__RWP_READY__ = true;
}
main().catch((e) => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;top:60px;left:10px;color:#fff;background:#a00;padding:10px;z-index:9">${e.stack}</pre>`); });
