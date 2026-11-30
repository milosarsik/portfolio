(() => {
  'use strict';

  const intro = document.querySelector('[data-logo-intro]');
  const logo = intro?.querySelector('[data-logo-intro-image]');
  const skip = intro?.querySelector('[data-logo-intro-skip]');
  const source = logo?.dataset.revealSrc;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const navigation = window.performance.getEntriesByType('navigation')[0];
  const key = 'milos-arsik.logo-intro.v3';

  if (!intro?.showModal || !source || !skip || reducedMotion.matches
      || window.location.hash || window.scrollY > 0 || navigation?.type === 'back_forward') return;

  try {
    if (window.sessionStorage.getItem(key)) return;
  } catch {
    return;
  }

  let revealTimer;
  let fadeTimer;
  let moveFocus = false;
  let particles;

  function close() {
    if (intro.open) intro.close();
  }

  function dismiss(focusMain = false) {
    moveFocus ||= focusMain;
    if (!intro.open) return;
    if (focusMain || reducedMotion.matches) {
      close();
      return;
    }
    if (intro.hasAttribute('data-exiting')) return;
    intro.setAttribute('data-exiting', '');
    fadeTimer = window.setTimeout(close, 210);
  }

  try {
    intro.showModal();
  } catch {
    return;
  }

  const hardStop = window.setTimeout(close, 4150);

  try {
    window.sessionStorage.setItem(key, 'seen');
  } catch {
    // The current visit can still complete if storage becomes unavailable.
  }

  function onMotionChange(event) {
    if (event.matches) close();
  }

  intro.addEventListener('close', () => {
    window.clearTimeout(hardStop);
    window.clearTimeout(revealTimer);
    window.clearTimeout(fadeTimer);
    window.removeEventListener('pagehide', close);
    reducedMotion.removeEventListener('change', onMotionChange);
    particles?.stop();
    if (moveFocus) document.getElementById('main')?.focus({ preventScroll: true });
  }, { once: true });
  intro.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss(true);
  });
  skip.addEventListener('click', () => dismiss(true));
  window.addEventListener('pagehide', close);
  reducedMotion.addEventListener('change', onMotionChange);

  const reveal = new Image(258, 166);
  reveal.alt = '';
  reveal.addEventListener('load', () => {
    if (!intro.open || intro.hasAttribute('data-exiting')) return;
    logo.replaceWith(reveal);
    particles?.reveal(reveal);
    revealTimer = window.setTimeout(dismiss, 3660);
  }, { once: true });
  reveal.addEventListener('error', () => dismiss(), { once: true });
  reveal.src = source;

  // The supplied reveal remains usable even when no 2D drawing context is available.
  try { particles = startParticles(intro, logo); } catch { /* Keep the SVG reveal. */ }

  function startParticles(dialog, initialMark) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) return;
    canvas.className = 'logo-intro-particles';
    canvas.setAttribute('aria-hidden', 'true');

    const colors = ['32,74,213', '75,138,255', '125,188,255', '250,253,255'];
    const glows = colors.map((color, index) => {
      const sprite = document.createElement('canvas');
      sprite.width = sprite.height = 32;
      const draw = sprite.getContext('2d');
      const light = draw.createRadialGradient(16, 16, 0, 16, 16, 16);
      light.addColorStop(0, `rgba(${color},1)`);
      light.addColorStop(.24, `rgba(${color},.95)`);
      light.addColorStop(.5, `rgba(${index === 3 ? colors[2] : color},.35)`);
      light.addColorStop(1, `rgba(${color},0)`);
      draw.fillStyle = light;
      draw.fillRect(0, 0, 32, 32);
      return sprite;
    });

    const count = window.innerWidth < 640 ? 290 : 510;
    let seed = 0x032bcbe5;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    const dots = Array.from({ length: count }, (_, index) => {
      const lane = index % 3;
      const shine = random();
      return {
        angle: index / count * Math.PI * 6 + lane * .04 + (random() - .5) * .16,
        ring: .85 + lane * .15 + random() * .19,
        source: 1.35 + random() ** .7 * 1.36,
        delay: random() * .24,
        sweep: (random() - .12) * 1.8,
        escape: .24 + random() * 1.08,
        tint: shine < .18 ? 3 : shine < .41 ? 2 : shine < .72 ? 1 : 0,
        radius: 1.6 + random() ** 2 * (shine < .18 ? 4.6 : 2.25),
        opacity: .35 + random() * .46,
      };
    });

    const opened = window.performance.now();
    let revealStart;
    let mark = initialMark;
    let frame = 0;
    let width = 0;
    let height = 0;
    let centerX = 0;
    let centerY = 0;
    let ringSize = 1;

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      const logoBounds = mark.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.75, Math.sqrt(2400000 / (width * height)));
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      centerX = logoBounds.left - bounds.left + logoBounds.width / 2;
      centerY = logoBounds.top - bounds.top + logoBounds.height / 2;
      ringSize = Math.min(logoBounds.width * .76, width * .42, height * .39);
    }

    function eased(value, start, end) {
      const elapsed = Math.max(0, Math.min(1, (value - start) / (end - start)));
      return elapsed * elapsed * (3 - 2 * elapsed);
    }

    function draw(now) {
      if (!dialog.open) return;
      const age = (now - opened) / 1000;
      const drawn = revealStart === undefined ? 0 : Math.max(0, (now - revealStart) / 1000);
      const light = Math.sin(eased(drawn, .45, 1.7) * Math.PI);
      const fade = 1 - eased(drawn, 2.45, 3.48);
      context.clearRect(0, 0, width, height);

      if (fade > 0) {
        context.globalAlpha = light * .18;
        context.drawImage(glows[2], centerX - ringSize, centerY - ringSize, ringSize * 2, ringSize * 2);

        for (const dot of dots) {
          const gather = eased(age, dot.delay, .84 + dot.delay);
          const dispersal = eased(drawn, 1.94 + dot.delay, 3.48 + dot.delay);
          const angle = dot.angle + dot.sweep * (1 - gather) + age * .35 + dispersal * .84;
          const radius = ringSize * dot.ring * (1 + (dot.source - 1) * (1 - gather) + dispersal * dot.escape);
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius * .72 + Math.sin(angle * 3) * ringSize * .035;
          const offsetX = x * .966 - y * .259;
          const offsetY = x * .259 + y * .966;
          const size = dot.radius * (1 + light * .35);
          context.globalAlpha = dot.opacity * (.7 + gather * .3) * fade;
          context.drawImage(glows[dot.tint], centerX + offsetX - size, centerY + offsetY - size, size * 2, size * 2);
        }

        frame = window.requestAnimationFrame(draw);
      }

      context.globalAlpha = 1;
    }

    dialog.prepend(canvas);
    resize();
    window.addEventListener('resize', resize);
    frame = window.requestAnimationFrame(draw);

    return {
      reveal(nextMark) {
        mark = nextMark;
        revealStart = window.performance.now();
        resize();
      },
      stop() {
        window.cancelAnimationFrame(frame);
        window.removeEventListener('resize', resize);
        canvas.remove();
      },
    };
  }
})();
