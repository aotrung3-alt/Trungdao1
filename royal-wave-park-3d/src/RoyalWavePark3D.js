import * as THREE from 'three';
import { TextureLibrary } from './textures.js';
import { GeoReference } from './geo.js';
import { ParkField } from './builders/field.js';
import { buildTerrain, baseHeight } from './builders/terrain.js';
import { buildWater, PlanarReflection } from './builders/water.js';
import { buildMountain } from './builders/mountain.js';
import { buildBridges } from './builders/bridges.js';
import { placePalms, PalmSystem } from './builders/vegetation.js';
import { makeStructureMaterials, buildFeatureObject, buildBeachFurniture } from './builders/structures.js';

/**
 * RoyalWavePark3D – module 3D độc lập của ngoại khu Royal Wave Park (VinWonders Wave Park) – Vinhomes Ocean Park 2.
 * Đơn vị: mét. Trục Y hướng lên. Hệ toạ độ park-local: xem catalog.localFrame (KHÔNG giả định hướng Bắc).
 *
 * const park = new RoyalWavePark3D({ catalog, textureBaseUrl: './textures/' });
 * await park.init();             // dựng lớp "far" (đường bao hồ, núi 30 m, cầu, công trình nổi bật)
 * scene.add(park.root);
 * park.setGeoReference({...});   // khi có toạ độ GIS
 * loop: park.update(dt, camera, renderer, scene);
 */
export class RoyalWavePark3D extends THREE.EventDispatcher {
  /**
   * @param {object} o
   * @param {object} o.catalog                 nội dung data/catalog.json
   * @param {string} [o.textureBaseUrl]        thư mục texture
   * @param {Object<string,string>} [o.textureUrls] ghi đè url texture (data URI…)
   * @param {'high'|'low'} [o.quality]
   * @param {'apartment'|'visit'|'auto'} [o.viewMode] apartment = chỉ lớp xa; visit = tải chi tiết; auto = theo khoảng cách
   * @param {number} [o.detailLoadDistance]   (auto) khoảng cách (m) từ camera tới mép công viên để tải chi tiết
   * @param {boolean} [o.showSurround]          vẽ dải nền 30 m quanh ranh giới (bãi xe nằm ngoài ranh giới)
   * @param {string} [o.detailGlbUrl]           (tuỳ chọn) GLB chi tiết thay thế cho bộ dựng thủ tục
   */
  constructor(o = {}) {
    super();
    if (!o.catalog) throw new Error('RoyalWavePark3D: thiếu catalog');
    this.catalog = structuredClone(o.catalog); this.opts = { quality: 'high', viewMode: 'auto', detailLoadDistance: 450, showSurround: true, ...o };
    this.layout = this.catalog.layout; this.spec = this.catalog.spec;
    this.root = new THREE.Group(); this.root.name = 'RoyalWavePark3D'; this.root.userData = { module: 'RoyalWavePark3D', version: this.catalog.version, units: 'm', upAxis: 'Y' };
    this.farGroup = new THREE.Group(); this.farGroup.name = 'LOD_far'; this.detailGroup = new THREE.Group(); this.detailGroup.name = 'LOD_detail_lazy';
    this.root.add(this.farGroup, this.detailGroup);
    this.textures = new TextureLibrary({ baseUrl: o.textureBaseUrl ?? './textures/', urls: o.textureUrls ?? {} });
    this.geo = new GeoReference(this.catalog.geoReference);
    this.features = new Map(this.catalog.features.map((f) => [f.id, f]));
    this.objects = new Map(); this.animators = []; this.time = 0; this.detailState = 'none';
    this._camLocal = new THREE.Vector3(); this._inv = new THREE.Matrix4(); this._v = new THREE.Vector3();
    this.reflection = null; this.timeOfDay = 'day';
  }

