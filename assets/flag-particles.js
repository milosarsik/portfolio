import { randomSequence, readLogoMask } from './particle-field.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const fullTurn = Math.PI * 2;
const flags = new Map([...document.querySelectorAll('[data-particle-flag]')].map((flag, index) => [flag, {
  phase: index * 1.37,
  visible: false,
  started: false,
  renderer: undefined,
}]));

function sampleSphere(mask, radius) {
  const { pixels, width, height } = mask;
  const columns = Math.max(31, Math.min(47, Math.round(radius * 1.15)));
  const pitch = 2 / columns;
  const random = randomSequence(0x464c4147);
  const points = [];
  // Retain the central emblem's width on the 2:1 flags while leaving the perimeter colors intact.
  const centerScale = width / height > 1.8 ? .66 : 1;

  for (let row = 0; row < columns; row++) {
    for (let column = 0; column < columns; column++) {
      const x = -1 + (column + (row % 2 ? .75 : .25) + (random() - .5) * .18) * pitch;
      const y = -1 + (row + .5 + (random() - .5) * .18) * pitch;
      const squared = x * x + y * y;
      if (squared >= .98) continue;

      const u = .5 + x * (centerScale + (1 - centerScale) * x * x) * .5;
      const v = .5 + y * .5;
      const pixel = (Math.floor(v * height) * width + Math.floor(u * width)) * 4;
      const [red, green, blue] = pixels.subarray(pixel, pixel + 3);
      points.push({
        x, y, z: Math.sqrt(1 - squared),
        color: `rgb(${red} ${green} ${blue})`,
        white: red > 233 && green > 233 && blue > 233,
        size: .87 + random() * .23,
      });
    }
  }

  return { points, dot: pitch * radius * .45 };
}

async function createFlag(flag, phase) {
  const canvas = flag.querySelector('canvas');
  const image = flag.querySelector('img');
  const context = canvas?.getContext('2d', { alpha: true });
  if (!context || !image) return;

  const mask = await readLogoMask(image.currentSrc || image.src);
  let width = 0;
  let height = 0;
  let radius = 0;
  let sphere;

  function resize() {
    const bounds = flag.getBoundingClientRect();
    if (!bounds.width || !bounds.height || (width === bounds.width && height === bounds.height)) return;
    width = bounds.width;
    height = bounds.height;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    radius = Math.min(width, height) * .455;
    sphere = sampleSphere(mask, radius);
  }

  function draw(time, animated) {
    if (!sphere) return;
    const yaw = animated ? Math.sin(time * .73 + phase) * .126 : 0;
    const pitch = animated ? Math.sin(time * .56 + phase * .76) * .087 : 0;
    const scale = radius * (animated ? 1 + Math.sin(time * 1.1 + phase) * .019 : 1);
    const yawCos = Math.cos(yaw);
    const yawSin = Math.sin(yaw);
    const pitchCos = Math.cos(pitch);
    const pitchSin = Math.sin(pitch);

    context.clearRect(0, 0, width, height);
    context.lineWidth = sphere.dot * .23;
    context.strokeStyle = '#9dabca';

    for (const point of sphere.points) {
      const x = point.x * yawCos + point.z * yawSin;
      const turnedDepth = point.z * yawCos - point.x * yawSin;
      const y = point.y * pitchCos - turnedDepth * pitchSin;
      const depth = point.y * pitchSin + turnedDepth * pitchCos;
      if (depth < 0) continue;

      const bulge = .965 + depth * .044;
      context.beginPath();
      context.arc(
        width / 2 + x * scale * bulge,
        height / 2 + y * scale * bulge,
        sphere.dot * point.size * (.82 + depth * .23),
        0,
        fullTurn,
      );
      context.globalAlpha = .72 + depth * .28;
      context.fillStyle = point.color;
      context.fill();
      if (point.white) context.stroke();
    }

    context.globalAlpha = 1;
    if (!('flagDrawn' in flag.dataset)) flag.dataset.flagDrawn = '';
  }

  return { resize, draw };
}

let frame = 0;
let previousTime;
let time = 0;

function canMove() {
  if (document.hidden || reducedMotion.matches) return false;
  for (const flag of flags.values()) {
    if (flag.visible && flag.renderer) return true;
  }
  return false;
}

function stop() {
  window.cancelAnimationFrame(frame);
  frame = 0;
  previousTime = undefined;
}

function animate(now) {
  frame = 0;
  if (!canMove()) {
    stop();
    return;
  }

  const elapsed = previousTime === undefined ? 0 : now - previousTime;
  if (previousTime === undefined || elapsed >= 36) {
    time += Math.min(.1, elapsed / 1000);
    previousTime = now;
    for (const flag of flags.values()) {
      if (flag.visible) flag.renderer?.draw(time, true);
    }
  }

  frame = window.requestAnimationFrame(animate);
}

function sync() {
  if (!canMove()) stop();
  else if (!frame) frame = window.requestAnimationFrame(animate);
}

function refresh(flag) {
  const state = flags.get(flag);
  if (!state.visible || document.hidden || !state.renderer) return;

  state.renderer.resize();
  state.renderer.draw(time, !reducedMotion.matches);
}

function showFlag(flag, visible) {
  const state = flags.get(flag);
  if (state.visible === visible) return;
  state.visible = visible;
  if (!visible) return;

  if (!state.started) {
    state.started = true;
    createFlag(flag, state.phase).then((renderer) => {
      state.renderer = renderer;
      refresh(flag);
      sync();
    }).catch(() => {
      // Keep the original flag visible when its pixels cannot be read.
    });
  } else {
    refresh(flag);
  }
}

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) showFlag(entry.target, entry.isIntersecting);
    sync();
  });
  for (const flag of flags.keys()) observer.observe(flag);
} else {
  function checkVisible() {
    for (const flag of flags.keys()) {
      const bounds = flag.getBoundingClientRect();
      showFlag(flag, bounds.width > 0 && bounds.height > 0 && bounds.bottom > 0 && bounds.top < window.innerHeight);
    }
    sync();
  }
  window.addEventListener('scroll', checkVisible, { passive: true });
  window.addEventListener('resize', checkVisible, { passive: true });
  checkVisible();
}

function refreshVisible() {
  for (const flag of flags.keys()) refresh(flag);
  sync();
}

if ('ResizeObserver' in window) {
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) refresh(entry.target);
  });
  for (const flag of flags.keys()) observer.observe(flag);
} else window.addEventListener('resize', refreshVisible, { passive: true });

document.addEventListener('visibilitychange', refreshVisible);
reducedMotion.addEventListener('change', refreshVisible);
window.addEventListener('pageshow', refreshVisible);
window.addEventListener('pagehide', stop);
