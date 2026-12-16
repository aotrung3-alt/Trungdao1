/*!
 * TrungDaoWalkthroughEngine — navigation-engine.js
 * Grid nav-mesh baked from the simplified collision world + A* + string pulling +
 * centripetal Catmull-Rom smoothing with full re-validation + speed profile.
 *
 *  - One grid per floor (default 10 cm). A cell is walkable when the capsule fits there
 *    (architecture + furniture of the active layers) and it is not on a stair footprint.
 *  - Clearance (distance to the nearest obstacle) is baked too: A* prefers the middle of
 *    circulation spaces and the speed profile slows down in narrow passages.
 *  - Cross-floor routes go through the configured stair (StaircaseController.route).
 *  - Every sample of the smoothed path is re-checked; spans that would cut a corner fall
 *    back to the string-pulled straight segment, which is guaranteed clear.
 */
(function (W) {
  'use strict';
  const NS = W.TrungDaoWalkthroughEngine = W.TrungDaoWalkthroughEngine || {};

  class MinHeap {
    constructor(cap) { this.k = new Int32Array(cap); this.v = new Float32Array(cap); this.n = 0; }
    clear() { this.n = 0; }
    push(key, val) {
      if (this.n >= this.k.length) return;
      let i = this.n++; const k = this.k, v = this.v;
      while (i > 0) { const p = (i - 1) >> 1; if (v[p] <= val) break; k[i] = k[p]; v[i] = v[p]; i = p; }
      k[i] = key; v[i] = val;
    }
    pop() {
      const k = this.k, v = this.v, top = k[0], n = --this.n, lk = k[n], lv = v[n];
      let i = 0;
      while (true) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && v[c + 1] < v[c]) c++;
        if (v[c] >= lv) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
      return top;
    }
  }

  class NavigationEngine {
    constructor(opts) {
      this.collision = opts.collision;
      this.stairs = opts.stairs;
      this.floorIds = opts.floors.map(f => f.id);
      this.cell = opts.cellSize || 0.1;
      this.radius = opts.radius != null ? opts.radius : this.collision.radius;
      this.preferClearance = opts.preferClearance != null ? opts.preferClearance : 0.6;
      this.doors = opts.doors || [];                  // [{floor, x, y}] slow zones
      this.keepOut = opts.keepOut || [];              // [{floor, x1, y1, x2, y2}] e.g. open door leaves
      this.grids = new Map();
      this.version = 0;
    }

    build() {
      const [bx1, by1, bx2, by2] = this.collision.bounds, c = this.cell;
      const nx = Math.ceil((bx2 - bx1) / c), ny = Math.ceil((by2 - by1) / c), N = nx * ny;
      for (const f of this.floorIds) {
        const walk = new Uint8Array(N), clear = new Float32Array(N);
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const x = bx1 + (i + 0.5) * c, y = by1 + (j + 0.5) * c;
          walk[j * nx + i] = this._walkableXY(f, x, y, this.radius) ? 1 : 0;
        }
        // clearance: two-pass chamfer distance transform (metres to the nearest non-walkable cell)
        const D = clear, d1 = c, d2 = c * 1.4142;
        for (let k = 0; k < N; k++) D[k] = walk[k] ? 1e9 : 0;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const k = j * nx + i; if (!D[k]) continue;
          let m = D[k];
          if (i > 0) m = Math.min(m, D[k - 1] + d1);
          if (j > 0) { m = Math.min(m, D[k - nx] + d1); if (i > 0) m = Math.min(m, D[k - nx - 1] + d2); if (i < nx - 1) m = Math.min(m, D[k - nx + 1] + d2); }
          D[k] = m;
        }
        for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
          const k = j * nx + i; if (!D[k]) continue;
          let m = D[k];
          if (i < nx - 1) m = Math.min(m, D[k + 1] + d1);
          if (j < ny - 1) { m = Math.min(m, D[k + nx] + d1); if (i < nx - 1) m = Math.min(m, D[k + nx + 1] + d2); if (i > 0) m = Math.min(m, D[k + nx - 1] + d2); }
          D[k] = m;
        }
        this.grids.set(f, { nx, ny, walk, clear, g: new Float32Array(N), par: new Int32Array(N), seen: new Uint32Array(N), closed: new Uint32Array(N), stamp: 0, heap: new MinHeap(N * 4) });
      }
      this.nx = nx; this.ny = ny; this.version++;
    }

    _walkableXY(floor, x, y, r) {
      if (this.stairs && this.stairs.inFootprint(x, y, 0.02)) return false;
      for (const k of this.keepOut) {
        if (k.floor !== floor) continue;
        const m = r + 0.02;
        if (x > k.x1 - m && x < k.x2 + m && y > k.y1 - m && y < k.y2 + m) return false;
      }
      return !this.collision.staticBlocked(floor, x, y, r);
    }
    _idx(x, y) {
      const [bx1, by1] = this.collision.bounds;
      const i = Math.floor((x - bx1) / this.cell), j = Math.floor((y - by1) / this.cell);
      if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return -1;
      return j * this.nx + i;
    }
    _xy(k, out) { const [bx1, by1] = this.collision.bounds; out.x = bx1 + ((k % this.nx) + 0.5) * this.cell; out.y = by1 + (((k / this.nx) | 0) + 0.5) * this.cell; return out; }
    clearanceAt(floor, x, y) { const G = this.grids.get(floor), k = this._idx(x, y); return G && k >= 0 ? G.clear[k] : 0; }
    isWalkable(floor, x, y) { const G = this.grids.get(floor), k = this._idx(x, y); return !!(G && k >= 0 && G.walk[k]); }

    nearestWalkable(floor, x, y, maxR = 2.0) {
      const G = this.grids.get(floor); if (!G) return null;
      let k = this._idx(x, y);
      if (k >= 0 && G.walk[k]) return { x, y };
      const steps = Math.ceil(maxR / this.cell), i0 = Math.floor((x - this.collision.bounds[0]) / this.cell), j0 = Math.floor((y - this.collision.bounds[1]) / this.cell);
      let best = -1, bd = Infinity;
      for (let r = 1; r <= steps && best < 0; r++) {
        for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) continue;
          k = j * this.nx + i; if (!G.walk[k]) continue;
          const d = di * di + dj * dj; if (d < bd) { bd = d; best = k; }
        }
      }
      return best < 0 ? null : this._xy(best, {});
    }

    // A* on the floor grid; returns raw cell-centre points
    _astar(floor, a, b) {
      const G = this.grids.get(floor), nx = this.nx, ny = this.ny, c = this.cell;
      const s = this._idx(a.x, a.y), t = this._idx(b.x, b.y);
      if (s < 0 || t < 0 || !G.walk[s] || !G.walk[t]) return null;
      G.stamp++; const st = G.stamp, heap = G.heap; heap.clear();
      const tx = t % nx, ty = (t / nx) | 0, pc = this.preferClearance;
      G.g[s] = 0; G.par[s] = -1; G.seen[s] = st; heap.push(s, 0);
      const closed = G.closed;
      let found = false;
      while (heap.n) {
        const k = heap.pop(); if (closed[k] === st) continue; closed[k] = st;
        if (k === t) { found = true; break; }
        const i = k % nx, j = (k / nx) | 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
          const kk = jj * nx + ii; if (!G.walk[kk] || closed[kk] === st) continue;
          if (di && dj && (!G.walk[j * nx + ii] || !G.walk[jj * nx + i])) continue; // no corner cutting
          const cl = G.clear[kk], pen = cl < pc ? 1 + 2.5 * (pc - cl) / pc : 1;
          const ng = G.g[k] + (di && dj ? 1.4142 : 1) * c * pen;
          if (G.seen[kk] !== st || ng < G.g[kk]) {
            G.seen[kk] = st; G.g[kk] = ng; G.par[kk] = k;
            const h = Math.hypot(ii - tx, jj - ty) * c;
            heap.push(kk, ng + h);
          }
        }
      }
      if (!found) return null;
      const pts = []; let k = t; const tmp = {};
      while (k >= 0) { this._xy(k, tmp); pts.push({ x: tmp.x, y: tmp.y }); k = G.par[k]; }
      pts.reverse();
      pts[0] = { x: a.x, y: a.y }; pts[pts.length - 1] = { x: b.x, y: b.y };
      return pts;
    }

    _clear(floor, a, b, r) {
      const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(d / 0.04));
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        if (!this._walkableXY(floor, x, y, r)) return false;
      }
      return true;
    }

    // Greedy string pulling with a comfort margin (keeps the path off the walls when possible)
    _pull(floor, raw) {
      const out = [raw[0]]; let i = 0;
      const margins = [this.radius + 0.12, this.radius + 0.01];
      while (i < raw.length - 1) {
        let next = i + 1;
        for (const r of margins) {
          let j = raw.length - 1;
          for (; j > i + 1; j--) if (this._clear(floor, raw[i], raw[j], r)) break;
          if (j > next) { next = j; break; }
        }
        out.push(raw[next]); i = next;
      }
      return out;
    }

    // Centripetal Catmull-Rom between control points, spacing ds; spans that fail validation go straight
    _smooth(floor, P, ds = 0.06, validate = true) {
      const out = [];
      if (P.length < 2) return P.map(p => ({ x: p.x, y: p.y }));
      const get = (i) => P[Math.max(0, Math.min(P.length - 1, i))];
      for (let i = 0; i < P.length - 1; i++) {
        const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
        const len = Math.hypot(p2.x - p1.x, p2.y - p1.y), n = Math.max(2, Math.ceil(len / ds));
        const span = [];
        for (let k = 0; k < n; k++) span.push(catmull(p0, p1, p2, p3, k / n));
        let ok = true;
        if (validate) for (const q of span) if (!this._walkableXY(floor, q.x, q.y, this.radius)) { ok = false; break; }
        if (!ok) { span.length = 0; for (let k = 0; k < n; k++) span.push({ x: p1.x + (p2.x - p1.x) * k / n, y: p1.y + (p2.y - p1.y) * k / n }); }
        out.push(...span);
      }
      const last = P[P.length - 1]; out.push({ x: last.x, y: last.y });
      return out;
    }

    // Round the corners of a configured polyline (stairs) with a fillet of radius r
    _fillet(P, r = 0.38, ds = 0.06) {
      const out = [{ x: P[0].x, y: P[0].y }];
      for (let i = 1; i < P.length - 1; i++) {
        const a = P[i - 1], b = P[i], c = P[i + 1];
        const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y), rr = Math.min(r, l1 / 2, l2 / 2);
        const s = { x: b.x + (a.x - b.x) * rr / l1, y: b.y + (a.y - b.y) * rr / l1 }, e = { x: b.x + (c.x - b.x) * rr / l2, y: b.y + (c.y - b.y) * rr / l2 };
        lineTo(out, s, ds);
        const n = 10;
        for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t; out.push({ x: u * u * s.x + 2 * u * t * b.x + t * t * e.x, y: u * u * s.y + 2 * u * t * b.y + t * t * e.y }); }
      }
      lineTo(out, P[P.length - 1], ds);
      return out;
    }

    _floorPath(floor, a, b) {
      const sa = this.nearestWalkable(floor, a.x, a.y), sb = this.nearestWalkable(floor, b.x, b.y);
      if (!sa || !sb) return null;
      const raw = this._astar(floor, sa, sb);
      if (!raw) return null;
      if (raw.length < 2) raw.push({ x: sb.x, y: sb.y });
      const pulled = this._pull(floor, raw);
      return this._smooth(floor, pulled).map(p => (p.floor = floor, p));
    }

    /**
     * Path between two plan positions (optionally on different floors).
     * Returns { samples:[{x,y,floor,stair}], length } or null when unreachable.
     */
    findPath(from, to) {
      let samples;
      if (from.floor === to.floor) {
        samples = this._floorPath(from.floor, from, to);
      } else {
        const stair = this.stairs && this.stairs.stairs.find(s =>
          (s.fromFloor === from.floor && s.toFloor === to.floor) || (s.toFloor === from.floor && s.fromFloor === to.floor));
        if (!stair) return null;
        const up = stair.fromFloor === from.floor;
        const e1 = this.stairs.entry(stair, from.floor), e2 = this.stairs.entry(stair, to.floor);
        const p1 = this._floorPath(from.floor, from, e1), p3 = this._floorPath(to.floor, e2, to);
        if (!p1 || !p3) return null;
        const mid = this._fillet(this.stairs.route(stair, up)).map(p => (p.floor = null, p.stair = stair.id, p));
        samples = p1.concat(mid.slice(1, -1), p3);
      }
      if (!samples) return null;
      // remove duplicates, compute arc length
      const out = [samples[0]]; samples[0].s = 0;
      for (let i = 1; i < samples.length; i++) {
        const p = samples[i], q = out[out.length - 1], d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < 1e-4) continue;
        p.s = q.s + d; out.push(p);
      }
      return { samples: out, length: out[out.length - 1].s };
    }

    /**
     * Speed profile (m/s) for a path: curvature, clearance, doors and stairs all lower the cap;
     * then forward/backward passes apply the acceleration limit (start and stop at rest).
     */
    profile(path, o = {}) {
      const S = path.samples, n = S.length, v = new Float32Array(n);
      const base = o.speed || 0.95, aLat = o.latAccel || 0.35, acc = o.accel || 0.45;
      const narrow = o.narrowFactor || 0.77, door = o.doorFactor || 0.72, stair = o.stairFactor || 0.79;
      const vMin = o.minSpeed || 0.12, caps = o.caps || null;
      const stops = o.stopAt || [];
      for (let i = 0; i < n; i++) {
        const p = S[i]; let cap = base;
        if (i > 0 && i < n - 1) {
          const a = S[i - 1], c = S[i + 1];
          const h1 = Math.atan2(p.y - a.y, p.x - a.x), h2 = Math.atan2(c.y - p.y, c.x - p.x);
          let dh = Math.abs(h2 - h1); if (dh > Math.PI) dh = 2 * Math.PI - dh;
          const ds = Math.max(1e-3, (c.s - a.s) / 2), k = dh / ds;
          if (k > 1e-3) cap = Math.min(cap, Math.sqrt(aLat / k));
        }
        if (p.stair) cap *= stair;
        else if (p.floor != null) {
          const cl = this.clearanceAt(p.floor, p.x, p.y);
          if (cl < 0.42) cap *= narrow;
          for (const d of this.doors) if (d.floor === p.floor && Math.hypot(d.x - p.x, d.y - p.y) < 0.9) { cap *= door; break; }
        }
        v[i] = Math.max(vMin, cap);
        if (caps && caps[i] > 0) v[i] = Math.min(v[i], caps[i]);
      }
      v[0] = 0; v[n - 1] = 0;
      for (const k of stops) if (k > 0 && k < n) v[k] = 0;
      for (let i = 1; i < n; i++) { const ds = S[i].s - S[i - 1].s; v[i] = Math.min(v[i], Math.sqrt(v[i - 1] * v[i - 1] + 2 * acc * ds)); }
      for (let i = n - 2; i >= 0; i--) { const ds = S[i + 1].s - S[i].s; v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * acc * ds)); }
      return v;
    }
  }

  function catmull(p0, p1, p2, p3, t) {
    // centripetal parameterisation (alpha = 0.5)
    const d = (a, b) => Math.max(1e-4, Math.pow(Math.hypot(b.x - a.x, b.y - a.y), 0.5));
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), u = t1 + (t2 - t1) * t;
    const L = (a, b, ta, tb) => ({ x: (tb - u) / (tb - ta) * a.x + (u - ta) / (tb - ta) * b.x, y: (tb - u) / (tb - ta) * a.y + (u - ta) / (tb - ta) * b.y });
    const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
    const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
    return L(B1, B2, t1, t2);
  }
  function lineTo(out, p, ds) {
    const q = out[out.length - 1], d = Math.hypot(p.x - q.x, p.y - q.y), n = Math.max(1, Math.ceil(d / ds));
    for (let k = 1; k <= n; k++) out.push({ x: q.x + (p.x - q.x) * k / n, y: q.y + (p.y - q.y) * k / n });
  }

  NS.NavigationEngine = NavigationEngine;
})(window);
