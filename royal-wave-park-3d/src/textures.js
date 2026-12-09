import * as THREE from 'three';

// Thư viện texture DÙNG CHUNG: mỗi file chỉ tải 1 lần, mọi material tham chiếu cùng đối tượng.
// Tải lười (lazy) – chỉ khi material đầu tiên cần đến.
export const TEXTURE_FILES = {
  rock_albedo: 'rock_albedo.jpg', rock_normal: 'rock_normal.jpg', rock_roughness: 'rock_roughness.jpg',
  thatch_albedo: 'thatch_albedo.jpg', thatch_normal: 'thatch_normal.jpg',
  sand_albedo: 'sand_albedo.jpg', sand_normal: 'sand_normal.jpg',
  water_normal: 'water_normal.jpg', paving_albedo: 'paving_albedo.jpg',
  bridge_panel: 'bridge_panel.png', wood_albedo: 'wood_albedo.jpg',
};
const COLOR_TEX = new Set(['rock_albedo', 'thatch_albedo', 'sand_albedo', 'paving_albedo', 'bridge_panel', 'wood_albedo']);

export class TextureLibrary {
  /**
   * @param {object} opt
   * @param {string} [opt.baseUrl] thư mục chứa texture (vd. './textures/')
   * @param {Object<string,string>} [opt.urls] ghi đè url từng texture (vd. data URI khi đóng gói 1 file HTML)
   * @param {number} [opt.anisotropy]
   */
  constructor({ baseUrl = './textures/', urls = {}, anisotropy = 4, manager } = {}) {
    this.baseUrl = baseUrl; this.urls = urls; this.anisotropy = anisotropy;
    this.loader = new THREE.TextureLoader(manager); this.cache = new Map();
  }
  url(name) { return this.urls[name] || this.baseUrl + TEXTURE_FILES[name]; }
  get(name) {
    if (this.cache.has(name)) return this.cache.get(name);
    const tex = this.loader.load(this.url(name), undefined, undefined, () => {
      // lỗi tải → texture 1px trung tính để không vỡ material
      const fallback = name.includes('normal') ? [128, 128, 255, 255] : [200, 200, 200, 255];
      tex.image = { data: new Uint8Array(fallback), width: 1, height: 1 }; tex.isDataTexture = true; tex.needsUpdate = true;
      console.warn('[RoyalWavePark3D] không tải được texture', name);
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = this.anisotropy;
    if (COLOR_TEX.has(name)) tex.colorSpace = THREE.SRGBColorSpace;
    tex.name = name; this.cache.set(name, tex); return tex;
  }
  /** Bản sao chia sẻ cùng ảnh nhưng khác repeat (Texture.clone dùng chung Source → không tải lại) */
  variant(name, repeatX, repeatY = repeatX) {
    const key = `${name}@${repeatX}x${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const t = this.get(name).clone(); t.repeat.set(repeatX, repeatY); this.cache.set(key, t); return t;
  }
  dispose() { this.cache.forEach((t) => t.dispose()); this.cache.clear(); }
}
