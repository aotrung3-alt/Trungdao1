/*!
 * TrungDaoWalkthroughEngine — camera-controller.js
 * Desktop free-walk input: WASD / arrow keys, Shift to walk faster, mouse drag or Pointer Lock to look.
 * Produces a move vector and look deltas; the engine applies acceleration, collision and the rig.
 */
(function (W) {
  'use strict';
  const NS = W.TrungDaoWalkthroughEngine = W.TrungDaoWalkthroughEngine || {};

  class CameraController {
    constructor(opts = {}) {
      this.dom = opts.dom;
      this.onUserInput = opts.onUserInput || (() => {});
      this.mouseSensitivity = opts.mouseSensitivity || 1.0;
      this.invertY = !!opts.invertY;
      this.enabled = true;
      this.keys = { up: false, down: false, left: false, right: false, run: false };
      this.lookX = 0; this.lookY = 0;               // accumulated radians since last consume
      this._drag = null;
      this.pointerLocked = false;
      this._bind();
    }

    _bind() {
      const d = this.dom;
      this._kd = (e) => {
        if (!this.enabled || isTyping(e)) return;
        const k = keyOf(e);
        if (!k) return;
        this.keys[k] = true;
        if (k !== 'run') this.onUserInput('keyboard');
        if (k !== 'run' && e.key && e.key.startsWith('Arrow')) e.preventDefault();
      };
      this._ku = (e) => { const k = keyOf(e); if (k) this.keys[k] = false; };
      this._blur = () => { for (const k in this.keys) this.keys[k] = false; };
      W.addEventListener('keydown', this._kd);
      W.addEventListener('keyup', this._ku);
      W.addEventListener('blur', this._blur);

      // mouse / pen drag-look (touch is handled by MobileControls)
      this._pd = (e) => {
        if (!this.enabled || e.pointerType === 'touch') return;
        if (e.button !== 0) return;
        this._drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
        this.onUserInput('mouse');
      };
      this._pm = (e) => {
        if (this.pointerLocked) {
          this._look(e.movementX || 0, e.movementY || 0, 0.0022);
          return;
        }
        if (!this._drag || e.pointerId !== this._drag.id) return;
        const dx = e.clientX - this._drag.x, dy = e.clientY - this._drag.y;
        this._drag.x = e.clientX; this._drag.y = e.clientY;
        // drag = "grab the scene": same feel as the original viewer
        this._look(-dx, -dy, 0.0045);
      };
      this._pu = (e) => { if (this._drag && e.pointerId === this._drag.id) this._drag = null; };
      d.addEventListener('pointerdown', this._pd);
      W.addEventListener('pointermove', this._pm);
      W.addEventListener('pointerup', this._pu);
      W.addEventListener('pointercancel', this._pu);
      this._plc = () => { this.pointerLocked = document.pointerLockElement === d; if (this.onPointerLockChange) this.onPointerLockChange(this.pointerLocked); };
      document.addEventListener('pointerlockchange', this._plc);
    }

    _look(dx, dy, k) {
      // dx>0 → turn right (yaw decreases), dy>0 → look down
      this.lookX -= dx * k * this.mouseSensitivity;
      this.lookY -= dy * k * this.mouseSensitivity * (this.invertY ? -1 : 1);
      if (dx || dy) this.onUserInput('look');
    }

    /** Must be called from a click handler (browser rule). */
    requestPointerLock() {
      try {
        const p = this.dom.requestPointerLock && this.dom.requestPointerLock();
        if (p && p.catch) p.catch(() => {});
      } catch (e) { /* not allowed in this frame */ }
    }
    exitPointerLock() { if (document.pointerLockElement) document.exitPointerLock(); }

    setKey(k, on) { this.keys[k] = !!on; if (on) this.onUserInput('dpad'); }

    // move intent in camera space: out.fwd, out.right in [-1, 1]
    moveIntent(out) {
      const k = this.keys;
      out.fwd = (k.up ? 1 : 0) - (k.down ? 1 : 0);
      out.right = (k.right ? 1 : 0) - (k.left ? 1 : 0);
      out.run = k.run;
      return out;
    }
    consumeLook(out) { out.yaw = this.lookX; out.pitch = this.lookY; this.lookX = this.lookY = 0; return out; }

    dispose() {
      W.removeEventListener('keydown', this._kd); W.removeEventListener('keyup', this._ku); W.removeEventListener('blur', this._blur);
      this.dom.removeEventListener('pointerdown', this._pd);
      W.removeEventListener('pointermove', this._pm); W.removeEventListener('pointerup', this._pu); W.removeEventListener('pointercancel', this._pu);
      document.removeEventListener('pointerlockchange', this._plc);
    }
  }

  function keyOf(e) {
    switch ((e.key || '').toLowerCase()) {
      case 'w': case 'arrowup': return 'up';
      case 's': case 'arrowdown': return 'down';
      case 'a': case 'arrowleft': return 'left';
      case 'd': case 'arrowright': return 'right';
      case 'shift': return 'run';
    }
    return null;
  }
  function isTyping(e) { const t = e.target; return t && (t.tagName === 'INPUT' && t.type !== 'range' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable); }

  NS.CameraController = CameraController;
})(window);
