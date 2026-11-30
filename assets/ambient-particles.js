import { particleShades, randomSequence } from './particle-field.js';

const clusters = [
  { x: .045, y: .34, angle: -.74, spread: .36, pace: .112 },
  { x: .955, y: .60, angle: .57, spread: .38, pace: -.089 },
  { x: .875, y: .99, angle: -.27, spread: .29, pace: .078 },
];

function makeParticles() {
  const random = randomSequence(0x4d415f72);
  const turn = 2 * Math.PI;
  return Array.from({ length: 1260 }, (_, index) => {
    const band = index % 13 === 0 ? -1 : index % clusters.length;
    const angle = random() * turn;
    const tube = random() * turn;
    const breadth = .19 + .07 * Math.sin(angle * 3);
    const orbit = .72 + breadth * Math.cos(tube);
    const color = random();
    return {
      band,
      phase: random() * turn,
      x: band < 0 ? random() : orbit * Math.cos(angle),
      y: band < 0 ? random() : orbit * Math.sin(angle) * .85,
      z: breadth * Math.sin(tube) + .24 * Math.sin(angle * 2),
      shade: color < .13 ? 0 : color < .50 ? 1 : color < .79 ? 2 : 3,
      radius: .58 + random() ** 2 * 1.65,
      strength: .36 + random() * .58,
    };
  });
}

function makeHeroParticles() {
  const random = randomSequence(0x43415343);
  return Array.from({ length: 490 }, () => ({
    along: random(),
    depth: random() + random() - 1,
    phase: random() * Math.PI * 2,
    radius: .36 + random() ** 1.55 * 1.65,
    shade: Math.floor(random() * particleShades.length),
  }));
}

