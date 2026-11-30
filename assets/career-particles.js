import { particleShades, randomSequence, readLogoMask } from './particle-field.js';

const smooth = (value) => value * value * (3 - 2 * value);
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const luminance = (pixels, offset) =>
  pixels[offset] * .2126 + pixels[offset + 1] * .7152 + pixels[offset + 2] * .0722;
const figures = [...document.querySelectorAll('[data-career-emblem]')];
if (figures.length) mountCareerParticles(figures);

function makeUnderlay(pixels, width, bounds, kind) {
  const { left, top, emblemWidth, emblemHeight } = bounds;
  const canvas = document.createElement('canvas');
  canvas.width = emblemWidth;
  canvas.height = emblemHeight;
  const context = canvas.getContext('2d');
  if (!context) return null;

  const raster = context.createImageData(emblemWidth, emblemHeight);
  const ink = kind === 'shield' ? [13, 52, 142] : [17, 52, 131];
  const cobalt = [6, 47, 188];
  for (let y = 0; y < emblemHeight; y += 1) {
    for (let x = 0; x < emblemWidth; x += 1) {
      const source = ((top + y) * width + left + x) * 4;
      const destination = (y * emblemWidth + x) * 4;
      const alpha = pixels[source + 3];
      if (!alpha) continue;

      if (kind === 'shield') {
        const detail = smooth(clamp((luminance(pixels, source) - 105) / 68, 0, 1));
        for (let channel = 0; channel < 3; channel += 1) {
          raster.data[destination + channel] = ink[channel] + (255 - ink[channel]) * detail;
        }
      } else {
        const tone = pixels[source + 2] < 68 ? ink : cobalt;
        raster.data.set(tone, destination);
      }
      raster.data[destination + 3] = alpha;
    }
  }
  context.putImageData(raster, 0, 0);
  return canvas;
}

async function makeEmblem(source, kind) {
  const { pixels, opaque, width, height } = await readLogoMask(source);
  const random = randomSequence(0x91c65ada);
  const shades = particleShades.map((color) => ({ color, points: [] }));
  const light = [];
  const base = [];
  let left = width;
  let right = 0;
  let top = height;
  let bottom = 0;

  for (const pixel of opaque) {
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    const color = pixel * 4;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    const highContrast = kind === 'shield' && luminance(pixels, color) >= 155;
    if (highContrast) light.push(pixel);
    else base.push(pixel);
  }

  const emblemWidth = right - left + 1;
  const emblemHeight = bottom - top + 1;

  function sample(candidates, targetCount, highlight = false) {
    const count = Math.min(targetCount, candidates.length);
    if (!count) return;
    const stride = candidates.length / count;
    for (let index = 0; index < count; index += 1) {
      const pixel = candidates[Math.floor((index + random()) * stride)];
      const angle = random() * Math.PI * 2;
      const distance = 14 + random() * 51;
      const ink = random();
      let shade = ink < .22 ? 0 : ink < .9 ? 1 : 2;
      if (kind === 'shield') shade = highlight ? (ink < .93 ? 3 : 2) : (ink < .8 ? 0 : 1);
      if (kind === 'wordmark') shade = pixels[pixel * 4 + 2] < 68 ? 0 : 1;

      shades[shade].points.push({
        x: (pixel % width - left + random()) / emblemWidth - .5,
        y: (Math.floor(pixel / width) - top + random()) / emblemHeight - .5,
        offsetX: Math.cos(angle) * distance,
        offsetY: Math.sin(angle) * distance,
        radius: .44 + random() ** 1.65 * .72,
      });
    }
  }

  sample(base, kind === 'shield' ? 2400 : kind === 'wordmark' ? 2300 : 1580);
  sample(light, 1040, true);
  return {
    aspect: emblemWidth / emblemHeight,
    shades: shades.filter(({ points }) => points.length),
    underlay: kind === 'shield' || kind === 'wordmark'
      ? makeUnderlay(pixels, width, { left, top, emblemWidth, emblemHeight }, kind)
      : null,
  };
}

function drawEmblem(entry, spread, jiggle) {
  const { context, artwork, kind, width, height } = entry;
  const fitWidth = Math.min(width * (kind === 'wordmark' ? .96 : .9),
    height * (kind === 'shield' ? .88 : .74) * artwork.aspect);
  const fitHeight = fitWidth / artwork.aspect;
  const dotScale = clamp(width / 185, .63, 1.12);
  const offset = spread * clamp(height / 116, .37, 1.1);
  context.clearRect(0, 0, width, height);
  const settled = artwork.underlay ? 1 - smooth(clamp(spread / .55, 0, 1)) : 0;
  if (settled > 0) {
    context.globalAlpha = settled * (kind === 'shield' ? .56 : .68);
    context.drawImage(artwork.underlay,
      (width - fitWidth) * .5 + jiggle * .28,
      (height - fitHeight) * .5 + jiggle * .4,
      fitWidth, fitHeight);
  }
  context.globalAlpha = .99 - spread * .46 - settled * .33;

  for (const { color, points } of artwork.shades) {
    context.fillStyle = color;
    context.beginPath();
    for (const { x, y, offsetX, offsetY, radius } of points) {
      const px = width * .5 + x * fitWidth + offsetX * (offset + jiggle / 54);
      const py = height * .5 + y * fitHeight + offsetY * (offset + jiggle / 40);
      const size = radius * dotScale;
      context.moveTo(px + size, py);
      context.arc(px, py, size, 0, Math.PI * 2);
    }
    context.fill();
  }

  context.globalAlpha = 1;
}

