/*!
 * TrungDaoVoiceReview — plays pre-recorded review clips (embedded MP3 data URLs) along the auto tour.
 * Reusable for any unit: give it the engine, a clip table and a map viewpointId -> clipKey.
 *
 * The tour keeps moving while a clip plays (the client wants continuous motion). When the next mapped
 * viewpoint is reached before the current clip ends, its clip is queued and the tour eases to `catchUp`
 * speed until the queue drains, so the voice never lags more than one room behind the camera.
 *
 *   const vr = TrungDaoVoiceReview.create({ engine: walk, clips: REVIEW_AUDIO_DATA, meta: REVIEW_AUDIO_META,
 *     map: { entry: 'foyer', kitchen: 'kitchen', ... }, rate: 1.25 });
 *   vr.setEnabled(false)   // mute (stops the current clip)
 */
(function (W) {
  'use strict';
  function create(o) {
    const engine = o.engine, clips = o.clips || {}, map = o.map || {}, rate = o.rate || 1.25, catchUp = o.catchUp || 0.6;
    const audio = new Audio(); audio.preload = 'auto';
    let enabled = o.enabled !== false, current = null, queue = [], slowed = false, paused = false;
    const played = new Set();

    function setSlow(on) {
      if (on === slowed) return; slowed = on;
      try { on ? engine.slowDown(catchUp) : engine.resetSpeed(); } catch (e) { /* engine without speed control */ }
    }
    function playKey(key) {
      const src = clips[key]; if (!src) return next();
      current = key; played.add(key);
      audio.src = src; audio.playbackRate = rate;
      const p = audio.play(); if (p && p.catch) p.catch(() => { current = null; next(); });
    }
    function next() {
      current = null;
      if (!enabled || paused) return;
      if (queue.length) { playKey(queue.shift()); setSlow(queue.length > 0); } else setSlow(false);
    }
    audio.addEventListener('ended', next);
    audio.addEventListener('error', next);

    function stopAll() { queue = []; current = null; try { audio.pause(); } catch (e) {} setSlow(false); }

    engine.on('onTourStart', (e) => {
      played.clear(); stopAll(); paused = false;
      // Start the first clip inside the click gesture that started the tour: this also unlocks the
      // audio element for the rest of the tour (mobile Safari / Chrome autoplay rules).
      const cur = engine.tour && engine.tour.current, first = cur && map[cur.id];
      if (enabled && first) playKey(first);
    });
    engine.on('onWaypointReached', (e) => {
      const key = e.viewpoint && map[e.viewpoint.id];
      if (!enabled || !key || played.has(key) || queue.includes(key) || current === key) return;
      if (current) { queue.push(key); setSlow(true); } else playKey(key);
    });
    engine.on('onTourPause', () => { paused = true; try { audio.pause(); } catch (e) {} });
    engine.on('onTourResume', () => { paused = false; if (current && enabled) { const p = audio.play(); if (p && p.catch) p.catch(() => {}); } else next(); });
    engine.on('onTourStop', stopAll);
    engine.on('onTourComplete', () => setSlow(false));     // let the closing clip finish

    return {
      get enabled() { return enabled; },
      get playing() { return current; },
      setEnabled(on) { enabled = !!on; if (!enabled) stopAll(); },
      stop: stopAll,
      audio,
    };
  }
  W.TrungDaoVoiceReview = { create };
})(window);
