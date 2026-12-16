/*!
 * TrungDaoWalkthroughEngine — staircase-controller.js
 * Walking surface + floor logic for multi-level units (Duplex, Penthouse, townhouse …).
 *
 * A stair is described in plan by flights (a→b centre line, width, z0→z1, steps) and landings
 * (rect at fixed z). The controller returns the walking-surface elevation under the walker and
 * refuses entry where the surface does not continue from where the walker stands
 * (e.g. walking under the upper flight, or stepping into the stair well from the upper floor).
 * The vertical trajectory is continuous; a small per-tread phase is exposed for footstep motion.
 */
(function (W) {
  'use strict';
  const NS = W.TrungDaoWalkthroughEngine = W.TrungDaoWalkthroughEngine || {};

  class StaircaseController {
    constructor(opts = {}) {
      this.floors = (opts.floors || [{ id: 1, z: 0 }]).slice().sort((a, b) => a.z - b.z);
      this.stairs = (opts.stairs || []).map(s => this._prep(s));
      this.maxStep = opts.maxStep != null ? opts.maxStep : 0.35;      // max surface jump accepted in one move
      this.switchAt = opts.floorSwitch != null ? opts.floorSwitch : 0.6; // hysteresis fraction between floors
      this._out = { z: 0, onStair: false, stair: null, u: 0, stepPhase: 0, blocked: false, hole: false };
    }

    _prep(s) {
      const segs = (s.segments || []).map(g => {
        if (g.type === 'landing') return Object.assign({}, g);
        const dx = g.b[0] - g.a[0], dy = g.b[1] - g.a[1], len = Math.hypot(dx, dy);
        return Object.assign({}, g, { dx: dx / len, dy: dy / len, len });
      });
      const zs = segs.map(g => g.type === 'landing' ? g.z : Math.min(g.z0, g.z1));
      const ze = segs.map(g => g.type === 'landing' ? g.z : Math.max(g.z0, g.z1));
      return Object.assign({}, s, { segments: segs, zBottom: Math.min(...zs), zTop: Math.max(...ze) });
    }

    floorById(id) { return this.floors.find(f => f.id === id) || this.floors[0]; }
    floorZ(id) { return this.floorById(id).z; }

    inFootprint(x, y, margin = 0) {
      for (const s of this.stairs) {
        const [x1, y1, x2, y2] = s.footprint;
        if (x >= x1 - margin && x <= x2 + margin && y >= y1 - margin && y <= y2 + margin) return s;
      }
      return null;
    }

    // Elevation of stair `s` at (x, y) or null if the point is not on a tread/landing (stair well)
    stairZ(s, x, y, info) {
      for (const g of s.segments) {
        if (g.type !== 'landing') continue;
        const [x1, y1, x2, y2] = g.rect;
        if (x >= x1 && x <= x2 && y >= y1 && y <= y2) { if (info) { info.u = this._u(s, g.z); info.stepPhase = 0; } return g.z; }
      }
      for (const g of s.segments) {
        if (g.type === 'landing') continue;
        const px = x - g.a[0], py = y - g.a[1];
        const along = px * g.dx + py * g.dy, lat = Math.abs(-px * g.dy + py * g.dx);
        if (lat > g.width / 2 + 1e-3 || along < -0.08 || along > g.len + 0.08) continue;
        const t = Math.max(0, Math.min(1, along / g.len)), z = g.z0 + (g.z1 - g.z0) * t;
        if (info) { info.u = this._u(s, z); info.stepPhase = (t * (g.steps || 1)) % 1; }
        return z;
      }
      return null;
    }
    _u(s, z) { return (z - s.zBottom) / Math.max(1e-6, s.zTop - s.zBottom); }

    nearestFloor(z) {
      let best = this.floors[0], d = Infinity;
      for (const f of this.floors) { const dd = Math.abs(f.z - z); if (dd < d) { d = dd; best = f; } }
      return best;
    }

    /** Walking surface under (x, y) for a walker whose feet are at zRef. Returns a shared object. */
    surfaceAt(x, y, zRef) {
      const o = this._out;
      o.blocked = false; o.hole = false; o.onStair = false; o.stair = null; o.u = 0; o.stepPhase = 0;
      const s = this.inFootprint(x, y);
      if (s) {
        const z = this.stairZ(s, x, y, o);
        if (z === null) { o.blocked = true; o.hole = true; o.z = zRef; return o; }
        if (Math.abs(z - zRef) > this.maxStep) { o.blocked = true; o.z = zRef; return o; }
        o.z = z; o.onStair = true; o.stair = s;
        return o;
      }
      o.z = this.nearestFloor(zRef).z;
      return o;
    }

    blocks(x, y, zRef) { return this.surfaceAt(x, y, zRef).blocked; }

    /** Floor id for elevation z, with hysteresis around the current floor */
    floorFor(z, currentId) {
      const fl = this.floors, i = Math.max(0, fl.findIndex(f => f.id === currentId));
      if (i + 1 < fl.length && z > fl[i].z + (fl[i + 1].z - fl[i].z) * this.switchAt) return this.floorFor(z, fl[i + 1].id);
      if (i > 0 && z < fl[i - 1].z + (fl[i].z - fl[i - 1].z) * (1 - this.switchAt)) return this.floorFor(z, fl[i - 1].id);
      return fl[i].id;
    }

    /** Plan path from the bottom entry to the top entry (or reversed) as [{x,y}] */
    route(stair, upward) {
      const pts = stair.path.map(p => ({ x: p[0], y: p[1] }));
      return upward ? pts : pts.reverse();
    }
    entry(stair, floorId) {
      const p = floorId === stair.fromFloor ? stair.path[0] : stair.path[stair.path.length - 1];
      return { x: p[0], y: p[1], floor: floorId };
    }
  }

  NS.StaircaseController = StaircaseController;
})(window);
