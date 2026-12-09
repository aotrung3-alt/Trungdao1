import * as THREE from 'three';
import { bbox } from '../geometry/polygon.js';

export const POOL_LEVEL = 0.35; // mặt nước bể sóng cao hơn Laguna (m) – MÔ PHỎNG

// Shader nước: mở rộng MeshStandardMaterial (giữ chiếu sáng PBR, envMap, sương mù, bóng đổ của three.js)
// LAGOON: màu xanh ngọc theo độ sâu + bọt vỗ bờ + (tuỳ chọn) phản xạ phẳng thời gian thực
// POOL  : sóng động lan từ máy tạo sóng, dâng cao khi vào bãi thoải, vỡ bọt trắng, dải màu bãi
const COMMON_HEAD = /* glsl */`
uniform sampler2D uField; uniform vec4 uFieldBounds; uniform float uTime; uniform sampler2D uWaterNormal;
uniform float uNight; uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uShallow; uniform vec3 uSandWet;
uniform float uWaveAmp; uniform float uWaveLen; uniform float uWaveSpeed;
varying vec3 vParkPos; varying vec3 vViewT; varying vec3 vViewB; varying vec3 vViewN;
vec4 sampleField(vec2 p){ return texture2D(uField, (p - uFieldBounds.xy) / uFieldBounds.zw); }
// sóng bể: trả về (độ cao, độ dốc theo pha, hệ số bọt)
vec3 poolWave(float phase, float a, float t){
  float k = 6.2831853 / uWaveLen;
  float ph = phase * k - t * uWaveSpeed * k;
  float setEnv = 0.55 + 0.45 * sin(t * 0.21 + phase * 0.01);            // nhịp từng đợt sóng
  float shoal = mix(0.55, 1.35, smoothstep(0.15, 0.62, a));             // sóng dâng khi vào vùng nông
  float breakF = 1.0 - smoothstep(0.66, 0.97, a);                       // tắt dần sau điểm vỡ
  float c = 0.5 + 0.5 * cos(ph);
  float crest = pow(c, 2.6);
  float h = uWaveAmp * setEnv * shoal * breakF * (crest - 0.28);
  float dh = uWaveAmp * setEnv * shoal * breakF * (-2.6 * pow(c, 1.6) * 0.5 * sin(ph)) * k;
  float foam = smoothstep(0.62, 0.92, crest) * smoothstep(0.5, 0.7, a) * setEnv + smoothstep(0.86, 0.99, a) * (0.45 + 0.35 * c);
  return vec3(h, dh, foam);
}`;

