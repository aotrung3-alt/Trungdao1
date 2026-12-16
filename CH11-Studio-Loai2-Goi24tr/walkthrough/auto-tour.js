/*!
 * TrungDaoWalkthroughEngine — auto-tour.js
 * Cinematic auto tour: all viewpoints chained into one continuous nav-mesh route (no stops between
 * viewpoints), speed profile, look-ahead heading blended with per-viewpoint attention pans,
 * pause / resume / previous / next / jump, speed control, floor scopes and narration holds.
 *
 * Also exports TrajectoryFollower, reused by the engine for smooth "walk to" transitions.
 */
(function (W) {
  'use strict';
  const NS = W.TrungDaoWalkthroughEngine = W.TrungDaoWalkthroughEngine || {};
  const TAU = Math.PI * 2;
  const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const angleLerp = (a, b, t) => a + wrap(b - a) * t;
  const ease = (t) => t <= 0 ? 0 : t >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * t);   // sine in-out
  const smooth = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

  class TrajectoryFollower {
    constructor(engine) { this.e = engine; this.active = false; }

    start(path, o = {}) {
      const e = this.e;
      this.path = path; this.S = path.samples; this.n = this.S.length;
      this.stops = (o.stopIndices || []).slice().sort((a, b) => a - b);
      this.v = 0; this.s = 0; this.i = 0; this.ai = 0; this._idx = 0;
      this.speed = o.speed || 0.95;
      this.vmax = e.nav.profile(path, { speed: this.speed, stopAt: this.stops, accel: o.accel || 0.45 });
      this.lookAhead = o.lookAhead || 1.7;
      this.endYaw = o.endYaw; this.endBlend = o.endBlend != null ? o.endBlend : 0.55;
      this.done = false; this.waitingStop = -1; this.active = true;
      this.preturn = null;
      const y0 = this._pathYaw(0, this.lookAhead);
      const d = Math.abs(wrap(y0 - e.rig.targetYaw));
      if (o.preturn !== false && d > 0.9) this.preturn = { from: e.rig.targetYaw, to: y0, t: 0, dur: Math.max(1.2, d / 0.62) };
      return this;
    }

    _at(s, out) {
      const S = this.S; let i = Math.min(this._idx || 0, this.n - 1);
      while (i < this.n - 2 && S[i + 1].s < s) i++;
      while (i > 0 && S[i].s > s) i--;
      this._idx = i;
      const a = S[i], b = S[Math.min(this.n - 1, i + 1)], L = (b.s - a.s) || 1, t = Math.max(0, Math.min(1, (s - a.s) / L));
      out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.i = i; out.stair = a.stair || b.stair; out.floor = a.floor != null ? a.floor : b.floor;
      return out;
    }
    _pathYaw(s, L) {
      const p = this._at(s, this._p1 || (this._p1 = {})), q = this._at(Math.min(this.path.length, s + L), this._p2 || (this._p2 = {}));
      this._at(s, p);
      if (Math.hypot(q.x - p.x, q.y - p.y) < 0.05) return this.e.rig.targetYaw;
      return this.e.yawTo(p.x, p.y, q.x, q.y);
    }
    _vcap(s) {
      const S = this.S, i = this._at(s, this._p3 || (this._p3 = {})).i, a = S[i], b = S[Math.min(this.n - 1, i + 1)];
      const t = (b.s - a.s) ? (s - a.s) / (b.s - a.s) : 0;
      return this.vmax[i] + (this.vmax[Math.min(this.n - 1, i + 1)] - this.vmax[i]) * Math.max(0, Math.min(1, t));
    }

    /** Advance; returns 'moving' | 'stop' (inline stop reached, index in this.waitingStop) | 'done' */
    update(dt, mult = 1, slow = 1, hold = false) {
      const e = this.e;
      if (!this.active) return 'done';
      if (this.preturn) {
        const P = this.preturn; P.t += dt / P.dur;
        e._tourLook(angleLerp(P.from, P.to, ease(P.t)), 0);
        if (P.t >= 1) this.preturn = null;
        return 'moving';
      }
      if (this.waitingStop >= 0) return 'stop';
      const L = this.path.length, nextStop = this.stops.length ? this.S[this.stops[0]].s : L;
      const remaining = nextStop - this.s;
      let vt = hold ? 0 : Math.max(remaining > 0.03 ? 0.07 : 0, this._vcap(this.s)) * mult * slow;
      if (hold && this.v < 0.02) vt = 0;
      const acc = vt > this.v ? 0.5 * mult : 0.9 * mult;
      this.v += Math.max(-acc * dt, Math.min(acc * dt, vt - this.v));
      this.s = Math.min(nextStop, this.s + this.v * dt);
      const p = this._at(this.s, this._pos || (this._pos = {}));
      // heading: look-ahead along the path (tracking shot), blended toward the end heading on arrival
      const la = p.stair ? this.lookAhead * 0.7 : this.lookAhead;
      let yaw = this._pathYaw(this.s, la);
      const toEnd = L - this.s;
      if (this.endYaw != null && toEnd < 2.2) yaw = angleLerp(yaw, this.endYaw, smooth(1 - toEnd / 2.2) * this.endBlend);
      // pitch: horizon level; on stairs look gently along the slope
      let pitch = 0;
      if (p.stair) {
        const q = this._at(Math.min(L, this.s + 0.9), this._p4 || (this._p4 = {}));
        const z0 = e.surfaceZ(p.x, p.y), z1 = e.surfaceZ(q.x, q.y);
        this._at(this.s, p);
        pitch = Math.max(-0.2, Math.min(0.2, Math.atan2(z1 - z0, 0.9) * 0.55));
      }
      e._tourMove(p.x, p.y, yaw, pitch, this.v);
      if (this.stops.length && this.s >= nextStop - 0.005) { this.waitingStop = this.stops.shift(); this.v = 0; return 'stop'; }
      if (this.s >= L - 0.005) { this.active = false; this.done = true; this.v = 0; return 'done'; }
      return 'moving';
    }
    continueFromStop() { this.waitingStop = -1; }
  }

  /**
   * AutoTour — continuous "flow" tour. All remaining viewpoints are chained into ONE route and the
   * camera never stops between them: it slows to a pass speed near each viewpoint while the look
   * direction blends from the path heading to the viewpoint's attention targets (lookAt points /
   * sweep ends, interpolated with distance), keeps looking into the room through the turn-around
   * (a slow dolly-out) and then pans back to the walking direction. Stops only at the end of the
   * tour, for narration holds (hold / inject) or on pause.
   * Per-viewpoint tuning: viewpoint.flow = { before, after, fade, pass } (metres / m·s⁻¹).
   */
  class AutoTour {
    constructor(engine, cfg = {}) {
      this.e = engine;
      this.viewpoints = cfg.viewpoints || [];
      this.routes = cfg.tours || { all: this.viewpoints.map(v => v.id) };
      this.baseSpeed = cfg.walkSpeed || 0.95;
      this.fov = cfg.fov || 110;
      this.win = Object.assign({ before: 2.4, after: 1.0, fade: 2.4, pass: 0.55, minSpeed: 0.3, turnSpeed: 0.14, endHold: 2.5 }, cfg.flow || {});
      this.speedMult = 1;
      this.state = 'idle';            // idle | running | paused | complete
      this.phase = null;              // flow | inject | end | fade
      this.holds = new Set(); this.slow = 1;
      this.follower = new TrajectoryFollower(engine);   // used for its path sampling helpers
      this.index = 0; this.stops = []; this.scope = 'all';
      this.focus = 0; this.flow = null;
      this._visited = new Set();
    }

    vp(id) { return this.viewpoints.find(v => v.id === id); }
    get current() { return this.stops[this.index] || null; }

    start(scope = 'all', index = 0) {
      const ids = this.routes[scope] || this.routes.all;
      this.scope = this.routes[scope] ? scope : 'all';
      this.stops = ids.map(id => this.vp(id)).filter(Boolean);
      if (!this.stops.length) return false;
      this.index = Math.max(0, Math.min(this.stops.length - 1, index));
      this.state = 'running'; this.holds.clear(); this.slow = 1; this._visited.clear(); this._inject = null;
      this.e.events.emit('onTourStart', { scope: this.scope, stops: this.stops.map(briefVp), state: this.e.state.snapshot() });
      this._plan(this.index, 6);
      return true;
    }

    stop(reason = 'user') {
      if (this.state === 'idle') return;
      this.state = 'idle'; this.phase = null; this.flow = null; this.focus = 0;
      this.e.events.emit('onTourStop', { reason, index: this.index });
    }
    pause(reason = 'user') {
      if (this.state !== 'running') return;
      this.state = 'paused';
      this.e.events.emit('onTourPause', { reason, index: this.index, viewpoint: briefVp(this.current), state: this.e.state.snapshot() });
    }
    resume() {
      if (this.state === 'complete' || this.state === 'idle') return this.start(this.scope, this.state === 'complete' ? 0 : this.index);
      if (this.state !== 'paused') return;
      this.state = 'running';
      this.e.events.emit('onTourResume', { index: this.index, viewpoint: briefVp(this.current), state: this.e.state.snapshot() });
      // the user may have moved the camera: re-plan from where we are toward the next unseen viewpoint
      if (this.phase !== 'fade') this._plan(this._nextUnseen(), 30);
    }
    next() { const k = Math.max(this.index + 1, this._nextUnseen()); if (k < this.stops.length) this.goTo(k); else this._complete(); }
    prev() { this.goTo(Math.max(0, this.index - 1)); }
    goTo(target) {
      const i = typeof target === 'number' ? target : this.stops.findIndex(v => v.id === target);
      if (i < 0 || i >= this.stops.length) {
        const all = (this.routes.all || []).indexOf(target);
        if (all >= 0) return this.start('all', all);
        return false;
      }
      if (this.state !== 'running') { this.state = 'running'; this.e.events.emit('onTourResume', { index: i, viewpoint: briefVp(this.stops[i]), state: this.e.state.snapshot() }); }
      this.index = i; this.holds.delete('inject'); this._inject = null;
      this._plan(i, 25);
      return true;
    }
    setSpeed(m) { this.speedMult = Math.max(0.4, Math.min(2.0, m)); }
    hold(token = 'external') { this.holds.add(token); }
    release(token = 'external') { this.holds.delete(token); }
    setSlow(f) { this.slow = Math.max(0.15, Math.min(1, f)); }

    /** Narration / API: ease to a stop, turn toward a target, hold for `hold` seconds, then flow on */
    inject(shot) {
      this._inject = Object.assign({ hold: 1.5, dur: 2.2 }, shot, { t: 0, stage: 'brake' });
      this.holds.add('inject');
    }

    _nextUnseen() {
      if (!this.flow) return this.index;
      const m = this.flow.marks.find(q => !q.hit);
      return m ? m.k : Math.min(this.stops.length - 1, this.index + 1);
    }

    _keys(v) {
      const keys = [];
      let fov = v.fov || this.fov;
      for (const sh of (v.shots || [])) {
        const pitch = sh.pitch || 0;
        if (sh.fov) fov = Math.max(fov, sh.fov);
        if (sh.sweep) { keys.push({ pt: sh.sweep[0], pitch }); keys.push({ pt: sh.sweep[1], pitch }); }
        else if (sh.lookAt) keys.push({ pt: sh.lookAt, pitch });
        else if (sh.yaw != null) keys.push({ yaw: sh.yaw, pitch });
      }
      return { keys, fov };
    }

    /** Chain nav paths from the current position through stops[i..] into one continuous route. */
    _plan(i, farFirst) {
      const e = this.e, W = this.win;
      e.setMode('tour');
      const S = [], marks = [];
      let pos = e.state.pos(), total = 0, fadeNext = -1;
      for (let k = i; k < this.stops.length; k++) {
        const v = this.stops[k], to = { x: v.x, y: v.y, floor: v.floor };
        if (pos.floor === v.floor && Math.hypot(pos.x - v.x, pos.y - v.y) < 0.08) {
          if (!S.length) S.push({ x: pos.x, y: pos.y, floor: pos.floor, s: 0 });
        } else {
          const path = e.nav.findPath(pos, to);
          if (!path || path.length > (k === i ? farFirst : 40)) {
            if (k === i) { this._fadeTo(k); return; }
            fadeNext = k; break;
          }
          const off = total;
          for (let q = S.length ? 1 : 0; q < path.samples.length; q++) { const p = Object.assign({}, path.samples[q]); p.s += off; S.push(p); }
          total = S[S.length - 1].s;
        }
        const f = Object.assign({}, W, v.flow || {}), kv = this._keys(v);
        marks.push({ k, s: total, idx: S.length - 1, f, keys: kv.keys, fov: kv.fov, hit: false, last: false });
        pos = to;
      }
      if (!marks.length) { this._complete(); return; }
      marks[marks.length - 1].last = true;
      // viewpoints close together: shrink the windows so one viewpoint's pan finishes before the next
      // begins, and slow down there so the pans keep their pace
      for (let q = 1; q < marks.length; q++) {
        const a = marks[q - 1], m = marks[q], gap = m.s - a.s, need = a.f.after + m.f.before;
        if (need > gap * 0.95) {
          const r = Math.max(0.2, gap * 0.95 / need), sl = Math.max(0.65, r);
          a.f.after *= r; m.f.before *= r; a.f.pass *= sl; m.f.pass *= sl;
        }
        a.f.fade = Math.max(0.3, Math.min(a.f.fade, gap - a.f.after));
      }
      const path = { samples: S, length: total };
      // speed caps: pass speed around each viewpoint, slow creep through turn-arounds (no full stop)
      const caps = new Float32Array(S.length);
      for (let q = 0; q < S.length; q++) {
        let c = 0;
        for (const m of marks) if (S[q].s > m.s - m.f.before && S[q].s < m.s + m.f.after + m.f.fade) c = c ? Math.min(c, m.f.pass) : m.f.pass;
        caps[q] = c;
      }
      for (const m of marks) {
        if (m.idx <= 0 || m.idx >= S.length - 1) continue;
        const a = this._sampleAt(S, m.s - 0.35), b = this._sampleAt(S, m.s + 0.35), c = S[m.idx];
        const h1 = Math.atan2(c.y - a.y, c.x - a.x), h2 = Math.atan2(b.y - c.y, b.x - c.x);
        if (Math.abs(wrap(h2 - h1)) > 1.75) {      // reversal: creep through it
          for (let q = m.idx; q >= 0 && S[q].s > m.s - 0.12; q--) caps[q] = Math.min(caps[q] || 9, W.turnSpeed);
          for (let q = m.idx; q < S.length && S[q].s < m.s + 0.12; q++) caps[q] = Math.min(caps[q] || 9, W.turnSpeed);
        }
      }
      const F = this.follower;
      F.path = path; F.S = S; F.n = S.length; F._idx = 0; F.active = true;
      F.vmax = e.nav.profile(path, { speed: this.baseSpeed, accel: 0.5, minSpeed: W.minSpeed, caps });
      this.flow = { path, marks, s: 0, v: 0, fadeNext, endT: 0 };
      this._dd = null; this._bd = null; this._pyaw = null; this.phase = 'flow';
      const firstFov = marks[0].fov;
      e.rig.setFov(marks[0].s < 3 ? firstFov : this.fov);
    }

    _sampleAt(S, s) {
      let lo = 0, hi = S.length - 1; s = Math.max(0, Math.min(S[hi].s, s));
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m].s <= s) lo = m; else hi = m; }
      return S[lo];
    }

    _fadeTo(k) {
      const e = this.e, v = this.stops[k];
      const kv = this._keys(v), key = kv.keys[0];
      const yaw = key ? (key.yaw != null ? key.yaw : e.yawTo(v.x, v.y, key.pt[0], key.pt[1])) : e.rig.targetYaw;
      this.phase = 'fade'; this.flow = null;
      e.fadeCut(() => {
        if (this.state === 'idle') return;
        e.placeAt(v.x, v.y, v.floor, yaw, key ? key.pitch : 0, true);
        this._plan(k, 6);
      });
    }

    _weight(m, s) {
      const f = m.f;
      if (s < m.s) return smooth((s - (m.s - f.before)) / f.before);
      if (m.last || s <= m.s + f.after) return 1;
      return 1 - smooth((s - m.s - f.after) / f.fade);
    }

    _attention(m, s, p) {
      const e = this.e, K = m.keys;
      const yawOf = (k) => k.yaw != null ? k.yaw : e.yawTo(p.x, p.y, k.pt[0], k.pt[1]);
      if (K.length === 1) return { yaw: yawOf(K[0]), pitch: K[0].pitch };
      const u0 = m.s - m.f.before * (m.last ? 1 : 0.5), u1 = m.last ? m.s : m.s + m.f.after;
      const u = ease((s - u0) / Math.max(0.2, u1 - u0)) * (K.length - 1);
      const j = Math.min(K.length - 2, Math.floor(u)), t = u - j;
      return { yaw: angleLerp(yawOf(K[j]), yawOf(K[j + 1]), t), pitch: K[j].pitch + (K[j + 1].pitch - K[j].pitch) * t };
    }

    _look(s, p, dt) {
      const e = this.e, F = this.follower, L = this.flow.path.length;
      // look-ahead heading, never past the next viewpoint (a turn-around there would flip it)
      let lim = L; for (const m of this.flow.marks) if (m.s > s + 1e-3) { lim = m.s; break; }
      const s1 = Math.min(s + (p.stair ? 1.2 : 1.7), lim), s0 = Math.max(0, Math.min(s, s1 - 0.4));
      const A = F._at(s0, this._a || (this._a = {})), B = F._at(s1, this._b || (this._b = {}));
      const raw = Math.hypot(B.x - A.x, B.y - A.y) > 0.05 ? e.yawTo(A.x, A.y, B.x, B.y) : (this._pyaw != null ? this._pyaw : e.rig.targetYaw);
      // low-pass the heading so passing a viewpoint (look-ahead window switch) never snaps it
      const pyaw = this._pyaw == null ? raw : this._pyaw + wrap(raw - this._pyaw) * (1 - Math.exp(-4 * (dt || 0.033)));
      this._pyaw = pyaw;
      F._at(s, p);
      let ppitch = 0;
      if (p.stair) {
        const q = F._at(Math.min(L, s + 0.9), this._q || (this._q = {}));
        const z0 = e.surfaceZ(p.x, p.y), z1 = e.surfaceZ(q.x, q.y);
        F._at(s, p);
        ppitch = Math.max(-0.2, Math.min(0.2, Math.atan2(z1 - z0, 0.9) * 0.55));
      }
      let att = null, apitch = 0, Wt = 0, fov = this.fov, both = false;
      for (const m of this.flow.marks) {
        const w = this._weight(m, s); if (w <= 0) continue;
        const a = this._attention(m, s, p);
        if (att == null) { att = a.yaw; apitch = a.pitch; Wt = w; fov = this.fov + (m.fov - this.fov) * w; }
        else {                       // the later viewpoint takes over as its weight rises (sequential cross-fade)
          let d = wrap(a.yaw - att);
          if (this._bd != null) d = this._bd + wrap(d - this._bd);   // keep the turn direction continuous
          this._bd = d; both = true;
          const t = w / (w + Wt * (1 - w));          // 0 → earlier viewpoint, 1 → this one; continuous as either weight fades
          att = att + d * t; apitch += (a.pitch - apitch) * t; fov = Math.max(fov, this.fov + (m.fov - this.fov) * w); Wt = 1 - (1 - Wt) * (1 - w);
        }
      }
      if (!both) this._bd = null;
      this.focus = Wt;
      if (att == null) { this._dd = null; return { yaw: pyaw, pitch: ppitch, fov }; }
      let d = wrap(pyaw - att);
      if (Wt < 0.999 && this._dd != null) d = this._dd + wrap(d - this._dd);   // continuous: never flip turn direction
      this._dd = d;
      return { yaw: att + d * (1 - Wt), pitch: ppitch + (apitch - ppitch) * Wt, fov };
    }

    _complete() {
      this.state = 'complete'; this.phase = null; this.flow = null; this.focus = 0;
      this.e.events.emit('onTourComplete', { scope: this.scope, visited: [...this._visited], state: this.e.state.snapshot() });
      this.e.setMode('walk');
    }

    update(dt) {
      if (this.state !== 'running' || !this.flow) return;
      const e = this.e, FL = this.flow, F = this.follower, m = this.speedMult;
      const L = FL.path.length, holding = this.holds.size > 0;
      // speed: follow the profile; holds (narration / inject) ease to a stop
      const vt = holding ? 0 : Math.max(L - FL.s > 0.03 ? 0.08 : 0, F._vcap(FL.s)) * m * this.slow;
      const acc = vt > FL.v ? 0.55 * m : 0.9 * Math.max(1, m);
      FL.v += Math.max(-acc * dt, Math.min(acc * dt, vt - FL.v));
      if (FL.v < 0.004 && vt === 0) FL.v = 0;
      FL.s = Math.min(L, FL.s + FL.v * dt);
      const p = F._at(FL.s, this._p || (this._p = {}));
      let look = this._look(FL.s, p, dt);
      const inj = this._inject;
      if (inj) {
        if (inj.stage === 'brake' && FL.v < 0.03) { inj.stage = 'turn'; inj.from = e.rig.targetYaw; inj.fromPitch = e.rig.targetPitch; inj.to = inj.yaw != null ? inj.yaw : e.yawTo(p.x, p.y, inj.lookAt[0], inj.lookAt[1]); }
        if (inj.stage === 'turn') { inj.t += dt * m / inj.dur; if (inj.t >= 1) { inj.t = 0; inj.stage = 'hold'; } }
        else if (inj.stage === 'hold') { inj.t += dt * m; if (inj.t >= inj.hold) { this._inject = null; this.holds.delete('inject'); } }
        if (inj.stage === 'turn' || inj.stage === 'hold') {
          const k = inj.stage === 'hold' ? 1 : ease(inj.t);
          look = { yaw: angleLerp(inj.from, inj.to, k), pitch: inj.fromPitch + ((inj.pitch || 0) - inj.fromPitch) * k, fov: look.fov };
        }
        this.phase = this._inject ? 'inject' : 'flow';
      }
      e.rig.setFov(look.fov);
      e._tourMove(p.x, p.y, look.yaw, look.pitch, FL.v);
      for (const mk of FL.marks) if (!mk.hit && FL.s >= mk.s - 0.02) {
        mk.hit = true; this.index = mk.k; this._visited.add(this.stops[mk.k].id);
        e.events.emit('onWaypointReached', { index: mk.k, total: this.stops.length, viewpoint: briefVp(this.stops[mk.k]), state: e.state.snapshot() });
      }
      if (FL.s >= L - 0.005 && FL.v < 0.02) {
        if (FL.fadeNext >= 0) { this._fadeTo(FL.fadeNext); return; }
        this.phase = 'end'; FL.endT += dt;
        const lastVp = this.stops[FL.marks[FL.marks.length - 1].k];
        if (!holding && FL.endT >= ((lastVp.flow && lastVp.flow.endHold) || this.win.endHold)) this._complete();
      }
    }

    progress() {
      return { state: this.state, phase: this.phase, scope: this.scope, index: this.index, total: this.stops.length, viewpoint: briefVp(this.current), holds: [...this.holds], speed: this.speedMult, focus: +this.focus.toFixed(2) };
    }
  }

  function briefVp(v) { return v ? { id: v.id, name: v.name, room: v.room || null, floor: v.floor } : null; }

  NS.TrajectoryFollower = TrajectoryFollower;
  NS.AutoTour = AutoTour;
  NS.tourMath = { wrap, angleLerp, ease, smooth };
})(window);
