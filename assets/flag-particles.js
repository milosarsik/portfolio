import { randomSequence, readLogoMask } from './particle-field.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const duration = 880;
const fullTurn = Math.PI * 2;
const flags = [...document.querySelectorAll('[data-particle-flag]')];

function makePoints(mask, width, height) {
  const { pixels, width: sourceWidth, height: sourceHeight } = mask;
  const scale = Math.min(width * .84 / sourceWidth, height * .76 / sourceHeight);
  const inkWidth = sourceWidth * scale;
  const inkHeight = sourceHeight * scale;
  const columns = Math.max(34, Math.round(inkWidth / 2.35));
  const rows = Math.round(columns * sourceHeight / sourceWidth);
  const spacing = inkWidth / columns;
  const radius = spacing * .41;
  const left = (width - inkWidth) / 2;
  const top = (height - inkHeight) / 2;
  const random = randomSequence(0x464c4147);
  const points = [];

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const u = (column + .5) / columns;
      const v = (row + .5) / rows;
      const pixel = (Math.floor(v * sourceHeight) * sourceWidth + Math.floor(u * sourceWidth)) * 4;
      const [red, green, blue] = pixels.subarray(pixel, pixel + 3);
      points.push({
        x: left + u * inkWidth + (random() - .5) * spacing * .23,
        y: top + v * inkHeight + (random() - .5) * spacing * .23,
        dx: (random() - .5) * inkWidth * .22,
        dy: (random() - .5) * inkHeight * .55,
        delay: u * .18 + random() * .12,
        size: .88 + random() * .2,
        color: `rgb(${red} ${green} ${blue})`,
        white: red > 234 && green > 234 && blue > 234,
      });
    }
  }
  return { points, radius };
}

async function drawFlag(flag) {
  const canvas = flag.querySelector('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;

  const mask = await readLogoMask(flag.querySelector('img').src);
  let width;
  let height;
  let artwork;
  let startTime;
  let progress = reducedMotion.matches ? 1 : 0;

  function resize() {
    const { width: nextWidth, height: nextHeight } = flag.getBoundingClientRect();
    if (!nextWidth || !nextHeight || (width === nextWidth && height === nextHeight)) return false;
    width = nextWidth;
    height = nextHeight;

    const ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    artwork = makePoints(mask, width, height);
    return true;
  }

  function draw(progress) {
    if (!artwork || !width || !height) return;
    const { points, radius } = artwork;
    context.clearRect(0, 0, width, height);
    for (const { x, y, dx, dy, delay, size, color, white } of points) {
      const local = Math.max(0, Math.min(1, (progress - delay) / (1 - delay)));
      const travel = (1 - local) ** 3;
      const left = x + dx * travel;
      const top = y + dy * travel;
      context.beginPath();
      context.arc(left, top, radius * size, 0, fullTurn);
      context.globalAlpha = .25 + .75 * local;
      context.fillStyle = color;
      context.fill();
      if (white) {
        context.lineWidth = radius * .36;
        context.strokeStyle = '#a3b4d2';
        context.stroke();
      }
    }
    context.globalAlpha = 1;
    flag.dataset.flagDrawn = '';
  }

  function animate(now) {
    startTime ??= now;
    progress = reducedMotion.matches || document.hidden ? 1 : Math.min(1, (now - startTime) / duration);
    draw(progress);
    if (progress < 1) requestAnimationFrame(animate);
  }

  function updateSize() {
    if (resize()) draw(progress);
  }

  updateSize();
  if (progress < 1) requestAnimationFrame(animate);
  if ('ResizeObserver' in window) new ResizeObserver(updateSize).observe(flag);
  else window.addEventListener('resize', updateSize, { passive: true });
}

function prepare(flag) {
  drawFlag(flag).catch(() => {
    // Leave the image visible if this browser cannot draw the flag.
  });
}

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      prepare(entry.target);
    }
  }, { threshold: .2 });
  for (const flag of flags) observer.observe(flag);
} else {
  flags.forEach(prepare);
}