function patchShader(mat, mode, uniforms) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON_HEAD}\nuniform mat4 uReflMatrix; varying vec4 vReflCoord;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 fv = sampleField(transformed.xz);
        ${mode === 'pool' ? `float inside = smoothstep(0.0, 2.5, fv.g);
        vec3 w = poolWave(fv.b, fv.a, uTime); transformed.y += w.x * inside;` : ''}
        vParkPos = transformed;
        vViewT = normalize(normalMatrix * vec3(1.0,0.0,0.0)); vViewB = normalize(normalMatrix * vec3(0.0,0.0,1.0)); vViewN = normalize(normalMatrix * vec3(0.0,1.0,0.0));
        vReflCoord = uReflMatrix * modelMatrix * vec4(transformed, 1.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON_HEAD}\nuniform sampler2D uReflTex; uniform float uReflStrength; varying vec4 vReflCoord;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 F = sampleField(vParkPos.xz);
        float foam = 0.0; vec3 wcol;
        ${mode === 'lagoon' ? `
        if (F.r < -1.0) discard;
        float dep = max(F.r, 0.0);
        wcol = mix(uShallow, uMid, smoothstep(0.0, 6.0, dep));
        wcol = mix(wcol, uDeep, smoothstep(5.0, 34.0, dep));
        wcol = mix(uSandWet, wcol, smoothstep(-0.6, 1.6, F.r));
        float lap = sin(uTime * 1.1 + vParkPos.x * 0.13 + vParkPos.z * 0.09) * 0.6;
        float nfo = texture2D(uWaterNormal, vParkPos.xz * 0.11 + uTime * 0.01).r;
        foam = (1.0 - smoothstep(0.0, 1.6 + lap, F.r)) * smoothstep(0.35, 0.7, nfo + 0.25);` : `
        if (F.g < -0.6) discard;
        float a = F.a;
        wcol = mix(uDeep, uMid, smoothstep(0.25, 0.62, a));
        wcol = mix(wcol, uShallow, smoothstep(0.6, 0.85, a));
        wcol = mix(wcol, uSandWet, smoothstep(0.9, 1.0, a));
        wcol = mix(wcol * 1.12, wcol, smoothstep(0.0, 2.0, F.g));
        vec3 W = poolWave(F.b, F.a, uTime);
        float nfo = texture2D(uWaterNormal, vParkPos.xz * 0.15 + vec2(uTime * 0.03, 0.0)).r;
        foam = clamp(W.z * (0.55 + 0.9 * nfo), 0.0, 1.0);
        foam = max(foam, (1.0 - smoothstep(0.0, 1.2, F.g)) * 0.5);`}
        wcol *= mix(1.0, 0.55, uNight);
        diffuseColor.rgb = mix(wcol, vec3(0.95, 0.97, 0.98), foam);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.55, foam);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 uvA = vParkPos.xz / 31.0 + vec2(uTime * 0.011, uTime * 0.007);
        vec2 uvB = vParkPos.xz / 11.0 + vec2(-uTime * 0.017, uTime * 0.013);
        vec3 nA = texture2D(uWaterNormal, uvA).xyz * 2.0 - 1.0; vec3 nB = texture2D(uWaterNormal, uvB).xyz * 2.0 - 1.0;
        vec3 nL = normalize(vec3(nA.x + nB.x, 2.6, nA.y + nB.y));
        ${mode === 'pool' ? `
        float e = 1.0;
        float pa = F.b; float px = sampleField(vParkPos.xz + vec2(e, 0.0)).b; float pz = sampleField(vParkPos.xz + vec2(0.0, e)).b;
        vec2 gradPhase = vec2(px - pa, pz - pa) / e;
        vec3 Wn = poolWave(F.b, F.a, uTime);
        float insideN = smoothstep(0.0, 2.5, F.g);
        nL = normalize(nL + vec3(-Wn.y * gradPhase.x, 0.0, -Wn.y * gradPhase.y) * 1.3 * insideN);` : ''}
        normal = normalize(vViewT * nL.x + vViewN * nL.y + vViewB * nL.z);`)
      .replace('#include <tonemapping_fragment>', `
        ${mode === 'lagoon' ? `
        if (uReflStrength > 0.0) {
          vec2 ruv = vReflCoord.xy / vReflCoord.w + nL.xz * 0.035;
          vec3 refl = texture2D(uReflTex, ruv).rgb;
          float fres = clamp(0.25 + 0.75 * pow(1.0 - abs(dot(normalize(-vViewPosition), normal)), 4.0), 0.0, 1.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, refl, fres * uReflStrength * (1.0 - foam));
        }` : ''}
        #include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => 'rwp-water-' + mode;
}

/** Lưới phẳng (đã nằm trên XZ) phủ bbox, mật độ cell */
function gridGeometry(bb, cell, y) {
  const g = new THREE.PlaneGeometry(bb.w, bb.d, Math.max(1, Math.round(bb.w / cell)), Math.max(1, Math.round(bb.d / cell)));
  g.rotateX(-Math.PI / 2); g.translate(bb.x0 + bb.w / 2, y, bb.z0 + bb.d / 2); return g;
}

export function buildWater({ layout, field, textures, quality = 'high' }) {
  const shared = { uField: { value: field.texture }, uFieldBounds: { value: field.bounds }, uTime: { value: 0 }, uWaterNormal: { value: textures.get('water_normal') }, uNight: { value: 0 } };
  const reflection = { uReflTex: { value: null }, uReflStrength: { value: 0 }, uReflMatrix: { value: new THREE.Matrix4() } };

  // Laguna – xanh ngọc (theo ảnh flycam)
  const lagoonU = { ...shared, ...reflection,
    uDeep: { value: new THREE.Color('#0c7f86') }, uMid: { value: new THREE.Color('#1fb3ad') }, uShallow: { value: new THREE.Color('#8fdcc8') }, uSandWet: { value: new THREE.Color('#cfe3cf') },
    uWaveAmp: { value: 0 }, uWaveLen: { value: 10 }, uWaveSpeed: { value: 1 } };
  const lagoonMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.0 });
  patchShader(lagoonMat, 'lagoon', lagoonU); lagoonMat.name = 'RWP_LagoonWater';
  const lb = bbox(layout.lagoonOuter.polygon); lb.x0 -= 4; lb.z0 -= 4; lb.w += 8; lb.d += 8;
  const lagoon = new THREE.Mesh(gridGeometry(lb, 50, 0), lagoonMat);
  lagoon.name = 'LAGOON_water'; lagoon.receiveShadow = true; lagoon.userData.featureId = 'LAGOON';

  // Bể sóng – dải xanh đậm → xanh lơ → xanh lá nhạt → cát (theo ảnh flycam bể sóng)
  const poolU = { ...shared, ...reflection,
    uDeep: { value: new THREE.Color('#1d47b3') }, uMid: { value: new THREE.Color('#2aa6d8') }, uShallow: { value: new THREE.Color('#8fd6b5') }, uSandWet: { value: new THREE.Color('#e6d7a6') },
    uWaveAmp: { value: 0.75 }, uWaveLen: { value: 22 }, uWaveSpeed: { value: 3.6 } };
  const poolMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.0 });
  patchShader(poolMat, 'pool', poolU); poolMat.name = 'RWP_WavePoolWater';
  const group = new THREE.Group(); group.name = 'Water'; group.add(lagoon);
  const cell = quality === 'low' ? 2.5 : 1.25;
  for (const [k, p] of Object.entries(layout.pools)) {
    const b = bbox(p.polygon); b.x0 -= 2; b.z0 -= 2; b.w += 4; b.d += 4;
    const m = new THREE.Mesh(gridGeometry(b, cell, POOL_LEVEL), poolMat);
    m.name = `WAVE_POOL_${k.slice(1)}_water`; m.userData.featureId = `WAVE_POOL_${k.slice(1)}`; m.receiveShadow = true; group.add(m);
  }
  return { group, lagoon, lagoonMat, poolMat, uniforms: { shared, lagoon: lagoonU, pool: poolU, reflection } };
}