  // ------------------------------------------------------------------ dựng
  async init() {
    const t0 = performance.now();
    this._applyFeatureOverridesToLayout();
    this.field = new ParkField(this.layout, { cell: this.opts.quality === 'low' ? 1.6 : 1.0 });
    const terrain = buildTerrain({ layout: this.layout, field: this.field, textures: this.textures, quality: this.opts.quality, showSurround: this.opts.showSurround });
    this.terrain = terrain.mesh; this.farGroup.add(this.terrain);
    this.water = buildWater({ layout: this.layout, field: this.field, textures: this.textures, quality: this.opts.quality });
    this.farGroup.add(this.water.group);
    this.mountain = buildMountain({ layout: this.layout, field: this.field, textures: this.textures, spec: this.spec, uniforms: this.water.uniforms.shared });
    this._register('ROYAL_MOUNTAIN', this.mountain.group); this._register('ROYAL_COLUMNS', this.mountain.columns); this._register('WATERFALL', this.mountain.waterfall);
    this.farGroup.add(this.mountain.group, this.mountain.columns, this.mountain.waterfall);
    this.bridges = buildBridges({ layout: this.layout, field: this.field, features: this.catalog.features, textures: this.textures });
    this.bridges.group.children.forEach((g) => this._register(g.userData.featureId, g));
    this.farGroup.add(this.bridges.group);
    this.M = makeStructureMaterials(this.textures);
    for (const f of this.catalog.features) {
      if (f.lodGroup !== 'far') continue; const o = buildFeatureObject(f, { field: this.field, layout: this.layout, M: this.M });
      if (o) { this._register(f.id, o); this.farGroup.add(o); if (o.userData.animate) this.animators.push(o.userData.animate); }
    }
    // cây: LOD theo khoảng cách cho từng instance
    const excl = this._exclusions();
    this.palms = new PalmSystem({ instances: placePalms({ layout: this.layout, field: this.field, exclusions: excl, bridgeHeightAt: this.bridges.heightAt }), lodDistance: this.opts.quality === 'low' ? 90 : 170 });
    this.farGroup.add(this.palms.group); this._register('PALMS', this.palms.group);
    this._applyCalibration();
    this.stats = { buildMs: Math.round(performance.now() - t0), palms: this.palms.instances.length };
    this.dispatchEvent({ type: 'ready', stats: this.stats });
    if (this.opts.viewMode === 'visit') await this.loadDetail();
    return this;
  }

  /** Lớp chi tiết (tải lười): kiosk, chòi nghỉ, sân chơi, bến kayak, ô dù, ghế nằm, chòi cứu hộ… */
  async loadDetail() {
    if (this.detailState !== 'none') return this._detailPromise;
    this.detailState = 'loading'; this.dispatchEvent({ type: 'detail-loading' });
    this._detailPromise = (async () => {
      if (this.opts.detailGlbUrl) {
        const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
        const gltf = await new GLTFLoader().loadAsync(this.opts.detailGlbUrl); this.detailGroup.add(gltf.scene);
      } else {
        const list = this.catalog.features.filter((f) => f.lodGroup === 'near');
        for (let i = 0; i < list.length; i++) {
          const f = list[i]; const o = buildFeatureObject(f, { field: this.field, layout: this.layout, M: this.M });
          if (o) { this._register(f.id, o); this.detailGroup.add(o); if (o.userData.animate) this.animators.push(o.userData.animate); }
          if (i % 6 === 5) await idle();                       // chia nhỏ để không giật khung hình
        }
        const fur = buildBeachFurniture({ layout: this.layout, field: this.field, M: this.M, exclusions: this._exclusions() });
        this.detailGroup.add(fur.group); fur.group.children.forEach((c) => c.userData.featureId && this._register(c.userData.featureId, c));
        this.stats.furniture = fur.counts;
      }
      this._applyCalibration();
      this.detailState = 'loaded'; this.dispatchEvent({ type: 'detail-loaded', stats: this.stats });
    })();
    return this._detailPromise;
  }
  unloadDetail() { // giải phóng GPU khi rời công viên (giữ lại material/texture dùng chung)
    this.detailGroup.traverse((o) => { if (o.isMesh || o.isInstancedMesh) o.geometry.dispose(); });
    this.detailGroup.clear(); this.animators = this.animators.filter((a) => !a._detail);
    for (const f of this.catalog.features) if (f.lodGroup === 'near') this.objects.delete(f.id);
    this.detailState = 'none'; this.dispatchEvent({ type: 'detail-unloaded' });
  }
  setViewMode(mode) { this.opts.viewMode = mode; if (mode === 'visit') this.loadDetail(); this.detailGroup.visible = mode !== 'apartment'; }

