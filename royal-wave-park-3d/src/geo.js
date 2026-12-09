// Định vị GIS: local (mét, X/Z, Y lên) ↔ WGS84 qua mặt phẳng tiếp tuyến ENU tại điểm gốc.
// Không có giá trị mặc định cho toạ độ / hướng Bắc: khi chưa đặt, mọi hàm GIS ném lỗi rõ ràng.
// Sai số phép chiếu tiếp tuyến < 1 cm trong bán kính 2 km – đủ cho quy mô công viên.
const R_EARTH = 6378137.0, F = 1 / 298.257223563, E2 = F * (2 - F);
const D2R = Math.PI / 180;

export class GeoReference {
  constructor(cfg = {}) { this.set(cfg); }
  /**
   * @param {object} cfg
   * originLat, originLon: WGS84 của điểm local (0,0,0)
   * originAltM: cao độ (m) của mặt nước Laguna y=0
   * rotationDeg: góc (độ, theo chiều kim đồng hồ nhìn từ trên) từ hướng BẮC THẬT tới trục -Z local ("lên" bản đồ)
   * scale: hệ số tỷ lệ local→thực (mặc định 1; ≠1 chỉ khi hiệu chỉnh theo điểm khống chế)
   */
  set({ originLat = null, originLon = null, originAltM = null, rotationDeg = null, scale = 1 } = {}) {
    Object.assign(this, { originLat, originLon, originAltM, rotationDeg, scale });
    if (this.isSet) {
      const s = Math.sin(originLat * D2R);
      const N = R_EARTH / Math.sqrt(1 - E2 * s * s); const M = (R_EARTH * (1 - E2)) / Math.pow(1 - E2 * s * s, 1.5);
      this._mPerDegLat = M * D2R; this._mPerDegLon = N * Math.cos(originLat * D2R) * D2R;
    }
    return this;
  }
  get isSet() { return this.originLat != null && this.originLon != null && this.rotationDeg != null; }
  _req() { if (!this.isSet) throw new Error('RoyalWavePark3D: chưa có geoReference (originLat/originLon/rotationDeg). Không tự suy diễn toạ độ – hãy gọi setGeoReference() hoặc calibrateFromControlPoints().'); }
  /** local [x, z] → {east, north} (m) */
  localToEN(x, z) {
    this._req(); const th = this.rotationDeg * D2R, c = Math.cos(th), s = Math.sin(th);
    // trục -Z local hợp với Bắc góc th (cw). Vector "lên bản đồ" = (sin th, cos th) trong (E,N)
    const ux = x * this.scale, uz = -z * this.scale; // uz: thành phần theo "lên bản đồ"
    return { east: ux * c + uz * s, north: -ux * s + uz * c };
  }
  ENToLocal(east, north) {
    this._req(); const th = this.rotationDeg * D2R, c = Math.cos(th), s = Math.sin(th);
    const ux = east * c - north * s, uz = east * s + north * c;
    return [ux / this.scale, -uz / this.scale];
  }
  localToLonLat(x, z, y = 0) {
    const { east, north } = this.localToEN(x, z);
    return { lon: this.originLon + east / this._mPerDegLon, lat: this.originLat + north / this._mPerDegLat, alt: this.originAltM != null ? this.originAltM + y : null };
  }
  lonLatToLocal(lon, lat, alt = null) {
    this._req();
    const [x, z] = this.ENToLocal((lon - this.originLon) * this._mPerDegLon, (lat - this.originLat) * this._mPerDegLat);
    return { x, z, y: alt != null && this.originAltM != null ? alt - this.originAltM : 0 };
  }
  toJSON() { return { originLat: this.originLat, originLon: this.originLon, originAltM: this.originAltM, rotationDeg: this.rotationDeg, scale: this.scale }; }

  /**
   * Hiệu chỉnh từ ≥2 điểm khống chế (vd. góc cầu, mép hồ đo trên ảnh vệ tinh).
   * pairs: [{ local:[x,z], lonLat:[lon,lat] }]
   * allowScale=false: chỉ xoay + tịnh tiến (giữ kích thước mô hình) – khuyến nghị khi kích thước đã chốt
   * Trả về { geo, residualsM, rmsM }
   */
  static fromControlPoints(pairs, { allowScale = false, originAltM = null } = {}) {
    if (!pairs || pairs.length < 2) throw new Error('Cần tối thiểu 2 điểm khống chế');
    const lat0 = pairs.reduce((s, p) => s + p.lonLat[1], 0) / pairs.length, lon0 = pairs.reduce((s, p) => s + p.lonLat[0], 0) / pairs.length;
    const tmp = new GeoReference({ originLat: lat0, originLon: lon0, rotationDeg: 0 });
    // điểm đích trong (E,N); điểm nguồn trong (x, -z) = (phải, lên bản đồ)
    const src = pairs.map((p) => [p.local[0], -p.local[1]]);
    const dst = pairs.map((p) => [(p.lonLat[0] - lon0) * tmp._mPerDegLon, (p.lonLat[1] - lat0) * tmp._mPerDegLat]);
    const n = src.length; const ms = [0, 0], md = [0, 0];
    src.forEach((s, i) => { ms[0] += s[0] / n; ms[1] += s[1] / n; md[0] += dst[i][0] / n; md[1] += dst[i][1] / n; });
    let a = 0, b = 0, ss = 0;
    src.forEach((s, i) => { const sx = s[0] - ms[0], sy = s[1] - ms[1], dx = dst[i][0] - md[0], dy = dst[i][1] - md[1]; a += sx * dx + sy * dy; b += sx * dy - sy * dx; ss += sx * sx + sy * sy; });
    const ang = Math.atan2(b, a); // CCW angle (E,N)
    const k = allowScale ? Math.hypot(a, b) / ss : 1;
    // (E,N) = k R(ang) (src - ms) + md ; local origin (0,0) → E,N:
    const c = Math.cos(ang), s = Math.sin(ang);
    const oE = md[0] + k * (c * -ms[0] - s * -ms[1]), oN = md[1] + k * (s * -ms[0] + c * -ms[1]);
    const rotationDeg = -ang / D2R; // cw từ Bắc tới "lên bản đồ"
    const geo = new GeoReference({ originLat: lat0 + oN / tmp._mPerDegLat, originLon: lon0 + oE / tmp._mPerDegLon, originAltM, rotationDeg: ((rotationDeg % 360) + 360) % 360, scale: k });
    const residualsM = pairs.map((p) => { const q = geo.localToLonLat(p.local[0], p.local[1]); return Math.hypot((q.lon - p.lonLat[0]) * geo._mPerDegLon, (q.lat - p.lonLat[1]) * geo._mPerDegLat); });
    return { geo, residualsM, rmsM: Math.sqrt(residualsM.reduce((t, r) => t + r * r, 0) / residualsM.length) };
  }
}
