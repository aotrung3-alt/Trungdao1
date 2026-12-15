/*!
 * TrungDaoWalkthroughEngine — mobile-controls.js
 * Touch controls: floating virtual joystick on the left part of the screen (move),
 * swipe on the right part (look). Multi-touch: walk and look at the same time.
 * Dead zone + response curve (no drift), no page scrolling while controlling.
 */
(function (W) {
  'use strict';
  const NS = W.TrungDaoWalkthroughEngine = W.TrungDaoWalkthroughEngine || {};

  const CSS = `
.twe-joy{position:fixed;width:112px;height:112px;margin:-56px 0 0 -56px;border-radius:50%;pointer-events:none;z-index:25;
  background:radial-gradient(circle,rgba(15,18,24,.18) 0,rgba(15,18,24,.38) 70%);border:1px solid rgba(251,191,36,.35);
  box-shadow:0 4px 18px rgba(0,0,0,.25);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);opacity:0;transition:opacity .18s}
.twe-joy.on{opacity:1}
.twe-joy i{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;
  background:linear-gradient(135deg,rgba(217,119,6,.9),rgba(180,83,9,.9));border:1px solid rgba(255,255,255,.35)}
.twe-joy-hint{position:fixed;left:22px;bottom:26px;width:84px;height:84px;border-radius:50%;pointer-events:none;z-index:19;
  border:1px dashed rgba(255,255,255,.22);display:none}
@media (pointer:coarse){.twe-joy-hint{display:block}}
.twe-joy-hint.hide{display:none}`;

  class MobileControls {
    constructor(opts = {}) {
      this.dom = opts.dom;
      this.onUserInput = opts.onUserInput || (() => {});
      this.sensitivity = opts.sensitivity || 1.0;
      this.deadzone = opts.deadzone != null ? opts.deadzone : 0.14;
      this.radius = opts.radius || 50;
      this.leftFraction = opts.leftFraction || 0.45;
      this.enabled = true;
      this.vec = { x: 0, y: 0 };
      this.lookX = 0; this.lookY = 0;
      this._joy = null; this._looks = new Map();
      this._mkDom();
      this._bind();
    }

    _mkDom() {
      if (!document.getElementById('twe-mobile-css')) {
        const st = document.createElement('style'); st.id = 'twe-mobile-css'; st.textContent = CSS; document.head.appendChild(st);
      }
      this.el = document.createElement('div'); this.el.className = 'twe-joy'; this.el.innerHTML = '<i></i>';
      this.knob = this.el.firstChild;
      this.hint = document.createElement('div'); this.hint.className = 'twe-joy-hint';
      document.body.appendChild(this.el); document.body.appendChild(this.hint);
    }

    _bind() {
      const d = this.dom;
      d.style.touchAction = 'none';
      this._pd = (e) => {
        if (!this.enabled || e.pointerType !== 'touch') return;
        const w = d.clientWidth || W.innerWidth;
        if (!this._joy && e.clientX < w * this.leftFraction) {
          this._joy = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
          this.el.style.left = e.clientX + 'px'; this.el.style.top = e.clientY + 'px';
          this.el.classList.add('on'); this.hint.classList.add('hide');
          this._setKnob(0, 0);
        } else {
          this._looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }
        try { d.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        this.onUserInput('touch');
        e.preventDefault();
      };
      this._pm = (e) => {
        if (e.pointerType !== 'touch') return;
        if (this._joy && e.pointerId === this._joy.id) {
          let dx = e.clientX - this._joy.x0, dy = e.clientY - this._joy.y0;
          const L = Math.hypot(dx, dy), R = this.radius;
          if (L > R) { dx *= R / L; dy *= R / L; }
          this._setKnob(dx, dy);
          const m = Math.min(1, L / R);
          if (m < this.deadzone) { this.vec.x = this.vec.y = 0; }
          else {
            const k = Math.pow((m - this.deadzone) / (1 - this.deadzone), 1.35) / Math.max(1e-6, m);   // smooth response curve
            this.vec.x = (dx / R) * k; this.vec.y = (-dy / R) * k;
          }
          e.preventDefault();
          return;
        }
        const p = this._looks.get(e.pointerId);
        if (p) {
          const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
          const k = 0.0052 * this.sensitivity;
          this.lookX += dx * k; this.lookY += dy * k;   // swipe = grab the scene (same as mouse drag)
          e.preventDefault();
        }
      };
      this._pu = (e) => {
        if (this._joy && e.pointerId === this._joy.id) {
          this._joy = null; this.vec.x = this.vec.y = 0; this.el.classList.remove('on');
        }
        this._looks.delete(e.pointerId);
      };
      d.addEventListener('pointerdown', this._pd, { passive: false });
      d.addEventListener('pointermove', this._pm, { passive: false });
      d.addEventListener('pointerup', this._pu); d.addEventListener('pointercancel', this._pu); d.addEventListener('lostpointercapture', this._pu);
      this._tm = (e) => { if (e.target === d) e.preventDefault(); };          // no page scroll / pinch zoom on the canvas
      document.addEventListener('touchmove', this._tm, { passive: false });
    }

    _setKnob(dx, dy) { this.knob.style.transform = `translate(${dx}px,${dy}px)`; }

    moveIntent(out) { out.fwd = this.vec.y; out.right = this.vec.x; return out; }
    consumeLook(out) { out.yaw = this.lookX; out.pitch = this.lookY; this.lookX = this.lookY = 0; return out; }
    get active() { return !!this._joy || this._looks.size > 0; }
  }

  NS.MobileControls = MobileControls;
})(window);
