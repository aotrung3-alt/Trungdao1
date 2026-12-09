import * as THREE from 'three';

/**
 * Bảng HIỆU CHỈNH theo ảnh vệ tinh (dùng trong bản xem thử; bên sa bàn có thể tái sử dụng):
 *  1. Ảnh nền vệ tinh: tải ảnh, đặt theo toạ độ 2 góc (WGS84, ảnh hướng Bắc) hoặc chỉnh tay tâm/góc/tỷ lệ.
 *  2. Sửa đường bao: kéo đỉnh polygon (hồ, đảo, bể, núi, ranh giới, Sandy Park), Alt+click xoá đỉnh, chia đôi cạnh.
 *  3. Dời công trình: chọn tiện ích → nhập dx/dz/dy/xoay/tỷ lệ hoặc kéo trên mặt đất.
 *  4. Điểm khống chế GIS: chọn điểm trên mô hình + nhập "lat, lon" → tính geoReference (RMS, sai số từng điểm).
 *  5. Xuất / nhập JSON hiệu chỉnh.
 * Mọi toạ độ là park-local (m). Không có giá trị GIS mặc định.
 */
const POLY_KEYS = ['lagoonOuter', 'island', 'parkBoundary', 'mountain', 'sandyPark', 'stormyBayBasin', 'pool:P01', 'pool:P02', 'pool:P03', 'pool:P04', 'pool:P05', 'pool:P06'];
const POLY_LABEL = { lagoonOuter: 'Đường bao hồ Laguna', island: 'Đảo trung tâm', parkBoundary: 'Ranh giới công viên', mountain: 'Chân núi', sandyPark: 'Sandy Park', stormyBayBasin: 'Lòng vịnh Stormy Bay' };

export class CalibrationEditor {
  constructor({ park, scene, camera, rig, renderer, onSelect }) {
    Object.assign(this, { park, scene, camera, rig, renderer, onSelect });
    this.dom = renderer.domElement; this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.helpers = new THREE.Group(); this.helpers.name = 'RWP_CalibrationHelpers'; scene.add(this.helpers);
    this.cps = park.catalog.geoReference.controlPoints?.slice() ?? [];
    this.mode = null; this.selected = null; this.edit = null; this.drag = null;
    this._buildPanel(); this._bindPointer();
    park.addEventListener('layout', () => this._status('Đang dựng lại…'));
  }

