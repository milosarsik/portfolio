import { particleShades, randomSequence } from './particle-field.js';

const clusters = [
  { x: .045, y: .37, angle: -.74, spread: .32, pace: .099 },
  { x: .955, y: .60, angle: .57, spread: .34, pace: -.072 },
  { x: .845, y: .985, angle: -.27, spread: .27, pace: .065 },
];

function makeParticles() {
  const random = randomSequence(0x4d415f72);
  const turn = 2 * Math.PI;
  return Array.from({ length: 1080 }, (_, index) => {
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
      shade: color < .18 ? 0 : color < .53 ? 1 : color < .85 ? 2 : 3,
      radius: .42 + random() ** 2 * 1.29,
      strength: .30 + random() * .55,
    };
  });
}

function mount(canvas) {
  const context = canvas.getContext('2d', { alpha: true });
  if (!context) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const intro = document.querySelector('[data-logo-intro]');
  const points = makeParticles();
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

  function draw() {
    const scale = Math.min(width * 1.5, height);
    const count = Math.min(points.length, Math.max(330, Math.round(width * height / 1270)));
    const poses = clusters.map((cluster, index) => {
      const angle = cluster.angle + Math.sin(time * cluster.pace * 2 + index) * .19;
      const tilt = .74 + Math.sin(time * cluster.pace + index) * .31;
      return {
        x: width * cluster.x,
        y: height * cluster.y,
        scale: scale * cluster.spread,
        sin: Math.sin(angle),
        cos: Math.cos(angle),
        tiltSin: Math.sin(tilt),
        tiltCos: Math.cos(tilt),
        wave: time * cluster.pace,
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
      const fade = .135 + edge ** 1.9 * .74;
      const opacity = Math.max(.012, point.strength * fade * (pose ? .85 + depth * .19 : .58) * (1 + pulse * .12));
      const radius = point.radius * (width < 540 ? .85 : 1) * (1 + depth * .21);

      if (point.shade === 3) {
        mark(x, y, radius + .72, particleShades[2], opacity * .58);
        mark(x, y, radius, particleShades[3], Math.min(.94, opacity * 1.39));
      } else {
        mark(x, y, radius, particleShades[point.shade], opacity * (point.shade === 2 ? 1.1 : .71));
      }
    }
    context.globalAlpha = 1;
  }

  function frame(now) {
    requestedFrame = 0;
    if (document.hidden || intro?.open) return;
    if (!measured) resize();
    if (!width || !height) return;

    if (!reduced.matches && lastFrame !== undefined) time += Math.min(.05, (now - lastFrame) / 1000);
    lastFrame = now;
    draw();

    if (!reduced.matches && now < activeUntil) requestedFrame = window.requestAnimationFrame(frame);
    else lastFrame = undefined;
  }

  function wake(duration = 3900) {
    if (document.hidden || intro?.open) return;
    if (!reduced.matches) activeUntil = Math.max(activeUntil, performance.now() + duration);
    if (!requestedFrame) requestedFrame = window.requestAnimationFrame(frame);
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
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (requestedFrame) window.cancelAnimationFrame(requestedFrame);
      requestedFrame = 0;
      activeUntil = 0;
      lastFrame = undefined;
    } else {
      wake(2400);
    }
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
