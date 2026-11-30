(() => {
  'use strict';

  const ticker = document.querySelector('[data-envyro-ticker]');
  const toggle = ticker?.querySelector('[data-ticker-toggle]');
  if (!toggle) return;

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const row = ticker.closest('.career-entry');
  const lanes = Array.from(ticker.querySelectorAll('[data-ticker-viewport]'), (viewport, index) => {
    const track = viewport.querySelector('[data-ticker-track]');
    return {
      viewport,
      track,
      list: track.querySelector('.envyro-ticker-list'),
      speed: index ? -28 : 31,
      visible: !('IntersectionObserver' in window),
      distance: 0,
      position: 0,
      repeat: null,
    };
  });
  if (!lanes.length) return;

  let wantsPlayback = true;
  let previousTime;
  let frame = 0;

  function canPlay(lane) {
    return lane.visible && lane.distance > 0;
  }

  function shouldPlay() {
    return wantsPlayback && !motion.matches && !document.hidden && !row?.hidden && lanes.some(canPlay);
  }

  function stop() {
    window.cancelAnimationFrame(frame);
    frame = 0;
    previousTime = undefined;
  }

  function advance(now) {
    frame = 0;
    if (!shouldPlay()) {
      previousTime = undefined;
      return;
    }

    const elapsed = previousTime === undefined ? 0 : Math.min(.055, (now - previousTime) / 1000);
    previousTime = now;
    for (const lane of lanes) {
      if (!canPlay(lane)) continue;
      lane.position = (lane.position + elapsed * lane.speed + lane.distance) % lane.distance;
      lane.viewport.scrollLeft = lane.position;
    }
    frame = window.requestAnimationFrame(advance);
  }

  function syncPlayback() {
    if (!shouldPlay()) stop();
    else if (!frame) {
      for (const lane of lanes) {
        if (lane.distance) lane.position = Math.max(0, lane.viewport.scrollLeft) % lane.distance;
      }
      frame = window.requestAnimationFrame(advance);
    }
  }

  function renderToggle() {
    toggle.hidden = !lanes.some(({ distance }) => distance > 0);
    ticker.toggleAttribute('data-ticker-playing', wantsPlayback && !toggle.hidden);
    toggle.textContent = wantsPlayback ? 'Pause' : 'Play';
    toggle.setAttribute('aria-label', wantsPlayback ? 'Pause client ticker' : 'Play client ticker');
  }

  function measureLane(lane) {
    const { viewport, track, list } = lane;
    const width = viewport.clientWidth;
    if (!width || row?.hidden) return;

    const first = list.getBoundingClientRect();
    if (motion.matches || first.width <= width + 1) {
      if (lane.repeat) {
        const position = lane.distance ? viewport.scrollLeft % lane.distance : viewport.scrollLeft;
        lane.repeat.remove();
        lane.repeat = null;
        viewport.scrollLeft = Math.max(0, Math.min(viewport.scrollWidth - width, position));
      }
      lane.distance = 0;
    } else {
      if (!lane.repeat) {
        lane.repeat = list.cloneNode(true);
        lane.repeat.setAttribute('aria-hidden', 'true');
        lane.repeat.setAttribute('inert', '');
        track.append(lane.repeat);
      }
      lane.distance = lane.repeat.getBoundingClientRect().left - first.left;
    }
  }

  function measure() {
    lanes.forEach(measureLane);
    renderToggle();
    syncPlayback();
  }

  function pause() {
    if (!wantsPlayback || motion.matches) return;
    wantsPlayback = false;
    renderToggle();
    syncPlayback();
  }

  toggle.addEventListener('click', () => {
    wantsPlayback = !wantsPlayback;
    renderToggle();
    syncPlayback();
  });

  for (const { viewport, list } of lanes) {
    viewport.addEventListener('focusin', pause);
    viewport.addEventListener('pointerdown', pause, { passive: true });
    viewport.addEventListener('wheel', (event) => {
      if (event.deltaX || event.shiftKey) pause();
    }, { passive: true });
    viewport.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const step = Math.max(48, viewport.clientWidth * .16);

      event.preventDefault();
      pause();
      if (event.key === 'Home') viewport.scrollLeft = 0;
      else if (event.key === 'End') {
        const visibleEnd = viewport.getBoundingClientRect().left + viewport.clientLeft + viewport.clientWidth;
        viewport.scrollLeft = Math.ceil(viewport.scrollLeft + list.getBoundingClientRect().right - visibleEnd);
      } else viewport.scrollLeft += event.key === 'ArrowLeft' ? -step : step;
    });
  }

  if ('IntersectionObserver' in window) {
    for (const lane of lanes) {
      new IntersectionObserver(([entry]) => {
        lane.visible = entry.isIntersecting;
        if (lane.visible && lane.distance) lane.position = lane.viewport.scrollLeft % lane.distance;
        syncPlayback();
      }).observe(lane.viewport);
    }
  }
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(measure);
    for (const { viewport, list } of lanes) {
      observer.observe(viewport);
      observer.observe(list);
    }
  } else {
    window.addEventListener('resize', measure);
    document.fonts?.ready.then(measure);
  }
  if (row && 'MutationObserver' in window) {
    new MutationObserver(measure).observe(row, { attributes: true, attributeFilter: ['hidden'] });
  }

  motion.addEventListener('change', measure);
  document.addEventListener('visibilitychange', syncPlayback);
  window.addEventListener('pageshow', measure);
  window.addEventListener('pagehide', stop);
  measure();
})();