  // ---------------------------------------------------------------- UI
  _buildPanel() {
    const el = document.createElement('div'); el.id = 'cal'; el.className = 'panel'; el.style.display = 'none';
    el.innerHTML = `
      <h3>Hiệu chỉnh theo ảnh vệ tinh</h3>
      <div class="row"><button data-a="top">Nhìn thẳng từ trên</button><span class="calmsg" id="calMsg"></span></div>
      <details open><summary>1 · Ảnh nền vệ tinh</summary>
        <input type="file" accept="image/*" id="ovFile">
        <div class="row"><label>Độ mờ <input type="range" id="ovOp" min="0" max="1" step="0.05" value="0.6"></label><label><input type="checkbox" id="ovTop" checked> Trên cùng</label><label><input type="checkbox" id="ovVis" checked> Hiện</label></div>
        <div class="sub">Ảnh hướng Bắc + toạ độ 2 góc (cần geoReference):</div>
        <div class="row"><input id="ovTL" placeholder="Góc trên-trái: lat, lon"><input id="ovBR" placeholder="Góc dưới-phải: lat, lon"><button data-a="ovGeo">Đặt</button></div>
        <div class="sub">Hoặc chỉnh tay (park-local):</div>
        <div class="grid4"><label>Tâm X<input type="number" id="ovX" step="1" value="0"></label><label>Tâm Z<input type="number" id="ovZ" step="1" value="0"></label><label>Xoay °<input type="number" id="ovR" step="0.25" value="0"></label><label>m/px<input type="number" id="ovS" step="0.005" value="0.5"></label></div>
        <label><input type="checkbox" id="ovDrag"> Kéo ảnh trên mặt đất</label>
      </details>
      <details><summary>2 · Sửa đường bao</summary>
        <div class="row"><select id="pKey">${POLY_KEYS.map((k) => `<option value="${k}">${POLY_LABEL[k] || 'Bể tạo sóng ' + k.slice(-2)}</option>`).join('')}</select><button data-a="pEdit">Sửa</button></div>
        <div class="sub">Kéo chấm vàng · Alt+click xoá đỉnh</div>
        <div class="row"><button data-a="pSub">Chia đôi cạnh</button><button data-a="pApply">Áp dụng</button><button data-a="pCancel">Huỷ</button></div>
        <div class="mono" id="pInfo"></div>
      </details>
      <details><summary>3 · Dời công trình</summary>
        <div class="mono" id="fSel">Chưa chọn – click vào công trình hoặc danh mục</div>
        <div class="grid4"><label>dX<input type="number" id="fX" step="0.5" value="0"></label><label>dZ<input type="number" id="fZ" step="0.5" value="0"></label><label>dY<input type="number" id="fY" step="0.1" value="0"></label><label>Xoay °<input type="number" id="fR" step="1" value="0"></label></div>
        <div class="row"><label>Tỷ lệ<input type="number" id="fS" step="0.01" value="1" style="width:70px"></label><label><input type="checkbox" id="fDrag"> Kéo trên mặt đất</label><button data-a="fReset">Về gốc</button></div>
      </details>
      <details><summary>4 · Điểm khống chế GIS</summary>
        <div class="row"><button data-a="cpPick">Chọn điểm trên mô hình</button><span class="mono" id="cpLocal">–</span></div>
        <div class="row"><input id="cpLL" placeholder="lat, lon (dán từ bản đồ)"><button data-a="cpAdd">Thêm</button></div>
        <table id="cpTable"></table>
        <div class="row"><label><input type="checkbox" id="cpScale"> Cho phép tỷ lệ</label><button data-a="cpFit">Tính GIS</button></div>
        <div class="mono" id="cpRes"></div>
      </details>
      <details><summary>5 · Lưu</summary>
        <div class="row"><button data-a="exp">Xuất JSON hiệu chỉnh</button><label class="btn">Nhập JSON<input type="file" accept=".json" id="impFile" hidden></label><button data-a="geojson">Xuất GeoJSON</button></div>
      </details>`;
    document.body.appendChild(el); this.el = el;
    const q = (s) => el.querySelector(s); this.q = q;
    el.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) this._action(a); });
    q('#ovFile').onchange = (e) => e.target.files[0] && this._loadOverlay(e.target.files[0]);
    ['#ovX', '#ovZ', '#ovR', '#ovS'].forEach((s) => (q(s).oninput = () => this._overlayManual()));
    q('#ovOp').oninput = (e) => this.overlay && (this.overlay.material.opacity = +e.target.value);
    q('#ovTop').onchange = (e) => { if (!this.overlay) return; this.overlay.material.depthTest = !e.target.checked; this.overlay.material.needsUpdate = true; };
    q('#ovVis').onchange = (e) => this.overlay && (this.overlay.visible = e.target.checked);
    ['#fX', '#fZ', '#fY', '#fR', '#fS'].forEach((s) => (q(s).oninput = () => this._applyFeatureInputs()));
    q('#impFile').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; const obj = JSON.parse(await f.text()); this._status('Đang nạp…'); await this.park.importCalibration(obj); this.cps = this.park.catalog.geoReference.controlPoints?.slice() ?? []; this._renderCps(); this._status('Đã nạp hiệu chỉnh'); };
    this._renderCps();
  }
  toggle(on = this.el.style.display === 'none') { this.el.style.display = on ? 'block' : 'none'; if (!on) { this._clearEdit(); this.mode = null; } return on; }
  _status(t) { this.q('#calMsg').textContent = t; }

  async _action(a) {
    const P = this.park;
    try {
      switch (a) {
        case 'top': { const t = this.rig.mode === 'flycam' ? this.rig.orbit.target.clone() : new THREE.Vector3(); const h = Math.max(250, this.camera.position.distanceTo(t)); if (this.rig.mode !== 'flycam') this.rig.setMode('flycam'); await this.rig.flyTo(new THREE.Vector3(t.x, h, t.z + 0.5), new THREE.Vector3(t.x, 0, t.z)); break; }
        case 'ovGeo': this._overlayFromGeo(); break;
        case 'pEdit': this._startEdit(this.q('#pKey').value); break;
        case 'pSub': if (this.edit) { const p = this.edit.pts, out = []; p.forEach((v, i) => { const w = p[(i + 1) % p.length]; out.push(v, [(v[0] + w[0]) / 2, (v[1] + w[1]) / 2]); }); this.edit.pts = out; this._drawEdit(); } break;
        case 'pApply': if (this.edit) { const { key, pts } = this.edit; this._clearEdit(); const t0 = performance.now(); await P.setLayoutPolygon(key, pts); this._status(`Đã áp dụng ${key} (${Math.round(performance.now() - t0)} ms)`); this._startEdit(key); } break;
        case 'pCancel': this._clearEdit(); break;
        case 'fReset': if (this.selected) { P.setFeatureTransform(this.selected, {}); delete P.catalog.calibration.overrides[this.selected]; this.select(this.selected); } break;
        case 'cpPick': this.mode = 'pickCP'; this._status('Click 1 điểm trên mô hình…'); break;
        case 'cpAdd': {
          if (!this._cpLocal) throw new Error('Chưa chọn điểm trên mô hình');
          const ll = parseLatLon(this.q('#cpLL').value); this.cps.push({ local: this._cpLocal, lonLat: [ll.lon, ll.lat] });
          this._cpLocal = null; this.q('#cpLocal').textContent = '–'; this.q('#cpLL').value = ''; this._renderCps(); break;
        }
        case 'cpFit': {
          const r = P.calibrateFromControlPoints(this.cps, { allowScale: this.q('#cpScale').checked }); const g = r.geo;
          this.q('#cpRes').innerHTML = `Gốc: ${g.originLat.toFixed(7)}, ${g.originLon.toFixed(7)}<br>Xoay: ${g.rotationDeg.toFixed(3)}° · Tỷ lệ: ${g.scale.toFixed(5)}<br>RMS: <b>${r.rmsM.toFixed(2)} m</b>`;
          this._renderCps(r.residualsM); break;
        }
        case 'exp': download('RoyalWavePark3D_calibration.json', JSON.stringify(P.exportCalibration(), null, 1)); break;
        case 'geojson': download('RoyalWavePark3D.geojson', JSON.stringify(P.toGeoJSON())); break;
      }
    } catch (e) { this._status('⚠ ' + e.message); console.warn(e); }
  }
  _renderCps(res = []) {
    this.q('#cpTable').innerHTML = '<tr><th>#</th><th>local x, z</th><th>lat, lon</th><th>sai số</th><th></th></tr>' + this.cps.map((c, i) => `<tr><td>${i + 1}</td><td>${c.local.map((v) => v.toFixed(1)).join(', ')}</td><td>${c.lonLat[1].toFixed(6)}, ${c.lonLat[0].toFixed(6)}</td><td>${res[i] != null ? res[i].toFixed(2) + ' m' : ''}</td><td><button data-del="${i}">×</button></td></tr>`).join('');
    this.q('#cpTable').querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { this.cps.splice(+b.dataset.del, 1); this._renderCps(); }));
  }

  // ---------------------------------------------------------------- ảnh nền
  async _loadOverlay(file) {
    const img = await createImageBitmap(file, { imageOrientation: 'flipY' });
    const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.anisotropy = 8; tex.needsUpdate = true;
    if (!this.overlay) {
      const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: +this.q('#ovOp').value, depthTest: !this.q('#ovTop').checked, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false });
      this.overlay = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m); this.overlay.renderOrder = 999; this.overlay.matrixAutoUpdate = false; this.overlay.name = 'RWP_SatelliteOverlay'; this.helpers.add(this.overlay);
    } else { this.overlay.material.map?.dispose(); this.overlay.material.map = tex; this.overlay.material.needsUpdate = true; }
    this.imgSize = [img.width, img.height]; this._overlayManual(); this._status(`Ảnh ${img.width}×${img.height}px`);
  }
  _overlayManual() {
    if (!this.overlay) return; const q = this.q; const s = +q('#ovS').value, r = THREE.MathUtils.degToRad(+q('#ovR').value);
    const [w, h] = this.imgSize; const m = new THREE.Matrix4().compose(new THREE.Vector3(+q('#ovX').value, 1.2, +q('#ovZ').value), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r), new THREE.Vector3(w * s, 1, h * s));
    this.overlay.matrix.multiplyMatrices(this.park.root.matrixWorld, m);
  }
  _overlayFromGeo() {
    if (!this.overlay) throw new Error('Chưa tải ảnh'); const P = this.park; if (!P.geo.isSet) throw new Error('Chưa có geoReference – hãy tính GIS (mục 4) trước');
    const tl = parseLatLon(this.q('#ovTL').value), br = parseLatLon(this.q('#ovBR').value);
    const L = (lat, lon) => { const p = P.lonLatToLocal(lon, lat); return new THREE.Vector3(p.x, 1.2, p.z); };
    const TL = L(tl.lat, tl.lon), TR = L(tl.lat, br.lon), BL = L(br.lat, tl.lon);
    const ex = TR.clone().sub(TL), ez = BL.clone().sub(TL); const c = TL.clone().addScaledVector(ex, 0.5).addScaledVector(ez, 0.5);
    // ma trận affine: cột X = cạnh ngang ảnh, cột Z = cạnh dọc ảnh (plane đơn vị nằm trên XZ)
    const m = new THREE.Matrix4().makeBasis(ex, new THREE.Vector3(0, 1, 0), ez).setPosition(c);
    this.overlay.matrix.multiplyMatrices(P.root.matrixWorld, m);
    const q = this.q; q('#ovX').value = c.x.toFixed(1); q('#ovZ').value = c.z.toFixed(1); q('#ovR').value = THREE.MathUtils.radToDeg(Math.atan2(-ex.z, ex.x)).toFixed(2); q('#ovS').value = (ex.length() / this.imgSize[0]).toFixed(4);
    this._status('Đã đặt ảnh theo toạ độ góc');
  }

  // ---------------------------------------------------------------- đường bao
  _getPoly(key) { const L = this.park.layout; return key.startsWith('pool:') ? L.pools[key.slice(5)].polygon : L[key].polygon; }
  _startEdit(key) {
    this._clearEdit(); this.edit = { key, pts: this._getPoly(key).map((p) => [...p]) };
    this.edit.group = new THREE.Group(); this.helpers.add(this.edit.group); this._drawEdit(); this._status('Đang sửa: ' + key);
  }
  _drawEdit() {
    const E = this.edit; E.group.clear(); const M = this.park.root.matrixWorld; const y = 2.5;
    const pts = E.pts.map(([x, z]) => new THREE.Vector3(x, y, z).applyMatrix4(M));
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#ffd400', depthTest: false, transparent: true })); line.renderOrder = 1000; E.group.add(line);
    const r = Math.max(1.2, this.camera.position.distanceTo(pts[0]) * 0.006);
    const geo = new THREE.SphereGeometry(r, 10, 8); const mat = new THREE.MeshBasicMaterial({ color: '#ffd400', depthTest: false, transparent: true }) // transparent → vẽ sau ảnh nền;
    E.handles = pts.map((p, i) => { const h = new THREE.Mesh(geo, mat); h.position.copy(p); h.renderOrder = 1001; h.userData.idx = i; E.group.add(h); return h; });
    const a = Math.abs(E.pts.reduce((s, [x1, z1], i) => { const [x2, z2] = E.pts[(i + 1) % E.pts.length]; return s + x1 * z2 - x2 * z1; }, 0)) / 2;
    this.q('#pInfo').textContent = `${E.pts.length} đỉnh · diện tích ${(a / 1e4).toFixed(2)} ha`;
  }
  _clearEdit() { if (this.edit) { this.edit.group.removeFromParent(); this.edit = null; this.q('#pInfo').textContent = ''; } }

  // ---------------------------------------------------------------- công trình
  select(id) {
    this.selected = id; const f = this.park.getFeature(id); const o = this.park.catalog.calibration.overrides[id] || {};
    const movable = !!this.park.getObject(id) && !!f?.position;
    this.q('#fSel').innerHTML = `${f?.name ?? id} <span class="mono">(${id})</span>${movable ? '' : '<br><i>Không dời được bằng mục này (đường bao / phân bố) – dùng mục 2</i>'}`;
    const q = this.q; q('#fX').value = o.dx ?? 0; q('#fZ').value = o.dz ?? 0; q('#fY').value = o.dy ?? 0; q('#fR').value = THREE.MathUtils.radToDeg(o.rotY ?? 0).toFixed(1); q('#fS').value = o.scale ?? 1;
  }
  _applyFeatureInputs() {
    if (!this.selected || !this.park.getObject(this.selected)) return; const q = this.q;
    this.park.setFeatureTransform(this.selected, { dx: +q('#fX').value, dz: +q('#fZ').value, dy: +q('#fY').value, rotY: THREE.MathUtils.degToRad(+q('#fR').value), scale: +q('#fS').value || 1 });
  }

  // ---------------------------------------------------------------- chuột
  _setNdc(e) { const r = this.dom.getBoundingClientRect(); this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); this.ray.setFromCamera(this.ndc, this.camera); }
  _groundLocal(y = 0) { // giao tia với mặt phẳng ngang y (park-local) → toạ độ local
    const inv = this.park.root.matrixWorld.clone().invert(); const r = this.ray.ray.clone().applyMatrix4(inv);
    const t = (y - r.origin.y) / r.direction.y; if (!(t > 0)) return null; return r.origin.addScaledVector(r.direction, t);
  }
  _bindPointer() {
    const consume = (e) => { e.stopImmediatePropagation(); e.preventDefault(); };
    this.dom.addEventListener('pointerdown', (e) => {
      if (this.el.style.display === 'none' || e.button !== 0) return; this._setNdc(e);
      if (this.mode === 'pickCP') {
        const hit = this.park.pick(this.ray); if (!hit) return; const l = hit.point.clone().applyMatrix4(this.park.root.matrixWorld.clone().invert());
        this._cpLocal = [+l.x.toFixed(2), +l.z.toFixed(2)]; this.q('#cpLocal').textContent = `x=${l.x.toFixed(1)} z=${l.z.toFixed(1)}`; this.mode = null; this._status('Nhập lat, lon rồi bấm Thêm'); consume(e); return;
      }
      if (this.edit) {
        const h = this.ray.intersectObjects(this.edit.handles, false)[0];
        if (h) { const i = h.object.userData.idx; if (e.altKey) { if (this.edit.pts.length > 3) { this.edit.pts.splice(i, 1); this._drawEdit(); } } else this.drag = { kind: 'vertex', i }; consume(e); this.rig.orbit.enabled = false; this.dom.setPointerCapture(e.pointerId); return; }
      }
      if (this.q('#ovDrag').checked && this.overlay) { const g = this._groundLocal(1.2); if (g) { this.drag = { kind: 'overlay', start: g, x0: +this.q('#ovX').value, z0: +this.q('#ovZ').value }; consume(e); this.rig.orbit.enabled = false; this.dom.setPointerCapture(e.pointerId); return; } }
      if (this.q('#fDrag').checked && this.selected && this.park.getObject(this.selected)) {
        const hit = this.park.pick(this.ray);
        if (hit?.feature?.id === this.selected) { const g = this._groundLocal(hit.point.y); this.drag = { kind: 'feature', start: g, y: hit.point.y, x0: +this.q('#fX').value, z0: +this.q('#fZ').value }; consume(e); this.rig.orbit.enabled = false; this.dom.setPointerCapture(e.pointerId); }
      }
    }, { capture: true });
    this.dom.addEventListener('pointermove', (e) => {
      if (!this.drag) return; this._setNdc(e); const d = this.drag;
      if (d.kind === 'vertex') { const g = this._groundLocal(2.5); if (g) { this.edit.pts[d.i] = [+g.x.toFixed(2), +g.z.toFixed(2)]; this._drawEdit(); } }
      if (d.kind === 'overlay') { const g = this._groundLocal(1.2); if (g) { this.q('#ovX').value = (d.x0 + g.x - d.start.x).toFixed(1); this.q('#ovZ').value = (d.z0 + g.z - d.start.z).toFixed(1); this._overlayManual(); } }
      if (d.kind === 'feature') { const g = this._groundLocal(d.y); if (g) { this.q('#fX').value = (d.x0 + g.x - d.start.x).toFixed(2); this.q('#fZ').value = (d.z0 + g.z - d.start.z).toFixed(2); this._applyFeatureInputs(); } }
      e.stopImmediatePropagation();
    }, { capture: true });
    const end = (e) => { if (!this.drag) return; this.drag = null; this.rig.orbit.enabled = this.rig.mode === 'flycam'; e.stopImmediatePropagation(); };
    this.dom.addEventListener('pointerup', end, { capture: true }); this.dom.addEventListener('pointercancel', end, { capture: true });
  }
}

export function parseLatLon(s) {
  const m = String(s).trim().match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!m) throw new Error('Định dạng "lat, lon" không hợp lệ: ' + s);
  const lat = +m[1], lon = +m[2]; if (Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error('lat/lon ngoài phạm vi');
  return { lat, lon };
}
function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