function mount(canvas) {
  const context = canvas.getContext('2d', { alpha: true });
  if (!context) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const intro = document.querySelector('[data-logo-intro]');
  const hero = document.querySelector('[data-particle-hero]');
  const points = makeParticles();
  const heroPoints = makeHeroParticles();
  let width = 0;
  let height = 0;
  let measured = false;
  let requestedFrame = 0;
  let activeUntil = 0;
  let lastFrame;
  let time = 0;
  let pointerX = -1000;
  let pointerY = -1000;

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    measured = true;
    if (!width || !height) return;

    const density = Math.min(window.devicePixelRatio || 1, 1.7, Math.sqrt(3400000 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * density));
    canvas.height = Math.max(1, Math.round(height * density));
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    canvas.dataset.ambientReady = '';
  }

  function mark(x, y, radius, shade, opacity) {
    context.globalAlpha = opacity;
    context.fillStyle = shade;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  function drawHero(bounds) {
    const compact = width < 848;
    const count = compact ? 220 : heroPoints.length;
    const wave = time * .36;
    for (let index = 0; index < count; index += 1) {
      const { along, depth, phase, radius, shade } = heroPoints[index];
      const x = width * ((compact ? .54 : .5) + along * .49) + Math.sin(wave + phase) * 8;
      const curve = Math.sin(along * (Math.PI * 2) + wave) * .15;
      const y = bounds.top + bounds.height * (.73 - along * .43 + curve + depth * .31);
      if (y < 0 || y > height) continue;

      const taper = Math.sin(along * Math.PI) ** .65;
      const opacity = taper * (compact ? .25 : .46) * (.71 + .29 * Math.sin(phase + time * .83));
      if (shade === 3) mark(x, y, radius + .82, particleShades[2], opacity * .58);
      mark(x, y, radius, particleShades[shade], opacity);
    }
  }

  function draw(heroBounds) {
    const scale = Math.min(width * 1.5, height);
    const count = Math.min(points.length, Math.max(400, Math.round(width * height / 1110)));
    const poses = clusters.map((cluster, index) => {
      const wave = time * cluster.pace;
      const angle = cluster.angle + wave * .43 + Math.sin(wave * 1.7 + index) * .24;
      const tilt = .74 + Math.sin(wave + index) * .34;
      return {
        x: width * cluster.x + Math.sin(wave + index) * scale * .035,
        y: height * cluster.y + Math.cos(wave + index) * scale * .027,
        scale: scale * cluster.spread,
        sin: Math.sin(angle),
        cos: Math.cos(angle),
        tiltSin: Math.sin(tilt),
        tiltCos: Math.cos(tilt),
        wave,
      };
    });
    context.clearRect(0, 0, width, height);

    for (let index = 0; index < count; index++) {
      const point = points[index];
      const pose = poses[point.band];
      const pulse = Math.sin(time * .62 + point.phase);
      let x = width * point.x;
      let y = height * point.y;
      let depth = 0;
      if (pose) {
        const driftX = point.x + Math.sin(pose.wave + point.phase) * .074;
        const tiltedY = point.y * pose.tiltCos - point.z * pose.tiltSin;
        const driftY = tiltedY + Math.cos(pose.wave * 1.4 + point.phase) * .065;
        depth = point.y * pose.tiltSin + point.z * pose.tiltCos;
        const perspective = 1 + depth * .26;
        x = pose.x + (driftX * pose.cos - driftY * pose.sin) * pose.scale * perspective;
        y = pose.y + (driftX * pose.sin + driftY * pose.cos) * pose.scale * perspective;
      }

      if (!reduced.matches) {
        const dx = x - pointerX;
        const dy = y - pointerY;
        if (Math.abs(dx) < 98 && Math.abs(dy) < 98) {
          const force = Math.max(0, 1 - Math.hypot(dx, dy) / 98) * .105;
          x += dx * force;
          y += dy * force;
        }
      }
      if (x < 0 || x > width || y < 0 || y > height) continue;

      const edge = Math.min(1, Math.abs(x / width * 2 - 1));
      const fade = .026 + edge ** (width < 540 ? 3 : 2.6) * .97;
      const opacity = Math.min(.9, point.strength * fade * (pose ? .89 + depth * .19 : .49) * (1 + pulse * .12));
      const radius = point.radius * (width < 540 ? .85 : 1) * (1 + depth * .21);

      if (point.shade === 3) {
        mark(x, y, radius + .88, particleShades[2], opacity * .62);
        mark(x, y, radius, particleShades[3], Math.min(.97, opacity * 1.42));
      } else {
        mark(x, y, radius, particleShades[point.shade], opacity * (point.shade === 2 ? 1.08 : .84));
      }
    }
    if (heroBounds?.bottom > 0 && heroBounds.top < height) drawHero(heroBounds);
    context.globalAlpha = 1;
  }

  function frame(now) {
    requestedFrame = 0;
    if (document.hidden || intro?.open) return;
    const resized = !measured;
    if (resized) resize();
    if (!width || !height) return;

    const heroBounds = hero?.getBoundingClientRect();
    const elapsed = lastFrame === undefined ? 0 : now - lastFrame;
    if (resized || lastFrame === undefined || elapsed >= 30) {
      if (!reduced.matches) time += Math.min(.1, elapsed / 1000);
      lastFrame = now;
      draw(heroBounds);
    }

    const heroInView = heroBounds?.bottom > Math.min(210, height * .32) && heroBounds.top < height * .6;
    if (!reduced.matches && (now < activeUntil || heroInView)) requestedFrame = window.requestAnimationFrame(frame);
    else lastFrame = undefined;
  }

  function wake(duration = 3900) {
    if (document.hidden || intro?.open) return;
    if (!reduced.matches) activeUntil = Math.max(activeUntil, performance.now() + duration);
    if (!requestedFrame) requestedFrame = window.requestAnimationFrame(frame);
  }

  function pause() {
    if (requestedFrame) window.cancelAnimationFrame(requestedFrame);
    requestedFrame = 0;
    activeUntil = 0;
    lastFrame = undefined;
  }

  window.addEventListener('scroll', () => {
    if (!reduced.matches) wake();
  }, { passive: true });
  window.addEventListener('pointermove', event => {
    if (reduced.matches || event.pointerType === 'touch') return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    wake(3200);
  }, { passive: true });
  document.addEventListener('pointerleave', () => {
    pointerX = -1000;
    pointerY = -1000;
    if (!reduced.matches) wake(1300);
  });
  window.addEventListener('resize', () => {
    measured = false;
    wake(1500);
  });
  window.addEventListener('pageshow', () => {
    measured = false;
    wake(2400);
  });
  window.addEventListener('pagehide', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else wake(2400);
  });
  reduced.addEventListener('change', () => {
    activeUntil = 0;
    lastFrame = undefined;
    wake(2400);
  });
  intro?.addEventListener('close', () => wake(4800));
  wake(4800);
}

const ambient = document.querySelector('[data-ambient-particles]');
if (ambient) mount(ambient);
