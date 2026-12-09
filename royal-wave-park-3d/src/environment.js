import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

// Môi trường xem thử: bầu trời vật lý, mặt trời/mặt trăng, ánh sáng bán cầu, env-map PMREM (phản xạ nước),
// 3 chế độ ngày / hoàng hôn / đêm. Sa bàn tổng thể có thể dùng môi trường riêng và chỉ gọi park.setTimeOfDay().
// LƯU Ý: phương vị mặt trời tính theo hướng Bắc chỉ đúng khi đã có geoReference.rotationDeg.
export const PRESETS = {
  day: { elev: 58, azim: 135, turbidity: 2.6, rayleigh: 2.4, mie: 0.003, mieG: 0.78, sun: '#fff1de', sunI: 2.7, hemiSky: '#bfe0ff', hemiGround: '#bcae90', hemiI: 0.45, exposure: 0.42, fog: '#bcd6e6', fogD: 0.00009, night: 0 },
  sunset: { elev: 3.2, azim: 255, turbidity: 9, rayleigh: 2.8, mie: 0.006, mieG: 0.92, sun: '#ffab66', sunI: 2.1, hemiSky: '#ffc59c', hemiGround: '#6e5a4e', hemiI: 0.42, exposure: 0.55, fog: '#e9b79a', fogD: 0.00016, night: 0.25 },
  night: { elev: -12, azim: 255, turbidity: 2, rayleigh: 0.4, mie: 0.002, mieG: 0.7, sun: '#9fb7ff', sunI: 0.28, hemiSky: '#3a5285', hemiGround: '#1c2230', hemiI: 0.4, exposure: 0.75, fog: '#0d1626', fogD: 0.00018, night: 1 },
};

export function createEnvironment({ renderer, scene, shadowSize = 340, shadowMapSize = 4096 }) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const sky = new Sky(); sky.scale.setScalar(18000); sky.name = 'RWP_Sky'; scene.add(sky);
  const sun = new THREE.DirectionalLight('#ffffff', 3); sun.name = 'RWP_Sun'; sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize); const sc = sun.shadow.camera; sc.left = sc.bottom = -shadowSize / 2; sc.right = sc.top = shadowSize / 2; sc.near = 1; sc.far = 2500; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight('#cfe8ff', '#d8cdb0', 0.7); scene.add(hemi);
  scene.fog = new THREE.FogExp2('#cfe2ee', 0.0001);
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;
  const skyScene = new THREE.Scene(); const skyClone = new Sky(); skyClone.scale.setScalar(1000); skyScene.add(skyClone);
  const sunDir = new THREE.Vector3(), lightVec = new THREE.Vector3(0, 1, 0); let preset = 'day';
  const nightStars = makeStars(); nightStars.visible = false; scene.add(nightStars);

  function apply(name, park) {
    const p = PRESETS[name]; if (!p) throw new Error('preset không hợp lệ: ' + name); preset = name;
    const phi = THREE.MathUtils.degToRad(90 - Math.max(p.elev, -4)), th = THREE.MathUtils.degToRad(p.azim);
    sunDir.setFromSphericalCoords(1, phi, th);
    for (const s of [sky, skyClone]) { const u = s.material.uniforms; u.turbidity.value = p.turbidity; u.rayleigh.value = p.rayleigh; u.mieCoefficient.value = p.mie; u.mieDirectionalG.value = p.mieG; u.sunPosition.value.copy(sunDir); }
    const lightDir = p.elev < 0 ? new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(40), th + Math.PI) : sunDir; // đêm: ánh trăng
    lightVec.copy(lightDir); sun.position.copy(lightDir).multiplyScalar(900); sun.color.set(p.sun); sun.intensity = p.sunI;
    hemi.color.set(p.hemiSky); hemi.groundColor.set(p.hemiGround); hemi.intensity = p.hemiI;
    renderer.toneMappingExposure = p.exposure; scene.fog.color.set(p.fog); scene.fog.density = p.fogD;
    envRT?.dispose(); envRT = pmrem.fromScene(skyScene, 0, 1, 5000); scene.environment = envRT.texture;
    scene.environmentIntensity = name === 'night' ? 0.35 : 0.7;
    sky.visible = true; nightStars.visible = name === 'night';
    if (park) park.setTimeOfDay(name);
  }
  const _t = new THREE.Vector3();
  /** Giữ khung bóng đổ quanh điểm nhìn để bóng sắc nét */
  function update(focus) { _t.copy(focus); sun.target.position.copy(_t); sun.position.copy(_t).addScaledVector(lightVec, 900); sun.target.updateMatrixWorld(); }
  return { sky, sun, hemi, apply, update, get preset() { return preset; }, dispose() { envRT?.dispose(); pmrem.dispose(); } };
}

function makeStars() {
  const n = 1500, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = new THREE.Vector3().randomDirection(); v.y = Math.abs(v.y) + 0.05; v.normalize().multiplyScalar(16000); p.set([v.x, v.y, v.z], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const s = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })); s.name = 'RWP_Stars'; return s;
}
