/*!
 * TrungDaoWalkthroughEngine — collision-engine.js
 * Simplified collision world, independent from the detailed interior meshes.
 *
 *  - The walker is a vertical capsule; in plan it is a circle of radius `radius`
 *    (feet→head height is handled by the staircase controller / floor logic).
 *  - Obstacles are plan AABBs per floor { x1, y1, x2, y2, pad, layer }.
 *    Effective inflation = max(pad, radius)  (pad lets a project keep hand-tuned clearances).
 *  - Uniform spatial hash (cell = 1 m) → each query only touches the few boxes nearby,
 *    never the full interior polygon soup.
 *  - Layers can be switched on/off (e.g. 'full' = Full-interior furniture vs handover mode).
 *  - Dynamic obstacles (closed doors, …) are a short list checked separately.
 *  - Sub-stepped movement with sliding along the blocking surface (no bounce-back).
 */
(function (W) {
  'use strict';
  const NS = W.TrungDaoWalkthroughEngine = W.TrungDaoWalkthroughEngine || {};

  class CollisionEngine {
    constructor(opts = {}) {
      this.radius = opts.radius != null ? opts.radius : 0.16;
      this.cell = opts.cellSize || 1.0;
      this.bounds = opts.bounds || [0, 0, 20, 10];          // [x1,y1,x2,y2] walkable envelope (plan)
      this.boundsPad = opts.boundsPad != null ? opts.boundsPad : 0.35;
      this.layerEnabled = Object.assign({}, opts.layers || {});
      this.extraBlocked = null;                                // fn(floor, x, y) -> bool (stairs etc.)
      this._floors = new Map();                                // floor -> { boxes, cells, nx, ny }
      this._dynamic = new Map();                               // id -> { floor, box }
      this.queryMargin = opts.queryMargin != null ? opts.queryMargin : 0.3;
      this._maxInflate = this.radius;
      this.stats = { queries: 0, boxTests: 0 };
    }

    _floor(f) {
      let F = this._floors.get(f);
      if (!F) { F = { boxes: [], cells: null, nx: 0, ny: 0 }; this._floors.set(f, F); }
      return F;
    }
    add(floor, b) {
      const box = {
        x1: Math.min(b.x1, b.x2), y1: Math.min(b.y1, b.y2), x2: Math.max(b.x1, b.x2), y2: Math.max(b.y1, b.y2),
        pad: b.pad != null ? b.pad : this.radius, layer: b.layer || 'arch', tag: b.tag || null, _q: 0
      };
      this._floor(floor).boxes.push(box);
      this._dirty = true;
      return box;
    }
    addMany(floor, list) { for (const b of list) this.add(floor, b); }
    clear() { this._floors.clear(); this._dirty = true; }
    setLayerEnabled(layer, on) { this.layerEnabled[layer] = !!on; }
    isLayerOn(layer) { return this.layerEnabled[layer] !== false; }
    setDynamic(id, floor, box) {
      if (!box) { this._dynamic.delete(id); return; }
      const d = this._dynamic.get(id) || { floor, box: { x1: 0, y1: 0, x2: 0, y2: 0, pad: 0, layer: 'dynamic', active: true } };
      d.floor = floor; Object.assign(d.box, box);
      this._dynamic.set(id, d);
    }
    setDynamicActive(id, on) { const d = this._dynamic.get(id); if (d) d.box.active = !!on; }

    // Build the spatial hash (call after adding obstacles)
    build() {
      const [bx1, by1, bx2, by2] = this.bounds, c = this.cell;
      this._maxInflate = this.radius;
      for (const F of this._floors.values()) {
        F.nx = Math.ceil((bx2 - bx1) / c) + 2; F.ny = Math.ceil((by2 - by1) / c) + 2;
        F.cells = new Array(F.nx * F.ny);
        for (let i = 0; i < F.cells.length; i++) F.cells[i] = [];
        for (const b of F.boxes) {
          const inf = Math.max(b.pad, this.radius) + this.queryMargin;   // queries may use r up to radius + queryMargin
          if (inf > this._maxInflate) this._maxInflate = inf;
          const i1 = this._ci(b.x1 - inf, 0), i2 = this._ci(b.x2 + inf, 0);
          const j1 = this._cj(b.y1 - inf, 0), j2 = this._cj(b.y2 + inf, 0);
          for (let j = Math.max(0, j1); j <= Math.min(F.ny - 1, j2); j++)
            for (let i = Math.max(0, i1); i <= Math.min(F.nx - 1, i2); i++) F.cells[j * F.nx + i].push(b);
        }
      }
      this._dirty = false;
    }
    _ci(x) { return Math.floor((x - this.bounds[0]) / this.cell) + 1; }
    _cj(y) { return Math.floor((y - this.bounds[1]) / this.cell) + 1; }

    // Returns the first blocking box (inflated by max(pad, r)) or null.
    // `layerFilter` (optional string) restricts the test to one layer (used for line-of-sight).
    hitBox(floor, x, y, r = this.radius, layerFilter = null, skipDynamic = false) {
      if (this._dirty) this.build();
      this.stats.queries++;
      const F = this._floors.get(floor);
      if (F && F.cells) {
        const i = this._ci(x), j = this._cj(y);
        if (i >= 0 && j >= 0 && i < F.nx && j < F.ny) {
          const list = F.cells[j * F.nx + i];
          for (let k = 0; k < list.length; k++) {
            const b = list[k];
            if (layerFilter ? b.layer !== layerFilter : this.layerEnabled[b.layer] === false) continue;
            this.stats.boxTests++;
            const inf = Math.max(b.pad, r);
            if (x >= b.x1 - inf && x <= b.x2 + inf && y >= b.y1 - inf && y <= b.y2 + inf) return b;
          }
        }
      }
      if (!layerFilter && !skipDynamic) {
        for (const d of this._dynamic.values()) {
          if (d.floor !== floor || !d.box.active) continue;
          const b = d.box, inf = Math.max(b.pad, r);
          if (x >= b.x1 - inf && x <= b.x2 + inf && y >= b.y1 - inf && y <= b.y2 + inf) return b;
        }
      }
      return null;
    }

    outOfBounds(x, y) {
      const [bx1, by1, bx2, by2] = this.bounds, p = this.boundsPad;
      return x < bx1 + p || x > bx2 - p || y < by1 + p || y > by2 - p;
    }

    // Architecture + furniture only (no stairs hook, no doors): used to bake the navigation grid
    staticBlocked(floor, x, y, r = this.radius) {
      return this.outOfBounds(x, y) || this.hitBox(floor, x, y, r, null, true) !== null;
    }

    blocked(floor, x, y, r = this.radius) {
      if (this.outOfBounds(x, y)) return true;
      if (this.extraBlocked && this.extraBlocked(floor, x, y)) return true;
      return this.hitBox(floor, x, y, r) !== null;
    }

    // Outward normal of box b (inflated by inf) at point (x, y) — written into out {x, y}
    _normal(b, x, y, r, out) {
      const inf = Math.max(b.pad, r);
      const x1 = b.x1 - inf, x2 = b.x2 + inf, y1 = b.y1 - inf, y2 = b.y2 + inf;
      const dl = x - x1, dr = x2 - x, db = y - y1, dt = y2 - y;
      const m = Math.min(dl, dr, db, dt);
      out.x = m === dl ? -1 : m === dr ? 1 : 0;
      out.y = out.x !== 0 ? 0 : (m === db ? -1 : 1);
      return out;
    }

    /**
     * Move a capsule from (x0,y0) toward (x1,y1). Writes { x, y, hit, nx, ny } into `out`.
     * Sub-steps of ≤ 3 cm; when blocked the remaining motion slides along the surface.
     */
    move(floor, x0, y0, x1, y1, r = this.radius, out = {}) {
      let dx = x1 - x0, dy = y1 - y0;
      const dist = Math.hypot(dx, dy);
      out.x = x0; out.y = y0; out.hit = false; out.nx = 0; out.ny = 0;
      if (dist < 1e-6) return out;
      const steps = Math.max(1, Math.ceil(dist / 0.03));
      let sx = dx / steps, sy = dy / steps, cx = x0, cy = y0;
      const n = this._tmpN || (this._tmpN = { x: 0, y: 0 });
      for (let s = 0; s < steps; s++) {
        let nx = cx + sx, ny = cy + sy;
        if (!this.blocked(floor, nx, ny, r)) { cx = nx; cy = ny; continue; }
        out.hit = true;
        const b = this.hitBox(floor, nx, ny, r);
        if (b) {
          this._normal(b, cx, cy, r, n);
          const dot = sx * n.x + sy * n.y;
          if (dot < 0) { sx -= dot * n.x; sy -= dot * n.y; }      // remove the component into the surface
          out.nx = n.x; out.ny = n.y;
        }
        nx = cx + sx; ny = cy + sy;
        if ((sx || sy) && !this.blocked(floor, nx, ny, r)) { cx = nx; cy = ny; continue; }
        // corner / unknown blocker (stairs, bounds): axis-separated fallback
        if (!this.blocked(floor, cx + sx, cy, r)) { cx += sx; sy = 0; continue; }
        if (!this.blocked(floor, cx, cy + sy, r)) { cy += sy; sx = 0; continue; }
        break;
      }
      out.x = cx; out.y = cy;
      return out;
    }

    // True when a capsule can travel the straight segment without hitting anything
    segmentClear(floor, x0, y0, x1, y1, r = this.radius, step = 0.05, layerFilter = null) {
      const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / step));
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        if (layerFilter) { if (this.hitBox(floor, x, y, r, layerFilter)) return false; }
        else if (this.blocked(floor, x, y, r)) return false;
      }
      return true;
    }

    // Nearest free spot (spiral search), never moves the furniture
    findFree(floor, x, y, r = this.radius, maxR = 2.5) {
      if (!this.blocked(floor, x, y, r)) return { x, y };
      for (let rr = 0.1; rr <= maxR; rr += 0.1) {
        const n = Math.max(8, Math.round(rr * 40));
        for (let a = 0; a < n; a++) {
          const ang = (a / n) * Math.PI * 2, tx = x + Math.cos(ang) * rr, ty = y + Math.sin(ang) * rr;
          if (!this.blocked(floor, tx, ty, r)) return { x: tx, y: ty };
        }
      }
      return null;
    }
  }

  NS.CollisionEngine = CollisionEngine;
})(window);
