/*!
 * TrungDaoWalkthroughEngine — review-bridge.js
 * Optional adapter between the walkthrough events and ANY voice-review / narration module.
 * It contains no audio content and no script: a narration module decides what to play;
 * the bridge only lets it slow / stop / turn the camera and keeps the camera in sync with clips.
 *
 *   const review = new TrungDaoWalkthroughEngine.ReviewBridge(engine);
 *   review.on('onRoomEnter', e => review.play({ src: clips[e.room.id], lookAt: 'living-glazing' }));
 */
(function (W) {
  'use strict';
  const NS = W.TrungDaoWalkthroughEngine = W.TrungDaoWalkthroughEngine || {};

  class ReviewBridge {
    constructor(engine, opts = {}) {
      this.engine = engine;
      this.cancelOnRoomChange = opts.cancelOnRoomChange !== false;
      this.current = null;            // { audio, token, resolve, room }
      this._seq = 0;
      this._offs = [];
      // the user leaving the room while a clip plays → skip that clip
      this._offs.push(engine.on('onRoomExit', (e) => {
        if (!this.current || !this.cancelOnRoomChange) return;
        if (e.origin === 'user' || (this.current.room && e.room && e.room.id === this.current.room)) this.cancel('room-change');
      }));
      this._offs.push(engine.on('onTourStop', () => this.cancel('tour-stop')));
    }

    on(name, fn) { const off = this.engine.on(name, fn); this._offs.push(off); return off; }
    state() { return this.engine.getState(); }

    // ---- camera requests
    slowDown(factor = 0.5) { this.engine.slowDown(factor); }
    resetSpeed() { this.engine.resetSpeed(); }
    stop(token = 'review') { this.engine.hold(token); }
    continue(token = 'review') { this.engine.release(token); }
    lookAt(target, opts) { return this.engine.lookAt(target, opts); }
    holdFor(ms, token) {
      const t = token || ('review-hold-' + (++this._seq));
      this.engine.hold(t);
      return new Promise(res => setTimeout(() => { this.engine.release(t); res(); }, ms));
    }

    /**
     * Play a clip and keep the camera waiting for it.
     * @param {object} o  { src | audio (HTMLAudioElement) | durationMs, stopCamera=true, slowDown, lookAt, room }
     * @returns Promise resolving to 'ended' | 'cancelled:<reason>'
     */
    play(o = {}) {
      this.cancel('replaced');
      const token = 'review-clip-' + (++this._seq), e = this.engine;
      const audio = o.audio || (o.src ? new Audio(o.src) : null);
      const room = o.room || (e.views.room && e.views.room.id) || null;
      if (o.stopCamera !== false) e.hold(token);
      if (o.slowDown) e.slowDown(o.slowDown);
      if (o.lookAt) e.lookAt(o.lookAt, o.lookOpts || {});
      return new Promise((resolve) => {
        const cur = this.current = { audio, token, room, resolve, timer: 0 };
        const done = (why) => {
          if (this.current !== cur) return;
          this.current = null; clearTimeout(cur.timer);
          e.release(token); if (o.slowDown) e.resetSpeed();
          resolve(why);
        };
        cur.finish = done;
        if (audio) {
          audio.addEventListener('ended', () => done('ended'), { once: true });
          audio.addEventListener('error', () => done('cancelled:error'), { once: true });
          const p = audio.play(); if (p && p.catch) p.catch(() => done('cancelled:autoplay-blocked'));
        } else {
          cur.timer = setTimeout(() => done('ended'), o.durationMs || 0);
        }
      });
    }

    cancel(reason = 'skip') {
      const c = this.current; if (!c) return;
      if (c.audio) { try { c.audio.pause(); } catch (_) { /* ignore */ } }
      this.engine.events.emit('onNarrationCancel', { reason, room: c.room });
      c.finish('cancelled:' + reason);
    }
    skip() { this.cancel('skip'); }
    dispose() { this.cancel('dispose'); this._offs.forEach(f => f()); this._offs = []; }
  }

  NS.ReviewBridge = ReviewBridge;
})(window);
