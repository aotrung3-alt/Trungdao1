/*!
 * TrungDaoWalkthroughEngine — walkthrough-engine.js  (v1.0.0)
 * Orchestrator: free walk, cinematic auto tour, smooth transitions, overview / plan (sa bàn) modes,
 * live state + events for narration, performance stats.
 *
 * Load order (plain <script> tags, global namespace window.TrungDaoWalkthroughEngine):
 *   tour-events.js, collision-engine.js, staircase-controller.js, navigation-engine.js,
 *   cinematic-camera.js, camera-controller.js, mobile-controls.js, view-detection.js,
 *   auto-tour.js, walkthrough-engine.js, review-bridge.js (optional)
 *
 * Usage:  const engine = TrungDaoWalkthroughEngine.create({ THREE, camera, renderer, config, obstacles, doors, hooks });
 *         in the render loop: engine.update(dt); renderer.render(scene, camera);
 */
(function (W) {
  'use strict';
  const NS = W.TrungDaoWalkthroughEngine = W.TrungDaoWalkthroughEngine || {};
  NS.VERSION = '1.0.0';
  const R2D = 180 / Math.PI, D2R = Math.PI / 180;

  // ---------------------------------------------------------------- live state (reused object)
  class LiveState {
    constructor(engine) { this.e = engine; this.mode = 'walk'; }
    pos() { const b = this.e.body; return { x: b.x, y: b.y, floor: b.floor }; }
    snapshot() {
      const e = this.e, b = e.body, rig = e.rig, room = e.views.room, vt = e.views.viewTarget;
      const dir = e.planDir(rig.yaw), bearing = (Math.atan2(dir.x, dir.y) * R2D + 360) % 360;
      const north = e.cfg.northBearingDeg;
      const w = e.camera.position;
      return {
        mode: e.mode, floor: b.floor, floorLabel: e.stairs.floorById(b.floor).label || String(b.floor),
        room: room ? { id: room.id, name: room.name, type: room.type || null } : null,
        position: { x: +b.x.toFixed(3), y: +b.y.toFixed(3) },
        world: { x: +w.x.toFixed(3), y: +w.y.toFixed(3), z: +w.z.toFixed(3) },
        elevation: +b.z.toFixed(3), eyeHeight: e.eyeHeight, cameraHeight: +(w.y).toFixed(3),
        yaw: +rig.yaw.toFixed(4), pitch: +rig.pitch.toFixed(4), pitchDeg: +(rig.pitch * R2D).toFixed(1),
        heading: { x: +dir.x.toFixed(4), y: +dir.y.toFixed(4) },
        azimuthDeg: +bearing.toFixed(1),                                  // plan bearing, 0 = plan +Y, clockwise
        compassDeg: north == null ? null : +(((bearing - north) % 360 + 360) % 360).toFixed(1),
        hFov: +rig.hFovEffective.toFixed(1), vFov: +rig.vFov.toFixed(1), hFovSetting: +rig.hFovTarget.toFixed(1),
        moving: e._moving, speed: +b.speed.toFixed(3),
        onStair: e._onStair, stairDirection: e._stairDir,
        viewTarget: vt ? { id: vt.id, name: vt.name, type: vt.type || 'feature' } : null,
        atWaypoint: e.tour.state === 'running' && (e.tour.focus || 0) > 0.6,
        tour: e.tour.progress()
      };
    }
  }

  // ---------------------------------------------------------------- overview / plan camera
  class OverviewCamera {
    constructor(engine, cfg = {}) {
      const THREE = engine.THREE;
      this.e = engine; this.cfg = cfg;
      this.active = false; this.kind = 'overview';
      this.az = cfg.azimuth != null ? cfg.azimuth : 0.65; this.el = 0.8; this.dist = cfg.distance || 24;
      this.t = { az: this.az, el: this.el, dist: this.dist };
      this.center = new THREE.Vector3(); this.plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 100);
      this._v = new THREE.Vector3(); this._ptrs = new Map(); this._mats = null;
      const d = engine.dom;
      d.addEventListener('pointerdown', (e) => { if (!this.active) return; this._ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
      W.addEventListener('pointermove', (e) => {
        if (!this.active) return; const p = this._ptrs.get(e.pointerId); if (!p) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
        if (this._ptrs.size >= 2) { // pinch
          const [a, b] = [...this._ptrs.values()], dd = Math.hypot(a.x - b.x, a.y - b.y);
          if (this._pinch) this.t.dist = clamp(this.t.dist * this._pinch / Math.max(1, dd), 6, 60);
          this._pinch = dd; return;
        }
        this.t.az -= dx * 0.006;
        if (this.kind !== 'plan') this.t.el = clamp(this.t.el + dy * 0.004, 0.25, 1.45);
      });
      const up = (e) => { this._ptrs.delete(e.pointerId); if (this._ptrs.size < 2) this._pinch = 0; };
      W.addEventListener('pointerup', up); W.addEventListener('pointercancel', up);
      d.addEventListener('wheel', (e) => { if (!this.active) return; e.preventDefault(); this.t.dist = clamp(this.t.dist * Math.exp(e.deltaY * 0.001), 6, 60); }, { passive: false });
      d.addEventListener('dblclick', (e) => { if (this.active) this._enterAt(e.clientX, e.clientY); });
    }

    _materials() {
      if (this._mats) return this._mats;
      const set = new Set();
      for (const root of this.e.hooks.clipRoots || []) root.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => set.add(m)); });
      return (this._mats = [...set]);
    }
    _clip(on) {
      const r = this.e.renderer; r.localClippingEnabled = on;
      for (const m of this._materials()) m.clippingPlanes = on ? [this.plane] : null;
    }

    enter(kind, floorId) {
      const e = this.e, c = this.cfg, fl = floorId || e.body.floor;
      this.kind = kind; this.floor = fl; this.active = true;
      const floorZ = e.stairs.floorZ(fl);
      const top = e.stairs.floors[e.stairs.floors.length - 1];
      const cut = kind === 'overview' ? top.z + (c.cutAbove || 2.35) : floorZ + (c.cutAbove || 2.35);
      this.plane.constant = cut;
      this._clip(true);
      const cc = c.center || [0, 0];
      e.toWorld(cc[0], cc[1], kind === 'overview' ? floorZ * 0.5 + 0.6 : floorZ + 0.4, this.center);
      if (kind === 'plan') { this.t.el = 1.52; this.t.dist = c.planDistance || 22; this.t.az = e._flip ? 0 : Math.PI; }   // plan +Y up, like the minimap
      else if (kind === 'floor') { this.t.el = 0.95; this.t.dist = c.floorDistance || 21; }
      else { this.t.el = 0.72; this.t.dist = c.distance || 25; }
      this.az = this.t.az; this.el = this.t.el; this.dist = this.t.dist;
      this.update(1);
    }
    exit() { this.active = false; this._clip(false); this.e.rig.invalidateProjection(); }

    update(dt) {
      const k = 1 - Math.exp(-6 * dt);
      this.az += (this.t.az - this.az) * k; this.el += (this.t.el - this.el) * k; this.dist += (this.t.dist - this.dist) * k;
      const cam = this.e.camera, ce = this.center, h = Math.cos(this.el) * this.dist;
      cam.position.set(ce.x + Math.sin(this.az) * h, ce.y + Math.sin(this.el) * this.dist, ce.z + Math.cos(this.az) * h);
      cam.up.set(0, 1, 0);
      if (this.kind === 'plan') { cam.up.set(-Math.sin(this.az), 0, -Math.cos(this.az)); }
      cam.lookAt(ce);
      const aspect = this.e.aspect();
      cam.fov = aspect < 1 ? 58 : 40; cam.aspect = aspect; cam.updateProjectionMatrix();
    }

    _enterAt(cx, cy) {
      const e = this.e, THREE = e.THREE, r = e.dom.getBoundingClientRect();
      const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, e.camera);
      const fz = e.stairs.floorZ(this.kind === 'overview' ? e.stairs.floors[e.stairs.floors.length - 1].id : this.floor);
      const p = new THREE.Vector3();
      if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -fz), p)) return;
      const q = e.fromWorld(p.x, p.z);
      const fl = this.kind === 'overview' ? e.stairs.floors[e.stairs.floors.length - 1].id : this.floor;
      e.setViewMode('eye', { at: { x: q.x, y: q.y, floor: fl, yaw: this.az + Math.PI } });
    }
  }

  // ---------------------------------------------------------------- engine
  class WalkthroughEngine {
    constructor(o) {
      if (!o || !o.THREE || !o.camera || !o.config) throw new Error('TrungDaoWalkthroughEngine.create: THREE, camera and config are required');
      const THREE = this.THREE = o.THREE, cfg = this.cfg = o.config;
      this.camera = o.camera; this.renderer = o.renderer; this.dom = o.domElement || (o.renderer && o.renderer.domElement);
      this.hooks = o.hooks || {};
      const map = cfg.planToWorld || { origin: [0, 0], flipY: true, scale: 1 };
      const ox = map.origin[0], oy = map.origin[1], sc = map.scale || 1, fy = map.flipY !== false;
      this.toWorld = (x, y, z, out) => out.set((x - ox) * sc, z, fy ? -(y - oy) * sc : (y - oy) * sc);
      this.fromWorld = (wx, wz) => ({ x: wx / sc + ox, y: (fy ? -wz : wz) / sc + oy });
      this._flip = fy;

      const cam = cfg.camera || {}, mv = cfg.movement || {};
      this.eyeHeight = cam.eyeHeight || 1.65;
      this.events = new NS.TourEvents({ domEventName: (cfg.events && cfg.events.domEventName) || 'trungdao-walkthrough', debug: !!(cfg.events && cfg.events.debug) });
      this.stairs = new NS.StaircaseController({ floors: cfg.floors, stairs: cfg.stairs, maxStep: mv.maxStep });
      this.collision = new NS.CollisionEngine({ radius: (cfg.collision && cfg.collision.radius) || 0.16, bounds: cfg.bounds, boundsPad: cfg.collision && cfg.collision.boundsPad, layers: cfg.collision && cfg.collision.layers });
      for (const b of (cfg.obstacles || [])) this.collision.add(b.floor, b);
      for (const b of (o.obstacles || [])) this.collision.add(b.floor, b);
      this._zRef = 0;
      this.collision.extraBlocked = (floor, x, y) => this.stairs.blocks(x, y, this._zRef);
      this.collision.build();

      this.doors = (o.doors || []).map((d, i) => {
        const [x1, y1, x2, y2] = d.rect, id = 'door' + i;
        this.collision.setDynamic(id, d.floor, { x1, y1, x2, y2, pad: 0.0, active: false });
        // optional footprint of the leaf when open: blocks walking through the open leaf, and the nav keeps out of it
        if (d.leaf) this.collision.setDynamic(id + 'L', d.floor, { x1: d.leaf[0], y1: d.leaf[1], x2: d.leaf[2], y2: d.leaf[3], pad: 0.04, active: false });
        return Object.assign({ id, x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, d);
      });
      this.nav = new NS.NavigationEngine({ collision: this.collision, stairs: this.stairs, floors: cfg.floors, cellSize: (cfg.navigation && cfg.navigation.cellSize) || 0.1, radius: this.collision.radius, doors: this.doors.map(d => ({ floor: d.floor, x: d.x, y: d.y })),
        keepOut: this.doors.filter(d => d.leaf).map(d => ({ floor: d.floor, x1: d.leaf[0], y1: d.leaf[1], x2: d.leaf[2], y2: d.leaf[3] })) });
      this.nav.build();

      this.rig = new NS.CinematicCamera(THREE, this.camera, { fov: cam.fov, bob: cam.bob, verticalLock: cam.verticalLock !== false, shiftMaxPitch: cam.shiftMaxPitch });
      const ui = (src) => this._userInput(src);
      this.controller = new NS.CameraController({ dom: this.dom, onUserInput: ui, mouseSensitivity: mv.mouseSensitivity || 1 });
      this.mobile = new NS.MobileControls({ dom: this.dom, onUserInput: ui, sensitivity: mv.touchSensitivity || 1, deadzone: mv.joystickDeadzone });
      this.views = new NS.ViewDetection({ rooms: cfg.rooms, viewTargets: cfg.viewTargets, collision: this.collision, events: this.events, hysteresis: cfg.events && cfg.events.roomHysteresis, debounceMs: cfg.events && cfg.events.roomDebounceMs });
      this.tour = new NS.AutoTour(this, { viewpoints: cfg.viewpoints, tours: cfg.tours, walkSpeed: (cfg.tour && cfg.tour.walkSpeed) || 0.95, fov: (cam.fov && cam.fov.tour) || 110 });
      this.transit = new NS.TrajectoryFollower(this);
      this.overview = new OverviewCamera(this, cfg.overview || {});
      this.state = new LiveState(this);

      this.moveSpeed = mv.walkSpeed || 1.0; this.runMultiplier = mv.runMultiplier || 1.8;
      this.accel = mv.acceleration || 2.4; this.decel = mv.deceleration || 3.6;
      const st = cfg.start || { x: 0, y: 0, floor: cfg.floors[0].id, yaw: 0, pitch: 0 };
      this.body = { x: st.x, y: st.y, z: this.stairs.floorZ(st.floor), floor: st.floor, vx: 0, vy: 0, speed: 0 };
      this.mode = 'walk';
      this._moving = false; this._stopT = 0; this._onStair = false; this._stairDir = null; this._lastZ = this.body.z;
      this._in = { fwd: 0, right: 0, run: false }; this._in2 = { fwd: 0, right: 0 }; this._look = { yaw: 0, pitch: 0 };
      this._mv = { x: 0, y: 0, hit: false };
      this._wp = new THREE.Vector3();
      this._emitMove = NS.throttle((s) => this.events.emit('onCameraMove', { state: s }), (cfg.events && cfg.events.moveThrottleMs) || 400);
      this.stats = { fps: 0, frameMs: 0, updateMs: 0, _acc: 0, _n: 0, _u: 0 };
      this._perf = Object.assign({ adaptive: false, minPixelRatio: 1, targetFps: 30 }, cfg.performance || {});
      this._prBase = this.renderer ? this.renderer.getPixelRatio() : 1; this._prT = 0;
      this._mkFade();
      this.placeAt(st.x, st.y, st.floor, st.yaw || 0, st.pitch || 0, true, true);
      this.events.emit('onReady', { version: NS.VERSION, state: this.state.snapshot() });
    }

    // ------------------------------------------------ helpers
    aspect() { const r = this.renderer && this.renderer.domElement; return r && r.clientHeight ? r.clientWidth / r.clientHeight : (W.innerWidth / W.innerHeight); }
    planDir(yaw) { const o = this._pd || (this._pd = { x: 0, y: 0 }); o.x = -Math.sin(yaw); o.y = this._flip ? Math.cos(yaw) : -Math.cos(yaw); return o; }
    yawTo(x, y, tx, ty) { const dx = tx - x, dy = ty - y, wz = this._flip ? -dy : dy; return Math.atan2(-dx, -wz); }
    shotYaw(vp, sh) { if (sh.yaw != null) return sh.yaw; const t = sh.lookAt || (sh.sweep && sh.sweep[0]); return t ? this.yawTo(vp.x, vp.y, t[0], t[1]) : this.rig.targetYaw; }
    surfaceZ(x, y) {
      const s = this.stairs.inFootprint(x, y);
      if (s) { const z = this.stairs.stairZ(s, x, y); if (z !== null) return z; }
      return this.stairs.nearestFloor(this.body.z).z;
    }

    _mkFade() {
      const f = this._fade = document.createElement('div');
      f.style.cssText = 'position:fixed;inset:0;background:#07080b;opacity:0;pointer-events:none;z-index:28;transition:opacity .3s ease';
      document.body.appendChild(f);
    }
    /** Short cut-to-black used when there is no safe path (never flies through walls / slabs) */
    fadeCut(fn, holdMs = 60) {
      if (this._fading) { this._fadeQueue = fn; return; }
      this._fading = true; const f = this._fade;
      f.style.transition = 'opacity .28s ease'; f.style.opacity = '1';
      setTimeout(() => {
        try { fn(); } finally {
          if (this._fadeQueue) { const q = this._fadeQueue; this._fadeQueue = null; try { q(); } catch (e) { console.error(e); } }
          setTimeout(() => { f.style.transition = 'opacity .45s ease'; f.style.opacity = '0'; this._fading = false; }, holdMs);
        }
      }, 300);
    }

    // ------------------------------------------------ positioning
    placeAt(x, y, floor, yaw, pitch = 0, snap = true, silent = false) {
      let fz = this.stairs.floorZ(floor);
      const st = this.stairs.inFootprint(x, y);                    // a point on the stair (landing, flight) keeps its own height
      if (st) { const zs = this.stairs.stairZ(st, x, y); if (zs !== null) { fz = zs; floor = this.stairs.floorFor(zs, floor); } }
      this._zRef = fz;
      const free = this.collision.findFree(floor, x, y) || { x, y };
      const b = this.body; b.x = free.x; b.y = free.y; b.z = fz; b.vx = b.vy = 0; b.speed = 0; this._lastZ = fz;
      if (b.floor !== floor) { const prev = b.floor; b.floor = floor; if (!silent) this._floorChanged(prev, 'teleport'); else if (this.hooks.onFloorChange) this.hooks.onFloorChange(floor); }
      this.rig.targetYaw = yaw != null ? yaw : this.rig.targetYaw; this.rig.targetPitch = pitch;
      this.toWorld(b.x, b.y, b.z + this.eyeHeight, this._wp);
      this.rig.setTarget(this._wp.x, this._wp.y, this._wp.z);
      if (snap) this.rig.snap();
    }

    /** Smoothly go somewhere: walk along a safe nav path when it is short, otherwise a short fade cut */
    goTo(t, o = {}) {
      if (typeof t === 'string') { const v = this.tour.vp(t) || this.preset(t); if (!v) return false; t = v; }
      if (this.overview.active) return this.setViewMode('eye', { at: t });
      const yaw = t.yaw != null ? t.yaw : (t.lookAt ? this.yawTo(t.x, t.y, t.lookAt[0], t.lookAt[1]) : (t.shots && t.shots[0] ? this.shotYaw(t, t.shots[0]) : this.rig.targetYaw));
      const pitch = t.pitch != null ? t.pitch : (t.shots && t.shots[0] && t.shots[0].pitch) || 0;
      if (this.tour.state === 'running') this.tour.pause('navigation');
      if (t.fov) this.rig.setFov(t.fov);
      const from = this.state.pos(), to = { x: t.x, y: t.y, floor: t.floor != null ? t.floor : from.floor };
      const maxWalk = o.maxWalk != null ? o.maxWalk : ((this.cfg.transitions && this.cfg.transitions.walkMax) || 14);
      const path = o.transition === 'fade' ? null : this.nav.findPath(from, to);
      if (path && (path.length <= maxWalk || o.transition === 'walk') && !this._onStairNow()) {
        this.mode = 'transit'; this.rig.setStyle('transit');
        this._transitEnd = { yaw, pitch };
        this.transit.start(path, { speed: (this.cfg.transitions && this.cfg.transitions.speed) || 1.35, endYaw: yaw, endBlend: 1, accel: 0.7 });
        return true;
      }
      this.fadeCut(() => { this.mode = 'walk'; this.rig.setStyle('free'); this.placeAt(to.x, to.y, to.floor, yaw, pitch, true); });
      return true;
    }
    _onStairNow() { return !!this.stairs.inFootprint(this.body.x, this.body.y); }

    preset(id) { const p = (this.cfg.presets || {})[id]; return p ? Object.assign({ id }, p) : null; }

    /** View modes: 'eye' | 'overview' (whole unit 3D) | 'plan' (sa bàn, top-down) | 'floor' (one floor 3D)
     *  or a camera preset id from config.presets ('balcony', 'bedroom', 'stair', 'void', …) */
    setViewMode(mode, o = {}) {
      const prevMode = this.mode;
      if (mode === 'overview' || mode === 'plan' || mode === 'floor') {
        if (this.tour.state === 'running') this.tour.pause('mode');
        this.fadeCut(() => {
          this.controller.exitPointerLock();
          this.rig.enabled = false; this.overview.enter(mode, o.floor);
          this.mode = mode; this.events.emit('onModeChange', { mode, previous: prevMode, floor: o.floor || this.body.floor });
        });
        return true;
      }
      if (mode === 'eye' || this.preset(mode)) {
        const target = mode === 'eye' ? o.at : this.preset(mode);
        const wasOverview = this.overview.active;
        const finish = () => {
          if (this.overview.active) this.overview.exit();
          this.rig.enabled = true; this.mode = 'walk'; this.rig.setStyle('free');
          if (target) {
            const yaw = target.yaw != null ? target.yaw : (target.lookAt ? this.yawTo(target.x, target.y, target.lookAt[0], target.lookAt[1]) : this.rig.targetYaw);
            if (target.fov) this.rig.setFov(target.fov, true);
            this.placeAt(target.x, target.y, target.floor != null ? target.floor : this.body.floor, yaw, target.pitch || 0, true);
          } else this.rig.snap();
          this.events.emit('onModeChange', { mode: mode === 'eye' ? 'walk' : mode, previous: prevMode });
        };
        if (wasOverview || !target) { this.fadeCut(finish); return true; }
        // preset from eye level: walk there if close, otherwise fade
        if (target.fov) this.rig.setFov(target.fov);
        this.events.emit('onModeChange', { mode, previous: prevMode });
        return this.goTo(target);
      }
      return false;
    }

    setMode(m) { this.mode = m; this.rig.setStyle(m === 'tour' ? 'tour' : m === 'transit' ? 'transit' : 'free'); }

    // ------------------------------------------------ settings
    setFov(deg, immediate) { this.rig.setFov(deg, immediate); }
    setFovPreset(name) { const p = { wide: 90, ultra: 110, super: 120 }[name]; if (p) this.rig.setFov(p); return p; }
    setMoveSpeed(v) { this.moveSpeed = Math.max(0.3, Math.min(3, v)); }
    setMouseSensitivity(v) { this.controller.mouseSensitivity = v; }
    setTouchSensitivity(v) { this.mobile.sensitivity = v; }
    setFootsteps(on) { this.rig.bob.enabled = !!on; }
    setVerticalLock(on) { this.rig.verticalLock = !!on; }
    setLayerEnabled(layer, on) {
      this.collision.setLayerEnabled(layer, on); this.nav.build();
      this._zRef = this.body.z;
      if (this.collision.blocked(this.body.floor, this.body.x, this.body.y)) {
        const f = this.collision.findFree(this.body.floor, this.body.x, this.body.y);
        if (f) { this.body.x = f.x; this.body.y = f.y; }
      }
    }

    // ------------------------------------------------ tour API
    startTour(scope = 'all', index = 0) { if (this.overview.active) { this.overview.exit(); this.rig.enabled = true; this.rig.snap(); } this.mode = 'tour'; this.rig.setStyle('tour'); return this.tour.start(scope, index); }
    pauseTour() { this.tour.pause('api'); }
    resumeTour() { if (this.overview.active) { this.overview.exit(); this.rig.enabled = true; this.rig.snap(); } this.mode = 'tour'; this.rig.setStyle('tour'); this.tour.resume(); }
    stopTour() { this.tour.stop('api'); this.mode = 'walk'; this.rig.setStyle('free'); }
    nextStop() { this.mode = 'tour'; this.rig.setStyle('tour'); this.tour.next(); }
    prevStop() { this.mode = 'tour'; this.rig.setStyle('tour'); this.tour.prev(); }
    gotoStop(id) { this.mode = 'tour'; this.rig.setStyle('tour'); return this.tour.goTo(id); }
    setTourSpeed(m) { this.tour.setSpeed(m); }

    // ------------------------------------------------ narration control (used by review-bridge.js)
    hold(token = 'external') { this.tour.hold(token); }
    release(token = 'external') { this.tour.release(token); }
    slowDown(f = 0.5) { this.tour.setSlow(f); }
    resetSpeed() { this.tour.setSlow(1); }
    lookAt(target, o = {}) {
      let sh;
      if (typeof target === 'string') {
        const t = (this.cfg.viewTargets || []).find(v => v.id === target);
        if (!t) return false;
        sh = t.direction ? { yaw: this.yawTo(0, 0, t.direction[0], t.direction[1]) } : { lookAt: [t.x, t.y] };
        if (t.pitch != null) sh.pitch = t.pitch;
      } else if (target.yaw != null) sh = { yaw: target.yaw };
      else sh = { lookAt: [target.x, target.y] };
      sh.pitch = o.pitch != null ? o.pitch : (sh.pitch || 0); sh.dur = o.dur || 2.4; sh.hold = o.hold != null ? o.hold : 1.5;
      if (this.mode === 'tour' && this.tour.state === 'running') { this.tour.inject(sh); return true; }
      const b = this.body;
      this.rig.targetYaw = this.rig.yaw + NS.tourMath.wrap((sh.yaw != null ? sh.yaw : this.yawTo(b.x, b.y, sh.lookAt[0], sh.lookAt[1])) - this.rig.yaw);
      this.rig.targetPitch = sh.pitch; this.rig.setStyle('transit');
      clearTimeout(this._lookT); this._lookT = setTimeout(() => { if (this.mode === 'walk') this.rig.setStyle('free'); }, sh.dur * 1000);
      return true;
    }

    getState() { return this.state.snapshot(); }
    on(n, f) { return this.events.on(n, f); }
    off(n, f) { return this.events.off(n, f); }

    // ------------------------------------------------ input
    _userInput(src) {
      if (this.overview.active) return;
      if (this.mode === 'tour' && this.tour.state === 'running') { this.tour.pause('user'); }
      if (this.mode === 'tour' || this.mode === 'transit') {
        this.transit.active = false; this.mode = 'walk'; this.rig.setStyle('free');
        this.body.vx = this.body.vy = 0;
      }
      if (this.hooks.onUserInput) this.hooks.onUserInput(src);
    }

    // internal hooks called by AutoTour / TrajectoryFollower
    _tourMove(x, y, yaw, pitch, v) {
      const b = this.body, ox = b.x, oy = b.y;
      b.x = x; b.y = y; b.speed = v;
      const dt = this._dt || 0.016; b.vx = (x - ox) / dt; b.vy = (y - oy) / dt;
      this.rig.targetYaw = this.rig.yaw + NS.tourMath.wrap(yaw - this.rig.yaw); this.rig.targetPitch = pitch;
    }
    _tourLook(yaw, pitch) {
      this.body.speed = 0; this.body.vx = this.body.vy = 0;
      this.rig.targetYaw = this.rig.yaw + NS.tourMath.wrap(yaw - this.rig.yaw); this.rig.targetPitch = pitch;
    }

    _floorChanged(prev, origin) {
      const b = this.body;
      if (this.hooks.onFloorChange) this.hooks.onFloorChange(b.floor);
      this.events.emit('onFloorChange', { floor: b.floor, previous: prev, floorLabel: this.stairs.floorById(b.floor).label || String(b.floor), origin, state: this.state.snapshot() });
    }

    // ------------------------------------------------ main update (call once per frame)
    update(dtRaw) {
      const t0 = performance.now();
      const dt = this._dt = Math.min(Math.max(dtRaw, 0), (this.cfg.performance && this.cfg.performance.maxDt) || 0.05);
      this._clock = (this._clock || 0) + dt;                      // engine time (debounce is FPS-independent)
      const b = this.body, rig = this.rig;
      for (const d of this.doors) {
        const open = d.isOpen ? d.isOpen() : true;
        this.collision.setDynamicActive(d.id, !open);
        if (d.leaf) {   // never activate the leaf on top of the walker (it would trap the camera)
          const l = d.leaf, r = this.collision.radius + 0.04, in_ = this.body.floor === d.floor &&
            this.body.x > l[0] - r && this.body.x < l[2] + r && this.body.y > l[1] - r && this.body.y < l[3] + r;
          this.collision.setDynamicActive(d.id + 'L', open && !in_);
        }
      }

      if (this.overview.active) {
        this.controller.consumeLook(this._look); this.mobile.consumeLook(this._look);
        this.overview.update(dt);
        this._stats(dt, t0);
        return;
      }

      const origin = this.mode === 'tour' ? 'tour' : this.mode === 'transit' ? 'transit' : 'user';
      if (this.mode === 'tour') {
        this.tour.update(dt);
        if (this.tour.state === 'complete') { this.mode = 'walk'; rig.setStyle('free'); }
      } else if (this.mode === 'transit') {
        const r = this.transit.update(dt, 1, 1, false);
        if (r === 'done') {
          this.mode = 'walk'; rig.setStyle('transit');
          rig.targetYaw = rig.yaw + NS.tourMath.wrap(this._transitEnd.yaw - rig.yaw); rig.targetPitch = this._transitEnd.pitch;
          clearTimeout(this._lookT); this._lookT = setTimeout(() => { if (this.mode === 'walk') rig.setStyle('free'); }, 1800);
        }
      } else {
        this._walk(dt);
      }

      // walking surface, floor (hysteresis), stair events
      this._zRef = b.z;
      const surf = this.stairs.surfaceAt(b.x, b.y, b.z);
      if (!surf.blocked) b.z = surf.z;
      const fl = this.stairs.floorFor(b.z, b.floor);
      if (fl !== b.floor) { const prev = b.floor; b.floor = fl; this._floorChanged(prev, origin); }
      const onStair = !surf.blocked && surf.onStair;
      const dz = b.z - this._lastZ; this._lastZ = b.z;
      if (Math.abs(dz) > 1e-4) this._stairDir = dz > 0 ? 'up' : 'down';
      if (onStair !== this._onStair) {
        this._onStair = onStair;
        if (onStair) this.events.emit('onStairEnter', { stair: surf.stair ? { id: surf.stair.id, name: surf.stair.name } : null, direction: this._stairDir, origin, state: this.state.snapshot() });
        else { this.events.emit('onStairExit', { direction: this._stairDir, floor: b.floor, origin, state: this.state.snapshot() }); this._stairDir = null; }
      }

      // camera rig
      this.toWorld(b.x, b.y, b.z + this.eyeHeight, this._wp);
      rig.setTarget(this._wp.x, this._wp.y, this._wp.z);
      rig.update(dt, this.aspect(), b.speed);

      // movement events (stop with a short hysteresis)
      const moving = b.speed > 0.05;
      if (moving) {
        this._stopT = 0;
        if (!this._moving) { this._moving = true; this.events.emit('onCameraMove', { started: true, origin, state: this.state.snapshot() }); }
        else this._emitMove(this.state.snapshot());
      } else if (this._moving) {
        this._stopT += dt;
        if (this._stopT > 0.3) { this._moving = false; this.events.emit('onCameraStop', { origin, state: this.state.snapshot() }); }
      }

      // room / view detection
      const vs = this._vs || (this._vs = { snapshot: () => this.state.snapshot() });
      const dir = this.planDir(rig.yaw);
      vs.floor = b.floor; vs.x = b.x; vs.y = b.y; vs.dirX = dir.x; vs.dirY = dir.y; vs.pitch = rig.pitch; vs.hFov = rig.hFovEffective;
      this.views.update(vs, this._clock * 1000, origin);
      this._stats(dt, t0);
    }

    _walk(dt) {
      const b = this.body, rig = this.rig;
      const L1 = this.controller.consumeLook(this._look), ly = L1.yaw, lp = L1.pitch;
      const L2 = this.mobile.consumeLook(this._look);
      rig.targetYaw += ly + L2.yaw;
      rig.targetPitch = Math.max(-rig.pitchLimit, Math.min(rig.pitchLimit, rig.targetPitch + lp + L2.pitch));
      const a = this.controller.moveIntent(this._in), m = this.mobile.moveIntent(this._in2);
      let f = a.fwd + m.fwd, r = a.right + m.right;
      const mag = Math.min(1, Math.hypot(f, r));
      if (mag > 1e-3) { const L = Math.hypot(f, r); f = f / L * mag; r = r / L * mag; }
      const spd = this.moveSpeed * (a.run ? this.runMultiplier : 1);
      const dir = this.planDir(rig.yaw), rx = -dir.y * (this._flip ? -1 : 1), ry = dir.x * (this._flip ? -1 : 1);
      // right vector in plan: rotate forward by -90° (clockwise) for a flipped mapping
      const tvx = (dir.x * f + rx * r) * spd, tvy = (dir.y * f + ry * r) * spd;
      const k = (tvx * b.vx + tvy * b.vy) > 0 && Math.hypot(tvx, tvy) >= Math.hypot(b.vx, b.vy) ? this.accel : this.decel;
      const dvx = tvx - b.vx, dvy = tvy - b.vy, dv = Math.hypot(dvx, dvy), step = k * dt;
      if (dv <= step) { b.vx = tvx; b.vy = tvy; } else { b.vx += dvx / dv * step; b.vy += dvy / dv * step; }
      const sp = Math.hypot(b.vx, b.vy);
      if (sp < 1e-3) { b.vx = b.vy = 0; b.speed = 0; return; }
      this._zRef = b.z;
      const res = this.collision.move(b.floor, b.x, b.y, b.x + b.vx * dt, b.y + b.vy * dt, this.collision.radius, this._mv);
      if (res.hit && (res.nx || res.ny)) {   // keep the sliding component, lose the part into the surface
        const dot = b.vx * res.nx + b.vy * res.ny;
        if (dot < 0) { b.vx -= dot * res.nx; b.vy -= dot * res.ny; }
      }
      const moved = Math.hypot(res.x - b.x, res.y - b.y);
      b.x = res.x; b.y = res.y; b.speed = moved / Math.max(dt, 1e-4);
      if (res.hit && moved < 1e-4) { b.vx *= 0.5; b.vy *= 0.5; }
    }

    _stats(dt, t0) {
      const s = this.stats, now = performance.now(), u = now - t0;
      const real = this._lastT ? Math.min(2, (now - this._lastT) / 1000) : dt; this._lastT = now;   // wall-clock frame time
      s._acc += real; s._n++; s._u += u;
      if (s._acc >= 1) {
        s.fps = s._n / s._acc; s.frameMs = 1000 * s._acc / s._n; s.updateMs = s._u / s._n; s._acc = 0; s._n = 0; s._u = 0;
        this._adapt(s.fps);
      }
    }
    _adapt(fps) {
      const p = this._perf, r = this.renderer; if (!p.adaptive || !r) return;
      const cur = r.getPixelRatio();
      if (fps < p.targetFps * 0.9) { this._prT = Math.min(0, this._prT) - 1; if (this._prT <= -3 && cur > p.minPixelRatio) { r.setPixelRatio(Math.max(p.minPixelRatio, cur - 0.25)); this._prT = 0; } }
      else if (fps > p.targetFps * 1.6) { this._prT = Math.max(0, this._prT) + 1; if (this._prT >= 6 && cur < this._prBase) { r.setPixelRatio(Math.min(this._prBase, cur + 0.25)); this._prT = 0; } }
      else this._prT = 0;
    }
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  NS.WalkthroughEngine = WalkthroughEngine;
  NS.create = (o) => new WalkthroughEngine(o);
  /** Load a JSON config by URL then create the engine. Returns a Promise<engine>. */
  NS.load = (url, o) => fetch(url).then(r => { if (!r.ok) throw new Error('walkthrough config ' + r.status); return r.json(); }).then(cfg => NS.create(Object.assign({}, o, { config: cfg })));
})(window);
