/*!
 * TrungDaoWalkthroughEngine — view-detection.js
 * Room / floor / view-target awareness for narration modules.
 *
 *  - Rooms: per floor, ordered list of plan rects or polygons (first match wins).
 *    Spatial hysteresis: the current room is kept until the walker is `hysteresis` metres
 *    outside it; temporal debounce: a new room must be stable for `debounceMs`.
 *  - View targets: points or directions (features, amenities, views) configured per project.
 *    A target is "looked at" when it is inside the central part of the horizontal FOV and the
 *    line of sight is not blocked by architecture. Debounced as well.
 */
(function (W) {
  'use strict';
  const NS = W.TrungDaoWalkthroughEngine = W.TrungDaoWalkthroughEngine || {};

  class ViewDetection {
    constructor(opts) {
      this.rooms = (opts.rooms || []).map(r => Object.assign({}, r, { shapes: (r.rects || []).map(rectPoly).concat(r.polygons || []) }));
      this.targets = opts.viewTargets || [];
      this.collision = opts.collision || null;
      this.events = opts.events;
      this.hysteresis = opts.hysteresis != null ? opts.hysteresis : 0.3;
      this.roomState = new NS.StableValue(opts.debounceMs || 350, null);
      this.targetState = new NS.StableValue(opts.viewDebounceMs || 550, null);
      this.losLayer = opts.losLayer || 'arch';
      this.room = null; this.viewTarget = null;
    }

    roomAt(floor, x, y, margin = 0) {
      for (const r of this.rooms) {
        if (r.floors && r.floors.indexOf(floor) < 0) continue;
        for (const poly of r.shapes) if (margin ? nearPoly(poly, x, y, margin) : inPoly(poly, x, y)) return r;
      }
      return null;
    }

    /** Called every frame by the engine with the live state; emits events on changes */
    update(st, now, origin) {
      // --- room (spatial hysteresis + debounce)
      const cur = this.roomState.value;
      const keep = cur && (!cur.floors || cur.floors.indexOf(st.floor) >= 0) && this._inRoom(cur, st.floor, st.x, st.y, this.hysteresis);
      const cand = keep ? cur : this.roomAt(st.floor, st.x, st.y);
      if (this.roomState.update(cand, now)) {
        const prev = this.room; this.room = this.roomState.value;
        if (prev) this.events.emit('onRoomExit', { room: brief(prev), floor: st.floor, origin, state: st.snapshot() });
        if (this.room) this.events.emit('onRoomEnter', { room: brief(this.room), previous: prev ? brief(prev) : null, floor: st.floor, origin, state: st.snapshot() });
      }
      // --- view target
      const t = this._bestTarget(st);
      if (this.targetState.update(t, now)) {
        const prev = this.viewTarget; this.viewTarget = this.targetState.value;
        this.events.emit('onViewTargetChange', { target: this.viewTarget ? briefT(this.viewTarget) : null, previous: prev ? briefT(prev) : null, origin, state: st.snapshot() });
      }
    }

    _inRoom(r, floor, x, y, margin) {
      if (!r) return false;
      for (const poly of r.shapes) if (nearPoly(poly, x, y, margin)) return true;
      return false;
    }

    _bestTarget(st) {
      const half = (st.hFov * Math.PI / 180) * 0.32;            // central ~64 % of the frame
      const fx = st.dirX, fy = st.dirY;
      let best = null, bestScore = Infinity;
      for (const t of this.targets) {
        if (t.floors && t.floors.indexOf(st.floor) < 0) continue;
        if (t.rooms && (!this.room || t.rooms.indexOf(this.room.id) < 0)) continue;
        let dx, dy, dist;
        if (t.direction) { dx = t.direction[0]; dy = t.direction[1]; dist = 8; }
        else { dx = t.x - st.x; dy = t.y - st.y; dist = Math.hypot(dx, dy); if (dist > (t.maxDistance || 12)) continue; }
        const L = Math.hypot(dx, dy) || 1, c = (dx * fx + dy * fy) / L;
        const ang = Math.acos(Math.max(-1, Math.min(1, c)));
        if (ang > half) continue;
        if (t.pitchRange && (st.pitch < t.pitchRange[0] || st.pitch > t.pitchRange[1])) continue;
        if (!t.direction && this.collision && !t.ignoreWalls) {
          const r = t.radius || 0.4, k = Math.max(0, (dist - r) / dist);
          if (!this.collision.segmentClear(st.floor, st.x, st.y, st.x + dx * k, st.y + dy * k, 0, 0.1, this.losLayer)) continue;
        }
        const score = ang / half + dist * 0.03 - (t.priority || 0);
        if (score < bestScore) { bestScore = score; best = t; }
      }
      return best;
    }
  }

  function rectPoly(r) { return [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]; }
  function inPoly(p, x, y) {
    let inside = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const xi = p[i][0], yi = p[i][1], xj = p[j][0], yj = p[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
    return Math.hypot(px - ax - dx * t, py - ay - dy * t);
  }
  function nearPoly(p, x, y, m) {
    if (inPoly(p, x, y)) return true;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (segDist(x, y, p[j][0], p[j][1], p[i][0], p[i][1]) <= m) return true;
    return false;
  }
  function brief(r) { return { id: r.id, name: r.name, type: r.type || null, floor: r.floors ? r.floors.slice() : null }; }
  function briefT(t) { return { id: t.id, name: t.name, type: t.type || 'feature', x: t.x, y: t.y, direction: t.direction || null }; }

  NS.ViewDetection = ViewDetection;
  NS.geometry = { inPoly, nearPoly, rectPoly };
})(window);
