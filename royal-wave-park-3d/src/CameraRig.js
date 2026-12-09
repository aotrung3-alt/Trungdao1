import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * Camera 2 chế độ cho module (sa bàn có thể dùng camera riêng):
 *  - 'flycam' : bay quanh điểm nhìn (kéo chuột xoay, cuộn zoom, chuột phải/2 ngón dời), WASD/QE dời & lên xuống
 *  - 'eye'    : đứng ngang tầm mắt 1,65 m, bám mặt đất/sàn cầu, kéo chuột nhìn, WASD đi bộ (Shift = chạy)
 * flyTo(): chuyển cảnh mượt giữa các điểm nhìn.
 */
export class CameraRig {
  constructor({ camera, domElement, park, eyeHeight = 1.65 }) {
    this.camera = camera; this.dom = domElement; this.park = park; this.eyeHeight = eyeHeight; this.mode = 'flycam';
    this.orbit = new OrbitControls(camera, domElement); this.orbit.enableDamping = true; this.orbit.dampingFactor = 0.08;
    this.orbit.maxPolarAngle = THREE.MathUtils.degToRad(88); this.orbit.minDistance = 8; this.orbit.maxDistance = 4000; this.orbit.screenSpacePanning = false;
    this.keys = new Set(); this.yaw = 0; this.pitch = 0; this._drag = null; this._tween = null;
    this._onKey = (e) => { if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; e.type === 'keydown' ? this.keys.add(e.code) : this.keys.delete(e.code); };
    addEventListener('keydown', this._onKey); addEventListener('keyup', this._onKey);
    this._pd = (e) => { if (this.mode !== 'eye') return; this._drag = { x: e.clientX, y: e.clientY }; this.dom.setPointerCapture?.(e.pointerId); };
    this._pm = (e) => { if (this.mode !== 'eye' || !this._drag) return; this.yaw -= (e.clientX - this._drag.x) * 0.0035; this.pitch = THREE.MathUtils.clamp(this.pitch - (e.clientY - this._drag.y) * 0.0035, -1.3, 1.3); this._drag = { x: e.clientX, y: e.clientY }; };
    this._pu = () => { this._drag = null; };
    this.dom.addEventListener('pointerdown', this._pd); this.dom.addEventListener('pointermove', this._pm); addEventListener('pointerup', this._pu);
  }
  setMode(mode) {
    if (mode === this.mode) return; this.mode = mode;
    if (mode === 'eye') {
      this.orbit.enabled = false; const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
      this.yaw = Math.atan2(-dir.x, -dir.z); this.pitch = 0;
      const p = this.camera.position; p.y = this.park.getHeightAtWorld(p) + this.eyeHeight;
    } else {
      this.orbit.enabled = true; const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
      this.orbit.target.copy(this.camera.position).addScaledVector(dir, 60); this.orbit.target.y = 0;
    }
  }
  /** Bay tới điểm nhìn: pos & target theo toạ độ world. Trả về Promise */
  flyTo(pos, target, duration = 2.2) {
    const p0 = this.camera.position.clone(), t0 = this.mode === 'flycam' ? this.orbit.target.clone() : this.camera.position.clone().add(this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(50));
    return new Promise((res) => { this._tween = { p0, t0, p1: pos.clone(), t1: target.clone(), t: 0, d: duration, res }; });
  }
  update(dt) {
    if (this._tween) {
      const tw = this._tween; tw.t += dt / tw.d; const k = tw.t >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * tw.t);
      const arc = Math.sin(Math.PI * k) * tw.p0.distanceTo(tw.p1) * 0.18;
      this.camera.position.lerpVectors(tw.p0, tw.p1, k).y += arc; const tg = new THREE.Vector3().lerpVectors(tw.t0, tw.t1, k);
      if (this.mode === 'flycam') { this.orbit.target.copy(tg); this.camera.lookAt(tg); } else { this.camera.lookAt(tg); const d = tg.clone().sub(this.camera.position); this.yaw = Math.atan2(-d.x, -d.z); this.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); }
      if (tw.t >= 1) { this._tween = null; tw.res(); } return;
    }
    const K = this.keys; const run = K.has('ShiftLeft') || K.has('ShiftRight');
    const f = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0);
    const r = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0);
    if (this.mode === 'eye') {
      const sp = (run ? 9 : 3.2) * dt; const fw = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), rt = new THREE.Vector3(-fw.z, 0, fw.x);
      const p = this.camera.position; p.addScaledVector(fw, f * sp).addScaledVector(rt, r * sp);
      const gy = this.park.getHeightAtWorld(p) + this.eyeHeight; p.y += (gy - p.y) * Math.min(1, dt * 10);
      this.camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    } else {
      const dist = this.camera.position.distanceTo(this.orbit.target); const sp = Math.max(10, dist * 0.6) * dt * (run ? 3 : 1);
      const fw = new THREE.Vector3(); this.camera.getWorldDirection(fw); fw.y = 0; fw.normalize(); const rt = new THREE.Vector3(-fw.z, 0, fw.x);
      const up = (K.has('KeyE') ? 1 : 0) - (K.has('KeyQ') ? 1 : 0);
      const move = new THREE.Vector3().addScaledVector(fw, f * sp).addScaledVector(rt, r * sp).add(new THREE.Vector3(0, up * sp, 0));
      if (move.lengthSq()) { this.camera.position.add(move); this.orbit.target.add(move); }
      this.orbit.update();
    }
  }
  dispose() { removeEventListener('keydown', this._onKey); removeEventListener('keyup', this._onKey); this.dom.removeEventListener('pointerdown', this._pd); this.dom.removeEventListener('pointermove', this._pm); removeEventListener('pointerup', this._pu); this.orbit.dispose(); }
}
