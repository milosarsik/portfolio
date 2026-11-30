import { particleShades, randomSequence, readLogoMask } from './particle-field.js';

const figures = [...document.querySelectorAll('[data-career-emblem]')];
if (figures.length) mountCareerParticles(figures);

async function makeEmblem(source) {
  const { pixels, opaque, width, height } = await readLogoMask(source);
  const lightness = (index) => {
    const offset = index * 4;
    return pixels[offset] * .2126 + pixels[offset + 1] * .7152 + pixels[offset + 2] * .0722;
  };
  let left = width;
  let right = 0;
  let top = height;
  let bottom = 0;
  let darkest = 255;
  let lightest = 0;
  for (const pixel of opaque) {
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    const luminance = lightness(pixel);
    darkest = Math.min(darkest, luminance);
    lightest = Math.max(lightest, luminance);
  }

  const emblemWidth = right - left + 1;
  const emblemHeight = bottom - top + 1;
  const threshold = darkest + (lightest - darkest) * .61;
  const hasTones = lightest - darkest > 78;
  const random = randomSequence(0x91c65ada);
  const count = Math.min(1280, opaque.length);
  const points = Array.from({ length: count }, (_, index) => {
    const choice = index + Math.floor(random() * (opaque.length - index));
    const pixel = opaque[choice];
    opaque[choice] = opaque[index];
    const angle = random() * Math.PI * 2;
    const distance = 8 + random() * 45;
    const shade = random();
    const highlight = hasTones && lightness(pixel) >= threshold;
    const accent = shade < .16 ? 0 : shade < .83 ? 1 : 3;
    const brightness = shade < .72 ? 3 : 2;
    return {
      x: (pixel % width - left + random()) / emblemWidth - .5,
      y: (Math.floor(pixel / width) - top + random()) / emblemHeight - .5,
      offsetX: Math.cos(angle) * distance,
      offsetY: Math.sin(angle) * distance,
      radius: .4 + random() ** 1.6 * .82,
      shade: highlight ? brightness : accent,
    };
  });
  return { aspect: emblemWidth / emblemHeight, points };
}

function drawEmblem(entry, progress) {
  const { context, figure, artwork, width, height } = entry;
  const fitWidth = Math.min(width * .9, height * .72 * artwork.aspect);
  const fitHeight = fitWidth / artwork.aspect;
  const scale = Math.max(.56, Math.min(1.12, width / 195));
  const spread = (1 - progress) ** 2 * scale;
  context.clearRect(0, 0, width, height);

  for (const { x, y, offsetX, offsetY, radius, shade } of artwork.points) {
    const px = width * .5 + x * fitWidth + offsetX * spread;
    const py = height * .5 + y * fitHeight + offsetY * spread;
    context.fillStyle = particleShades[shade];
    context.globalAlpha = .37 + progress * .58;
    context.beginPath();
    context.arc(px, py, radius * scale, 0, Math.PI * 2);
    context.fill();
  }

  context.globalAlpha = 1;
  figure.toggleAttribute('data-emblem-drawn', true);
}

function mountCareerParticles(elements) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const intro = document.querySelector('[data-logo-intro]');
  const assets = new Map();
  const entries = new Map(elements.map((figure) => [figure, {
    figure,
    canvas: figure.querySelector('canvas'),
    source: figure.querySelector('img').src,
    visible: false,
    finished: false,
    redraw: true,
  }]));
  let frame = 0;

  function load(entry) {
    if (entry.loading) return;
    entry.loading = true;
    if (!assets.has(entry.source)) assets.set(entry.source, makeEmblem(entry.source));
    assets.get(entry.source).then((artwork) => {
      const context = entry.canvas.getContext('2d');
      if (!context) return;
      entry.context = context;
      entry.artwork = artwork;
      schedule();
    }).catch(() => {
      // The original mark remains available when it cannot be sampled.
    });
  }

  function draw(now) {
    frame = 0;
    if (document.hidden || intro?.open) return;
    let stillMoving = false;

    for (const entry of entries.values()) {
      if (!entry.visible || !entry.artwork || (entry.finished && !entry.redraw)) continue;
      if (entry.redraw) {
        const width = entry.figure.clientWidth;
        const height = entry.figure.clientHeight;
        if (!width || !height) continue;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
        entry.width = width;
        entry.height = height;
        entry.canvas.width = Math.round(width * dpr);
        entry.canvas.height = Math.round(height * dpr);
        entry.context.setTransform(dpr, 0, 0, dpr, 0, 0);
        entry.redraw = false;
      }

      entry.start ??= now;
      const progress = reducedMotion.matches || entry.finished ? 1 : Math.min(1, (now - entry.start) / 860);
      drawEmblem(entry, progress);
      entry.finished = progress === 1;
      stillMoving ||= !entry.finished;
    }

    if (stillMoving) schedule();
  }

  function schedule() {
    if (!frame && !document.hidden && !intro?.open) frame = window.requestAnimationFrame(draw);
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((intersections) => {
      for (const { target, isIntersecting } of intersections) {
        const entry = entries.get(target);
        entry.visible = isIntersecting;
        if (isIntersecting) load(entry);
      }
      schedule();
    }, { rootMargin: '45px 0px' });
    elements.forEach((element) => observer.observe(element));
  } else {
    entries.forEach((entry) => {
      entry.visible = true;
      load(entry);
    });
  }

  function updateSize(figure) {
    entries.get(figure).redraw = true;
    schedule();
  }

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver((changes) => changes.forEach(({ target }) => updateSize(target)));
    elements.forEach((element) => observer.observe(element));
  } else {
    window.addEventListener('resize', () => elements.forEach(updateSize));
  }
  document.addEventListener('visibilitychange', schedule);
  reducedMotion.addEventListener('change', schedule);
  intro?.addEventListener('close', schedule);
}