  // ------------------------------------------------------------------ vòng lặp
  /** Gọi mỗi khung hình. renderer/scene chỉ cần khi bật phản xạ phẳng */
  update(dt, camera, renderer, scene) {
    this.time += dt; const u = this.water.uniforms.shared; u.uTime.value = this.time;
    for (const a of this.animators) a(this.time);
    if (camera) {
      this.root.updateMatrixWorld(); this._inv.copy(this.root.matrixWorld).invert();
      this._camLocal.copy(camera.position).applyMatrix4(this._inv);
      this.palms.update(this._camLocal);
      const px = this.mountain.waterfall.userData.pointMaterial; if (px && renderer) px.uniforms.uPx.value = renderer.getPixelRatio() * renderer.domElement.height / 900;
      if (this.opts.viewMode === 'auto') {
        const d = -this.field.park(this._camLocal.x, this._camLocal.z) * 1 + Math.max(0, this._camLocal.y - 150);
        if (d < this.opts.detailLoadDistance && this.detailState === 'none') this.loadDetail();
        this.detailGroup.visible = d < this.opts.detailLoadDistance * 1.25;
      }
      if (this.reflection && renderer && scene) {
        const ok = this.reflection.update(renderer, scene, camera, this.water.lagoon, [this.water.group, this.mountain.waterfall]);
        this.water.uniforms.lagoon.uReflStrength.value = ok ? this._reflStrength : 0;
        this.water.uniforms.lagoon.uReflTex.value = this.reflection.rt.texture; this.water.uniforms.lagoon.uReflMatrix.value.copy(this.reflection.textureMatrix);
      }
    }
  }
  /** Phản xạ mặt hồ thời gian thực (render thêm 1 lượt ở độ phân giải thấp). Tắt: enablePlanarReflection(false) */
  enablePlanarReflection(on = true, { resolution = 0.5, strength = 0.85 } = {}) {
    if (!on) { this.reflection?.dispose(); this.reflection = null; this.water.uniforms.lagoon.uReflStrength.value = 0; return; }
    this.reflection = new PlanarReflection({ resolution }); this._reflStrength = strength;
  }
  /** 'day' | 'sunset' | 'night' – điều chỉnh vật liệu phát sáng & nước (ánh sáng/bầu trời do sa bàn hoặc createEnvironment) */
  setTimeOfDay(name) {
    this.timeOfDay = name; const night = name === 'night' ? 1 : name === 'sunset' ? 0.25 : 0;
    this.water.uniforms.shared.uNight.value = night;
    const M = this.M; M.windowWarm.emissiveIntensity = night ? 2.2 * night : 0; M.glass.emissiveIntensity = night * 1.6; M.fabric.emissiveIntensity = night * 0.35;
    this.water.poolMat.emissive.set(night >= 1 ? '#0b4a6e' : '#000000'); this.water.poolMat.emissiveIntensity = night >= 1 ? 0.9 : 0;
    const bm = this.bridges.materials; bm.steelWhite.emissive.set(night >= 1 ? '#bfe6ff' : '#000000'); bm.steelWhite.emissiveIntensity = night >= 1 ? 0.6 : 0;
    bm.panel.emissiveIntensity = night >= 1 ? 0.9 : 0; bm.fascia.emissive?.set(night >= 1 ? '#113355' : '#000000');
    this.mountain.columnMat.emissive.set(night >= 1 ? '#5a3a10' : '#000000');
    this.dispatchEvent({ type: 'timeofday', value: name });
  }

