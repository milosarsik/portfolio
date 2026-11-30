import { particleShades, randomSequence, readLogoMask } from './particle-field.js';

const smooth = (value) => value * value * (3 - 2 * value);
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const assemblyThreshold = .42;
const assemblyDuration = 1600;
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

function drawEmblem(entry, spread, jiggle, hover, now) {
  const { context, artwork, kind, width, height, outset, reach, burst } = entry;
  const fitWidth = Math.min(width * (kind === 'wordmark' ? .96 : .9),
    height * (kind === 'shield' ? .88 : .74) * artwork.aspect);
  const fitHeight = fitWidth / artwork.aspect;
  const dotScale = clamp(width / 185, .63, 1.12);
  const burstAmount = burst?.amount ?? 0;
  const dispersion = Math.max(spread, burstAmount);
  const offset = spread * (1 - burstAmount) * clamp(height / 116, .37, 1.1);
  const strength = (hover?.strength ?? 0) * (1 - dispersion);
  const pointerX = (hover?.x ?? .5) * width;
  const pointerY = (hover?.y ?? .5) * height;
  const fieldRadius = clamp(Math.min(width, height) * .76, 32, 105);
  const radiusSquared = fieldRadius ** 2;
  const waveX = strength ? Math.sin(now * .012) : 0;
  const waveY = strength ? Math.cos(now * .015) : 0;
  const driftX = strength * (1.9 * waveX + (pointerX / width - .5) * 3.5);
  const driftY = strength * (1.15 * waveY + (pointerY / height - .5) * 2.75);
  context.clearRect(-outset, -outset, width + 2 * outset, height + 2 * outset);
  const settled = artwork.underlay ? 1 - smooth(clamp(dispersion / .55, 0, 1)) : 0;
  if (settled > 0) {
    context.globalAlpha = settled * (kind === 'shield' ? .56 : .68);
    context.drawImage(artwork.underlay,
      (width - fitWidth) * .5 + jiggle * .28 + driftX,
      (height - fitHeight) * .5 + jiggle * .4 + driftY,
      fitWidth, fitHeight);
  }
  context.globalAlpha = .99 - dispersion * .28 - settled * .33;

  for (const [shadeIndex, { color, points }] of artwork.shades.entries()) {
    const flights = burst?.flights[shadeIndex];
    context.fillStyle = color;
    context.beginPath();
    for (let index = 0; index < points.length; index += 1) {
      const { x, y, offsetX, offsetY, radius } = points[index];
      let px = width * .5 + x * fitWidth + offsetX * (offset + jiggle / 54);
      let py = height * .5 + y * fitHeight + offsetY * (offset + jiggle / 40);
      if (flights) {
        const flight = flights[index];
        const bend = flight.bend * burst.curve;
        px += (flight.x * burstAmount - flight.y * bend + flight.fromX * burst.carry) * reach;
        py += (flight.y * burstAmount + flight.x * bend + flight.fromY * burst.carry) * reach;
      }
      if (strength) {
        const dx = px - pointerX;
        const dy = py - pointerY;
        const proximity = Math.max(0, 1 - (dx * dx + dy * dy) / radiusSquared);
        const push = strength * proximity ** 2;
        px += driftX + push * (dx * (.31 + waveX * .09) + offsetY * waveY * .055);
        py += driftY + push * (dy * (.31 + waveY * .09) - offsetX * waveX * .055);
      }
      const size = radius * dotScale;
      context.moveTo(px + size, py);
      context.arc(px, py, size, 0, Math.PI * 2);
    }
    context.fill();
  }

  context.globalAlpha = 1;
}

function advanceHover(entry, now) {
  const hover = entry.hover;
  if (!hover) return null;

  const elapsed = Math.max(1, now - hover.time);
  const blend = 1 - Math.exp(-elapsed / 86);
  hover.time = now;
  hover.x += (hover.targetX - hover.x) * blend;
  hover.y += (hover.targetY - hover.y) * blend;
  hover.strength += (Number(hover.inside) - hover.strength) * blend;
  if (!hover.inside && hover.strength < .014) {
    entry.hover = null;
    return null;
  }
  return hover;
}

function startBurst(entry, now) {
  const previous = entry.burst;
  const flights = entry.artwork.shades.map(({ points }, shadeIndex) => points.map((_, index) => {
    const angle = Math.random() * Math.PI * 2;
    const distance = .24 + Math.sqrt(Math.random()) * .76;
    const bend = Math.random() * 2 - 1;
    const prior = previous?.flights[shadeIndex][index];
    let fromX = 0;
    let fromY = 0;
    if (prior) {
      const turn = prior.bend * previous.curve;
      fromX = prior.x * previous.amount - prior.y * turn + prior.fromX * previous.carry;
      fromY = prior.y * previous.amount + prior.x * turn + prior.fromY * previous.carry;
    }
    return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, bend, fromX, fromY };
  }));
  entry.burst = { start: now, flights, amount: 0, curve: 0, carry: 1 };
}