/** Phản xạ phẳng thời gian thực cho mặt Laguna (bật khi cần chất lượng cao) */
export class PlanarReflection {
  constructor({ resolution = 0.5 } = {}) {
    this.rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType });
    this.res = resolution; this.cam = new THREE.PerspectiveCamera(); this.textureMatrix = new THREE.Matrix4();
    this._plane = new THREE.Plane(); this._n = new THREE.Vector3(); this._p = new THREE.Vector3(); this._v = new THREE.Vector3();
    this._lookAt = new THREE.Vector3(); this._target = new THREE.Vector3(); this._q = new THREE.Vector4(); this._clip = new THREE.Vector4();
  }
  update(renderer, scene, camera, waterMesh, hideList = []) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(64, Math.round(size.x * this.res)), h = Math.max(64, Math.round(size.y * this.res));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const n = this._n.set(0, 1, 0).transformDirection(waterMesh.matrixWorld), p = this._p.setFromMatrixPosition(waterMesh.matrixWorld);
    const cpos = this._v.setFromMatrixPosition(camera.matrixWorld);
    if (cpos.clone().sub(p).dot(n) < 0) return false;
    const mirror = (src, out) => out.copy(src).sub(p).reflect(n).negate().add(p);
    const view = mirror(cpos, new THREE.Vector3());
    const rot = new THREE.Matrix4().extractRotation(camera.matrixWorld);
    this._lookAt.set(0, 0, -1).applyMatrix4(rot).add(cpos);
    const target = mirror(this._lookAt, this._target);
    const up = new THREE.Vector3(0, 1, 0).applyMatrix4(rot).reflect(n);
    const c = this.cam; c.position.copy(view); c.up.copy(up); c.lookAt(target);
    c.far = camera.far; c.near = camera.near; c.updateMatrixWorld(); c.projectionMatrix.copy(camera.projectionMatrix);
    this.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // clip plane xiên (Lengyel) để không phản xạ phần dưới nước
    this._plane.setFromNormalAndCoplanarPoint(n, p); this._plane.applyMatrix4(c.matrixWorldInverse);
    const cp = this._clip.set(this._plane.normal.x, this._plane.normal.y, this._plane.normal.z, this._plane.constant);
    const pm = c.projectionMatrix; const q = this._q;
    q.x = (Math.sign(cp.x) + pm.elements[8]) / pm.elements[0]; q.y = (Math.sign(cp.y) + pm.elements[9]) / pm.elements[5]; q.z = -1.0; q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    cp.multiplyScalar(2.0 / cp.dot(q));
    pm.elements[2] = cp.x; pm.elements[6] = cp.y; pm.elements[10] = cp.z + 1.0; pm.elements[14] = cp.w;
    const vis = [waterMesh, ...hideList].map((o) => [o, o.visible]); vis.forEach(([o]) => (o.visible = false));
    const prevRT = renderer.getRenderTarget(), prevXR = renderer.xr.enabled, prevShadow = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c);
    renderer.setRenderTarget(prevRT); renderer.xr.enabled = prevXR; renderer.shadowMap.autoUpdate = prevShadow;
    vis.forEach(([o, v]) => (o.visible = v));
    return true;
  }
  dispose() { this.rt.dispose(); }
}
