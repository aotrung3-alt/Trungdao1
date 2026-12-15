/*!
 * TrungDaoWalkthroughEngine — tour-events.js
 * Event bus + debounce/hysteresis helpers shared by every module.
 * No dependencies. Exposes TrungDaoWalkthroughEngine.TourEvents / .StableValue / .EVENTS
 */
(function (W) {
  'use strict';
  const NS = W.TrungDaoWalkthroughEngine = W.TrungDaoWalkthroughEngine || {};

  const EVENTS = [
    'onRoomEnter', 'onRoomExit', 'onFloorChange', 'onViewTargetChange', 'onWaypointReached',
    'onCameraMove', 'onCameraStop', 'onStairEnter', 'onStairExit',
    'onTourStart', 'onTourPause', 'onTourResume', 'onTourComplete',
    // extra events used by the engine / review bridge
    'onModeChange', 'onTourStop', 'onNarrationCancel', 'onReady'
  ];

  class TourEvents {
    constructor(opts = {}) {
      this._handlers = new Map();
      this.historyLimit = opts.historyLimit || 120;
      this.history = [];
      this.domEventName = opts.domEventName === undefined ? 'trungdao-walkthrough' : opts.domEventName;
      this.debug = !!opts.debug;
    }
    on(name, fn) {
      if (!this._handlers.has(name)) this._handlers.set(name, new Set());
      this._handlers.get(name).add(fn);
      return () => this.off(name, fn);
    }
    once(name, fn) {
      const off = this.on(name, (p) => { off(); fn(p); });
      return off;
    }
    off(name, fn) {
      const set = this._handlers.get(name);
      if (set) set.delete(fn);
    }
    emit(name, payload = {}) {
      payload.type = name;
      payload.time = performance.now();
      this.history.push(payload);
      if (this.history.length > this.historyLimit) this.history.shift();
      if (this.debug) console.debug('[walkthrough]', name, payload);
      for (const key of [name, '*']) {
        const set = this._handlers.get(key);
        if (!set) continue;
        for (const fn of [...set]) {
          try { fn(payload); } catch (e) { console.error('[walkthrough] handler error in', name, e); }
        }
      }
      if (this.domEventName && typeof W.dispatchEvent === 'function') {
        try { W.dispatchEvent(new CustomEvent(this.domEventName, { detail: payload })); } catch (e) { /* old browsers */ }
      }
      return payload;
    }
  }

  // A value that only "commits" after the candidate stayed unchanged for `delayMs` (debounce).
  // Hysteresis (spatial) is handled by the callers; this is the temporal half.
  class StableValue {
    constructor(delayMs = 300, initial = null) {
      this.delay = delayMs;
      this.value = initial;
      this._cand = initial;
      this._since = 0;
    }
    // returns true when the committed value changed this call
    update(candidate, now) {
      if (candidate === this.value) { this._cand = candidate; return false; }
      if (candidate !== this._cand) { this._cand = candidate; this._since = now; return false; }
      if (now - this._since >= this.delay) { this.value = candidate; return true; }
      return false;
    }
    force(v) { this.value = this._cand = v; }
  }

  // Simple trailing throttle used for high-frequency events (onCameraMove)
  function throttle(fn, ms) {
    let last = -Infinity;
    return function (...a) {
      const now = performance.now();
      if (now - last >= ms) { last = now; fn.apply(this, a); }
    };
  }

  NS.EVENTS = EVENTS;
  NS.TourEvents = TourEvents;
  NS.StableValue = StableValue;
  NS.throttle = throttle;
})(window);
