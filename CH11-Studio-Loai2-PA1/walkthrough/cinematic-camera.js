/*!
 * TrungDaoWalkthroughEngine — cinematic-camera.js
 * Gimbal-like first-person camera rig.
 *
 *  - Horizontal FOV is the user-facing value (90–120°, default 110°). The vertical FOV given to
 *    THREE.PerspectiveCamera is derived from it and the viewport aspect, and clamped separately
 *    for landscape / portrait screens (never assigns the horizontal value to camera.fov).
 *  - Rectilinear projection only. Verticals stay vertical: looking up/down is done first with an
 *    architectural lens shift (off-axis projection, like a tilt-shift lens) and only the rest
 *    with a real camera tilt.
 *  - Orientation: damped quaternion slerp toward the target, angular-speed capped, roll forced to 0
 *    (stable horizon). Position: critically damped follow. Optional, very light footstep motion.
 *  - All temporaries are preallocated: no allocation per frame.
 */
(function (W) {
  'use strict';
  const NS = W.TrungDaoWalkthroughEngine = W.TrungDaoWalkthroughEngine || {};
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;

  class CinematicCamera {
    constructor(THREE, camera, opts = {}) {
      this.THREE = THREE;
      this.camera = camera;
      const f = opts.fov || {};
      this.fovMin = f.min || 90; this.fovMax = f.max || 120;
      this.hFov = this.hFovTarget = f.default || 110;
      this.maxVLandscape = f.maxVerticalLandscape || 95;
      this.maxVPortrait = f.maxVerticalPortrait || 105;
      this.fovRate = f.smoothing || 3.2;                       // 1/s
      this.vFov = 70; this.hFovEffective = this.hFov;

      this.verticalLock = opts.verticalLock !== false;
      this.shiftMax = opts.shiftMaxPitch != null ? opts.shiftMaxPitch : 0.36;  // rad handled by lens shift
      this.pitchLimit = opts.pitchLimit || 1.05;

      this.styles = Object.assign({
        free: { rot: 16, pos: 20, maxTurn: 7.0, vert: 9 },
        tour: { rot: 4.2, pos: 10, maxTurn: 1.25, vert: 6 },      // ≈ 72°/s ceiling, soft gimbal
        transit: { rot: 5.5, pos: 12, maxTurn: 1.6, vert: 7 }
      }, opts.styles || {});
      this.style = 'free';

      this.bob = Object.assign({ enabled: true, amp: 0.008, side: 0.0035, stepLength: 0.72 }, opts.bob || {});
      this._bobPhase = 0; this._bobGain = 0;

      // logical state
      this.yaw = 0; this.pitch = 0; this.targetYaw = 0; this.targetPitch = 0;
      this.pos = new THREE.Vector3(); this.targetPos = new THREE.Vector3();
      this._q = new THREE.Quaternion(); this._qt = new THREE.Quaternion();
      this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._v = new THREE.Vector3();
      this._shift = 0; this._lastProj = { v: -1, a: -1, s: 99 };
      this.enabled = true;
    }

    setFov(deg, immediate = false) {
      this.hFovTarget = Math.max(this.fovMin, Math.min(this.fovMax, deg));
      if (immediate) this.hFov = this.hFovTarget;
    }
    setStyle(s) { if (this.styles[s]) this.style = s; }

    /** vertical FOV (deg) for a horizontal FOV at an aspect, with portrait/landscape clamps */
    verticalFor(hDeg, aspect) {
      const v = 2 * Math.atan(Math.tan(hDeg * D2R / 2) / aspect) * R2D;
      return Math.min(v, aspect < 1 ? this.maxVPortrait : this.maxVLandscape);
    }

    setTarget(x, y, z, yaw, pitch) {
      this.targetPos.set(x, y, z);
      if (yaw != null) this.targetYaw = yaw;
      if (pitch != null) this.targetPitch = Math.max(-this.pitchLimit, Math.min(this.pitchLimit, pitch));
    }
    snap() {
      this.pos.copy(this.targetPos);
      this.yaw = this.targetYaw; this.pitch = this.targetPitch;
      const sp = this._split(this.pitch);
      this._shift = sp.shift;
      this._e.set(sp.real, this.yaw, 0, 'YXZ'); this._q.setFromEuler(this._e);
      this.hFov = this.hFovTarget;
    }
    _split(p) {
      const o = this._sp || (this._sp = { shift: 0, real: 0 });
      if (!this.verticalLock) { o.shift = 0; o.real = p; return o; }
      o.shift = Math.max(-this.shiftMax, Math.min(this.shiftMax, p));
      o.real = p - o.shift;
      return o;
    }

    /**
     * @param dt     seconds
     * @param aspect viewport aspect
     * @param speed  current walking speed (m/s) for the footstep motion
     */
    update(dt, aspect, speed = 0) {
      if (!this.enabled) return;
      const st = this.styles[this.style], cam = this.camera;
      // --- orientation: quaternion slerp with angular-speed cap, roll locked to 0
      const sp = this._split(this.targetPitch);
      this._e.set(sp.real, this.targetYaw, 0, 'YXZ'); this._qt.setFromEuler(this._e);
      let t = 1 - Math.exp(-st.rot * dt);
      const dot = Math.min(1, Math.abs(this._q.dot(this._qt))), ang = 2 * Math.acos(dot);
      if (ang > 1e-5 && ang * t > st.maxTurn * dt) t = st.maxTurn * dt / ang;
      this._q.slerp(this._qt, t);
      this._e.setFromQuaternion(this._q, 'YXZ'); this._e.z = 0; this._q.setFromEuler(this._e);
      const ts = 1 - Math.exp(-st.rot * dt);
      let ds = (sp.shift - this._shift) * ts; const maxS = st.maxTurn * dt;
      if (Math.abs(ds) > maxS) ds = Math.sign(ds) * maxS;
      this._shift += ds;
      this.yaw = this._e.y; this.pitch = this._e.x + this._shift;

      // --- position: damped follow (vertical separately: smooths stairs)
      const kp = 1 - Math.exp(-st.pos * dt), kv = 1 - Math.exp(-st.vert * dt);
      this.pos.x += (this.targetPos.x - this.pos.x) * kp;
      this.pos.z += (this.targetPos.z - this.pos.z) * kp;
      this.pos.y += (this.targetPos.y - this.pos.y) * kv;

      // --- footstep motion (very light, horizon untouched)
      const moving = Math.min(1, speed / 0.9);
      this._bobGain += ((this.bob.enabled ? moving : 0) - this._bobGain) * (1 - Math.exp(-4 * dt));
      this._bobPhase += speed * dt / this.bob.stepLength * Math.PI;
      const by = this.bob.amp * this._bobGain * 0.5 * Math.cos(2 * this._bobPhase);
      const bs = this.bob.side * this._bobGain * Math.sin(this._bobPhase);
      cam.position.set(this.pos.x + Math.cos(this.yaw) * bs, this.pos.y + by, this.pos.z - Math.sin(this.yaw) * bs);
      cam.quaternion.copy(this._q);

      // --- FOV (horizontal → vertical) + lens shift
      this.hFov += (this.hFovTarget - this.hFov) * (1 - Math.exp(-this.fovRate * dt));
      this.vFov = this.verticalFor(this.hFov, aspect);
      this.hFovEffective = 2 * Math.atan(Math.tan(this.vFov * D2R / 2) * aspect) * R2D;
      this.applyProjection(aspect);
    }

    applyProjection(aspect) {
      const cam = this.camera, L = this._lastProj;
      const shiftNdc = Math.tan(this._shift) / Math.tan(this.vFov * D2R / 2);
      if (Math.abs(L.v - this.vFov) < 1e-4 && Math.abs(L.a - aspect) < 1e-5 && Math.abs(L.s - shiftNdc) < 1e-5) return;
      L.v = this.vFov; L.a = aspect; L.s = shiftNdc;
      cam.fov = this.vFov; cam.aspect = aspect;
      cam.updateProjectionMatrix();
      cam.projectionMatrix.elements[9] = shiftNdc;                 // off-axis (architectural) shift
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
    invalidateProjection() { this._lastProj.v = -1; }

    // Forward direction in world (horizontal), written into out Vector3
    forward(out) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  }

  NS.CinematicCamera = CinematicCamera;
})(window);