function advanceBurst(entry, now) {
  const burst = entry.burst;
  if (!burst) return;

  const elapsed = now - burst.start;
  const outwardDuration = 360;
  const totalDuration = 1380;
  if (elapsed >= totalDuration) {
    entry.burst = null;
    return;
  }

  if (elapsed < outwardDuration) {
    burst.carry = (1 - elapsed / outwardDuration) ** 3;
    burst.amount = 1 - burst.carry;
    burst.curve = .65 * burst.amount * burst.carry;
  } else {
    burst.carry = 0;
    burst.amount = 1 - smooth((elapsed - outwardDuration) / (totalDuration - outwardDuration));
    burst.curve = -.95 * burst.amount * (1 - burst.amount);
  }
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
        const reach = clamp(width * .69, 92, 174);
        const outset = Math.ceil(reach + 36);
        entry.width = width;
        entry.height = height;
        entry.reach = reach;
        entry.outset = outset;
        entry.canvas.style.setProperty('--emblem-outset', `${outset}px`);
        entry.canvas.width = Math.ceil((width + 2 * outset) * dpr);
        entry.canvas.height = Math.ceil((height + 2 * outset) * dpr);
        entry.context.setTransform(dpr, 0, 0, dpr, outset * dpr, outset * dpr);
        entry.redraw = false;
      }

      if (entry.readyToAssemble) entry.arrival ??= now;
      const arrival = entry.arrival === undefined ? 0 : clamp((now - entry.arrival) / assemblyDuration, 0, 1);
      const spread = .9 * (1 - smooth(arrival));
      const burstDrawn = !!entry.burst;
      advanceBurst(entry, now);
      const hover = advanceHover(entry, now);
      if (resized || burstDrawn || spread !== entry.spread || jiggle !== entry.jiggle || hover || entry.hoverDrawn) {
        drawEmblem(entry, spread, jiggle, hover, now);
        entry.spread = spread;
        entry.jiggle = jiggle;
        entry.hoverDrawn = !!hover;
      }

      if (!entry.figure.hasAttribute('data-emblem-drawn')) {
        entry.figure.setAttribute('data-emblem-drawn', '');
        entry.button.hidden = false;
      }
      stillMoving ||= (entry.arrival !== undefined && arrival < 1)
        || !!entry.burst || !!hover || (pulse < 1 && pulseStrength !== 0);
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
    function hoverAt(event) {
      if (event.pointerType === 'touch' || reducedMotion.matches || !entry.visible || !entry.artwork) return;
      const bounds = entry.figure.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
      const y = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
      entry.hover ??= { x, y, strength: 0, time: performance.now() };
      Object.assign(entry.hover, { targetX: x, targetY: y, inside: true });
      schedule();
    }

    function endHover(event) {
      if (event.pointerType === 'touch' || !entry.hover) return;
      entry.hover.inside = false;
      schedule();
    }

    entry.button.addEventListener('pointerenter', hoverAt, { passive: true });
    entry.button.addEventListener('pointermove', hoverAt, { passive: true });
    entry.button.addEventListener('pointerleave', endHover, { passive: true });
    entry.button.addEventListener('pointercancel', endHover, { passive: true });
    entry.button.addEventListener('click', () => {
      if (reducedMotion.matches || !entry.artwork) return;
      const now = performance.now();
      entry.arrival ??= now;
      startBurst(entry, now);
      schedule();
    });
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((intersections) => {
      for (const { target, isIntersecting, intersectionRatio } of intersections) {
        const entry = entries.get(target);
        entry.visible = isIntersecting;
        entry.readyToAssemble = isIntersecting && intersectionRatio >= assemblyThreshold;
        if (isIntersecting) load(entry);
        else entry.hover = null;
      }
      schedule();
    }, { threshold: [0, assemblyThreshold] });
    elements.forEach((element) => observer.observe(element));
  } else {
    entries.forEach((entry) => {
      entry.visible = true;
      entry.readyToAssemble = true;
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
        entry.arrival = undefined;
        entry.burst = null;
        entry.hover = null;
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
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      entries.forEach((entry) => { entry.hover = null; });
    }
    schedule();
  });
  reducedMotion.addEventListener('change', updateMotion);
  intro?.addEventListener('close', schedule);
}
