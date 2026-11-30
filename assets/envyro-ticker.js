(() => {
  'use strict';

  const ticker = document.querySelector('[data-envyro-ticker]');
  const viewport = ticker?.querySelector('[data-ticker-viewport]');
  const track = ticker?.querySelector('[data-ticker-track]');
  const list = track?.querySelector('.envyro-ticker-list');
  const toggle = ticker?.querySelector('[data-ticker-toggle]');
  if (!viewport || !track || !list || !toggle) return;

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const row = ticker.closest('.career-entry');
  const pixelsPerSecond = 32;
  let wantsPlayback = true;
  let inView = !('IntersectionObserver' in window);
  let repeat;
  let distance = 0;
  let position = 0;
  let previousTime;
  let frame = 0;

  function shouldPlay() {
    return wantsPlayback && !motion.matches && inView && !document.hidden && !row?.hidden && distance > 0;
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
    position = (position + elapsed * pixelsPerSecond) % distance;
    viewport.scrollLeft = position;
    frame = window.requestAnimationFrame(advance);
  }

  function syncPlayback() {
    if (!shouldPlay()) stop();
    else if (!frame) {
      position = Math.max(0, viewport.scrollLeft) % distance;
      frame = window.requestAnimationFrame(advance);
    }
  }

  function renderToggle() {
    toggle.hidden = distance <= 0;
    toggle.textContent = wantsPlayback ? 'Pause' : 'Play';
    toggle.setAttribute('aria-label', wantsPlayback ? 'Pause client ticker' : 'Play client ticker');
  }

  function measure() {
    const width = viewport.clientWidth;
    if (!width || row?.hidden) {
      stop();
      return;
    }

    const first = list.getBoundingClientRect();
    if (motion.matches || first.width <= width + 1) {
      if (repeat) {
        const originalPosition = distance > 0 ? viewport.scrollLeft % distance : viewport.scrollLeft;
        repeat.remove();
        repeat = undefined;
        viewport.scrollLeft = Math.max(0, Math.min(first.width - width, originalPosition));
      }
      distance = 0;
    } else {
      if (!repeat) {
        repeat = list.cloneNode(true);
        repeat.setAttribute('aria-hidden', 'true');
        repeat.setAttribute('inert', '');
        track.append(repeat);
      }
      distance = repeat.getBoundingClientRect().left - first.left;
    }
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

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncPlayback();
    }).observe(viewport);
  }
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(list);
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