  // ------------------------------------------------------------------ truy vấn
  /** Cao độ mặt đất / sàn cầu / núi tại park-local (m) */
  getHeightAt(x, z) {
    const b = this.bridges?.heightAt(x, z); if (b != null) return b;
    const m = this.mountain ? this.mountain.field.sample(x, z) : 0;
    if (m > 0.3) return baseHeight(this.field, x, z) + m;                     // núi (kể cả mặt bằng cột trên đỉnh)
    const L = this.field.lagoon(x, z), P = this.field.pool(x, z);
    if (L > 0) return 0; if (P > 0) return 0.35;
    return baseHeight(this.field, x, z);
  }
  getHeightAtWorld(p) { this._inv.copy(this.root.matrixWorld).invert(); const l = this._v.copy(p).applyMatrix4(this._inv); const y = this.getHeightAt(l.x, l.z); return this._v.set(l.x, y, l.z).applyMatrix4(this.root.matrixWorld).y; }
  getFeature(id) { return this.features.get(id); }
  listFeatures(filter = {}) { return [...this.features.values()].filter((f) => Object.entries(filter).every(([k, v]) => f[k] === v)); }
  getObject(id) { return this.objects.get(id); }
  /** Raycast → metadata tiện ích */
  pick(raycaster) {
    const hits = raycaster.intersectObject(this.root, true);
    for (const h of hits) { let o = h.object; while (o && !o.userData.featureId) o = o.parent; if (o) return { feature: this.getFeature(o.userData.featureId), point: h.point, object: o, distance: h.distance }; }
    return null;
  }
  /** Tâm tiện ích theo park-local [x, y, z] */
  getFeatureCenter(id) {
    const f = this.getFeature(id); if (!f) return null;
    if (f.position) return [f.position[0], this.getHeightAt(f.position[0], f.position[1]), f.position[1]];
    const o = this.objects.get(id); if (o) { const b = new THREE.Box3().setFromObject(o); const c = b.getCenter(new THREE.Vector3()).applyMatrix4(this._inv.copy(this.root.matrixWorld).invert()); return c.toArray(); }
    return null;
  }