function advanceBurst(entry, now) {
  const elapsed = now - entry.burst.start;
  if (elapsed < 185) {
    return entry.burst.from + (1 - entry.burst.from) * smooth(clamp(elapsed / 185, 0, 1));
  }
  if (elapsed < 245) return 1;
  if (elapsed < 875) return 1 - smooth((elapsed - 245) / 630);
  entry.burst = null;
  return 0;
}

function mountCareerParticles(elements) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const intro = document.querySelector('[data-logo-intro]');
  const assets = new Map();
  const entries = new Map(elements.map((figure) => [figure, {
    figure,
    canvas: figure.querySelector('canvas'),
    button: figure.querySelector('[data-emblem-trigger]'),
    source: figure.querySelector('img').src,
    kind: figure.dataset.emblemKind,
    visible: false,
    redraw: true,
    spread: 0,
    jiggle: 0,
  }]));
  let frame = 0;
  let previousScroll = window.scrollY;
  let pulseStart = 0;
  let pulseStrength = 0;

  function load(entry) {
    if (entry.loading || reducedMotion.matches) return;
    entry.loading = true;
    if (!assets.has(entry.source)) assets.set(entry.source, makeEmblem(entry.source, entry.kind));
    assets.get(entry.source).then((artwork) => {
      const context = entry.canvas.getContext('2d');
      if (!context) return;
      entry.context = context;
      entry.artwork = artwork;
      schedule();
    }).catch(() => {
      // Keep the original logo available if the canvas cannot be drawn.
    });
  }

  function draw(now) {
    frame = 0;
    if (document.hidden || intro?.open || reducedMotion.matches) return;

    const pulse = clamp((now - pulseStart) / 250, 0, 1);
    const jiggle = pulseStrength * (1 - pulse) ** 2 * Math.cos(pulse * Math.PI * 3);
    let stillMoving = false;

    for (const entry of entries.values()) {
      if (!entry.visible || !entry.artwork) continue;
      const resized = entry.redraw;
      if (resized) {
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

      entry.arrival ??= now;
      const arrival = clamp((now - entry.arrival) / 700, 0, 1);
      const spread = entry.burst ? advanceBurst(entry, now) : .72 * (1 - smooth(arrival));
      if (resized || spread !== entry.spread || jiggle !== entry.jiggle) {
        drawEmblem(entry, spread, jiggle);
        entry.spread = spread;
        entry.jiggle = jiggle;
      }

      if (!entry.figure.hasAttribute('data-emblem-drawn')) {
        entry.figure.setAttribute('data-emblem-drawn', '');
        entry.button.hidden = false;
      }
      stillMoving ||= arrival < 1 || !!entry.burst || (pulse < 1 && pulseStrength !== 0);
    }

    if (stillMoving) schedule();
  }

  function schedule() {
    if (!frame && !document.hidden && !intro?.open && !reducedMotion.matches) {
      frame = window.requestAnimationFrame(draw);
    }
  }

  function onScroll() {
    const scroll = window.scrollY;
    const movement = scroll - previousScroll;
    previousScroll = scroll;
    if (!movement || reducedMotion.matches || ![...entries.values()].some((entry) => entry.visible && entry.artwork)) return;
    pulseStart = performance.now();
    pulseStrength = clamp(movement * .065, -2.65, 2.65);
    schedule();
  }

  for (const entry of entries.values()) {
    entry.button.addEventListener('click', () => {
      if (reducedMotion.matches || !entry.artwork) return;
      entry.burst = { start: performance.now(), from: entry.spread };
      schedule();
    });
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

  function updateMotion() {
    if (reducedMotion.matches && frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
    for (const entry of entries.values()) {
      if (reducedMotion.matches) {
        entry.figure.removeAttribute('data-emblem-drawn');
        entry.button.hidden = true;
        entry.arrival = 0;
        entry.burst = null;
        entry.redraw = true;
      } else if (entry.visible) {
        load(entry);
      }
    }
    schedule();
  }

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver((changes) => changes.forEach(({ target }) => updateSize(target)));
    elements.forEach((element) => observer.observe(element));
  } else {
    window.addEventListener('resize', () => elements.forEach(updateSize), { passive: true });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', schedule);
  reducedMotion.addEventListener('change', updateMotion);
  intro?.addEventListener('close', schedule);
}