  // ------------------------------------------------------------------ GIS
  setGeoReference(cfg) { this.geo.set(cfg); this.catalog.geoReference = { ...this.catalog.geoReference, ...this.geo.toJSON(), status: 'SET' }; this.dispatchEvent({ type: 'georeference', value: this.geo.toJSON() }); return this.geo; }
  /** Hiệu chỉnh bằng điểm khống chế: [{ local:[x,z], lonLat:[lon,lat] }] */
  calibrateFromControlPoints(pairs, opts) {
    const r = GeoReference.fromControlPoints(pairs, opts); this.geo = r.geo;
    this.catalog.geoReference = { ...this.catalog.geoReference, ...r.geo.toJSON(), status: 'CALIBRATED', controlPoints: pairs, rmsM: r.rmsM };
    return r;
  }
  localToLonLat(x, z, y = 0) { return this.geo.localToLonLat(x, z, y); }
  lonLatToLocal(lon, lat, alt) { return this.geo.lonLatToLocal(lon, lat, alt); }
  /**
   * Ma trận đặt module vào sa bàn: hệ sa bàn ENU (X = Đông, Y = lên, Z = Nam) có gốc tại sceneOriginLonLat.
   * Áp: park.root.matrix = park.getPlacementMatrix(...)  (matrixAutoUpdate = false)
   */
  getPlacementMatrix({ sceneOriginLon, sceneOriginLat, sceneOriginAltM = 0 } = {}) {
    const g = this.geo; g._req?.();
    const tmp = new GeoReference({ originLat: sceneOriginLat, originLon: sceneOriginLon, rotationDeg: 0 });
    const o = tmp.lonLatToLocal(g.originLon, g.originLat); // trong hệ sa bàn (rotation 0 → -Z = Bắc)
    const yaw = -THREE.MathUtils.degToRad(g.rotationDeg); // xoay quanh Y (CCW nhìn từ trên)
    const m = new THREE.Matrix4().compose(new THREE.Vector3(o.x, (g.originAltM ?? 0) - sceneOriginAltM, o.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(g.scale, g.scale, g.scale));
    return m;
  }
  /** Xuất GeoJSON (WGS84) các tiện ích & đường bao – cần geoReference */
  toGeoJSON() {
    const ll = ([x, z]) => { const q = this.geo.localToLonLat(x, z); return [q.lon, q.lat]; };
    const poly = (p) => [[...p.map(ll), ll(p[0])]];
    const feats = [];
    for (const [k, v] of Object.entries({ parkBoundary: this.layout.parkBoundary, lagoonOuter: this.layout.lagoonOuter, island: this.layout.island, mountain: this.layout.mountain, sandyPark: this.layout.sandyPark })) feats.push({ type: 'Feature', properties: { id: k, status: v.status }, geometry: { type: 'Polygon', coordinates: poly(v.polygon) } });
    for (const [k, v] of Object.entries(this.layout.pools)) feats.push({ type: 'Feature', properties: { id: 'WAVE_POOL_' + k.slice(1), areaM2: v.areaM2 }, geometry: { type: 'Polygon', coordinates: poly(v.polygon) } });
    for (const f of this.features.values()) {
      if (f.position) feats.push({ type: 'Feature', properties: { id: f.id, name: f.name, type: f.type, status: f.status }, geometry: { type: 'Point', coordinates: ll(f.position) } });
      if (f.path) feats.push({ type: 'Feature', properties: { id: f.id, name: f.name, type: f.type, status: f.status }, geometry: { type: 'LineString', coordinates: f.path.map(ll) } });
    }
    return { type: 'FeatureCollection', features: feats };
  }

  // ------------------------------------------------------------------ hiệu chỉnh
  /** Dời/xoay/tỷ lệ 1 công trình theo ảnh vệ tinh (park-local, m / radian). Áp dụng ngay. */
  setFeatureTransform(id, { dx = 0, dz = 0, dy = 0, rotY = 0, scale = 1 } = {}) {
    this.catalog.calibration.overrides[id] = { dx, dz, dy, rotY, scale }; this._applyCalibration([id]); this.dispatchEvent({ type: 'calibration', id });
  }
  setFeatureMeta(id, patch) { const f = this.features.get(id); if (!f) throw new Error('không có ' + id); Object.assign(f, patch); this.dispatchEvent({ type: 'meta', id }); return f; }
  /** Thay đường bao (parkBoundary | lagoonOuter | island | mountain | sandyPark | pool:P01…) rồi dựng lại toàn bộ */
  async setLayoutPolygon(key, polygon) {
    const entry = key.startsWith('pool:') ? this.layout.pools[key.slice(5)] : this.layout[key];
    if (!entry) throw new Error('RoyalWavePark3D: không có đường bao ' + key);
    entry.polygon = polygon.map(([x, z]) => [x, z]); entry.status = 'calibrated';
    if (key.startsWith('pool:')) { const a = Math.abs(polygon.reduce((s, [x1, z1], i) => { const [x2, z2] = polygon[(i + 1) % polygon.length]; return s + x1 * z2 - x2 * z1; }, 0)) / 2; entry.areaM2 = Math.round(a); }
    this.dispatchEvent({ type: 'layout', key }); return this.rebuild();
  }
  async rebuild() { const detail = this.detailState === 'loaded'; this.disposeGeometry(); this.farGroup.clear(); this.detailGroup.clear(); this.objects.clear(); this.animators = []; this.detailState = 'none'; await this.init(); if (detail) await this.loadDetail(); this.setTimeOfDay(this.timeOfDay); }
  exportCalibration() { return { geoReference: this.catalog.geoReference, overrides: this.catalog.calibration.overrides, layout: { parkBoundary: this.layout.parkBoundary, lagoonOuter: this.layout.lagoonOuter, island: this.layout.island, mountain: this.layout.mountain, pools: this.layout.pools, sandyPark: this.layout.sandyPark } }; }
  importCalibration(c) { if (c.geoReference?.originLat != null) this.setGeoReference(c.geoReference); if (c.layout) Object.assign(this.layout, c.layout); this.catalog.calibration.overrides = c.overrides ?? {}; return this.rebuild(); }

  // ------------------------------------------------------------------ xuất GLB
  /** Xuất GLB (binary). lod: 'far' (lớp xa) | 'detail' (chỉ lớp chi tiết, dùng cho detailGlbUrl) | 'all'.
   *  Nước shader → vật liệu PBR tĩnh; hạt bọt/màn thác (shader) bị bỏ; LOD giữ mức cao nhất. */
  async exportGLB({ lod = 'far', maxTextureSize = 2048 } = {}) {
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    if (lod !== 'far') await this.loadDetail();
    const src = new THREE.Group(); src.name = 'RoyalWavePark3D';
    const clone = this.root.clone(true); clone.matrix.identity(); clone.position.set(0, 0, 0); clone.quaternion.identity(); clone.scale.setScalar(1);
    if (lod === 'far') clone.children.filter((c) => c.name === 'LOD_detail_lazy').forEach((c) => clone.remove(c));
    if (lod === 'detail') clone.children.filter((c) => c.name === 'LOD_far').forEach((c) => clone.remove(c));
    clone.traverse((o) => { o.visible = true; });
    const lagoonStatic = new THREE.MeshStandardMaterial({ color: '#1aa6a2', roughness: 0.08, name: 'RWP_LagoonWater_static' });
    const poolStatic = new THREE.MeshStandardMaterial({ color: '#2a8fd0', roughness: 0.08, name: 'RWP_WavePoolWater_static' });
    const remove = [];
    clone.traverse((o) => {
      if (o.isLOD) { const keep = o.levels[0].object; o.levels.slice(1).forEach((l) => remove.push(l.object)); void keep; }
      if (o.isPoints || (o.material && o.material.isShaderMaterial)) remove.push(o);
      if (o.material === this.water.lagoonMat) { o.material = lagoonStatic; o.geometry = this._clipWaterGeometry(o.geometry, 'lagoon'); }
      if (o.material === this.water.poolMat) { o.material = poolStatic; o.geometry = this._clipWaterGeometry(o.geometry, 'pool'); }
      if (o.isInstancedMesh && o.count === 0) remove.push(o);
    });
    remove.forEach((o) => o.parent?.remove(o)); src.add(clone);
    clone.userData = { ...clone.userData, catalogVersion: this.catalog.version, geoReference: this.catalog.geoReference, note: 'Kích thước MÔ PHỎNG xem catalog.json' };
    return new Promise((res, rej) => new GLTFExporter().parse(src, res, rej, { binary: true, onlyVisible: false, maxTextureSize }));
  }
  _clipWaterGeometry(g, mode) { // tam giác ngoài mặt nước bị loại (do shader discard ở runtime)
    const p = g.attributes.position; const idx = g.index.array; const out = [];
    const inside = (i) => (mode === 'lagoon' ? this.field.lagoon(p.getX(i), p.getZ(i)) > -1 : this.field.pool(p.getX(i), p.getZ(i)) > -0.5);
    for (let t = 0; t < idx.length; t += 3) if (inside(idx[t]) || inside(idx[t + 1]) || inside(idx[t + 2])) out.push(idx[t], idx[t + 1], idx[t + 2]);
    const c = g.clone(); c.setIndex(out); return c;
  }

  // ------------------------------------------------------------------ nội bộ
  _register(id, obj) { if (!id || !obj) return; obj.userData.featureId = id; this.objects.set(id, obj); if (!obj.userData.basePosition) obj.userData.basePosition = obj.position.clone(); }
  _exclusions() {
    const r = { thatchDome: 22, thatchHall: 34, tentRestaurant: 30, gate: 12, slideTornado: 24, slideStormy: 36, coaster: 40, balloonTower: 10, zipline: 12, magicBike: 20, waterPlayground: 12, splashPlay: 12, kayakDock: 10, tentPavilion: 12, serviceKiosk: 6, kiosk: 5, restHut: 5, plaza: 12 };
    return this.catalog.features.filter((f) => f.position && r[f.type]).map((f) => ({ x: f.position[0], z: f.position[1], r: f.type === 'thatchDome' ? (f.radiusM.value + 5) : r[f.type] }));
  }
  _applyFeatureOverridesToLayout() { /* polygon đã hiệu chỉnh nằm trực tiếp trong layout – không cần biến đổi */ }
  _applyCalibration(ids) {
    const ov = this.catalog.calibration.overrides;
    for (const id of ids ?? Object.keys(ov)) {
      const o = this.objects.get(id), c = ov[id]; if (!o || !c) continue;
      const b = o.userData.basePosition ?? new THREE.Vector3();
      o.position.set(b.x + (c.dx ?? 0), b.y + (c.dy ?? 0), b.z + (c.dz ?? 0)); o.rotation.y = c.rotY ?? 0; o.scale.setScalar(c.scale ?? 1);
    }
  }
  disposeGeometry() { this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.field?.dispose(); }
  dispose() { this.disposeGeometry(); this.reflection?.dispose(); this.textures.dispose(); this.root.removeFromParent(); }
}

const idle = () => new Promise((r) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => r(), { timeout: 50 }) : setTimeout(r, 0)));
export { GeoReference } from './geo.js';
export { CameraRig } from './CameraRig.js';
export { createEnvironment, PRESETS } from './environment.js';
