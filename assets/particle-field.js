const logoWidth = 258;
const logoHeight = 166;
const logoRatio = logoWidth / logoHeight;
const sampleCount = 2432;
const fullTurn = Math.PI * 2;

export const particleShades = Object.freeze(['#113483', '#062bcb', '#78b7fd', '#ffffff']);

export function particleScales(width, height) {
  const shorterSide = Math.min(width, height);
  return {
    logo: Math.min(width * .43 / logoRatio, height * .39),
    globe: shorterSide * .387,
    dot: Math.max(.88, Math.min(1.52, shorterSide / 235)),
  };
}

export function randomSequence(initial) {
  let value = initial >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

async function loadLogo(url) {
  const image = new Image();
  return new Promise((resolve, reject) => {
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The particle logo could not be loaded.'));
    image.src = url;
  });
}

export async function readLogoMask(logoUrl, dimensions = {}) {
  const image = await loadLogo(logoUrl);
  const scale = Math.min(1, 520 / Math.max(image.naturalWidth, image.naturalHeight));
  const width = dimensions.width ?? Math.max(1, Math.round(image.naturalWidth * scale));
  const height = dimensions.height ?? Math.max(1, Math.round(image.naturalHeight * scale));
  const raster = typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(width, height)
    : document.createElement('canvas');
  raster.width = width;
  raster.height = height;
  const context = raster.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('The particle logo could not be rasterized.');

  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  const opaque = [];
  for (let index = 0; index < width * height; index++) {
    if (pixels[index * 4 + 3] >= 250) opaque.push(index);
  }
  if (!opaque.length) throw new Error('The particle logo contains no opaque artwork.');

  return { pixels, opaque, width, height };
}

export async function sampleParticles(logoUrl) {
  const { opaque, width, height } = await readLogoMask(logoUrl, { width: logoWidth * 2, height: logoHeight * 2 });
  const random = randomSequence(0x53acbc01);
  const count = Math.min(sampleCount, opaque.length);

  const particles = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let index = 0; index < count; index++) {
    const chosen = index + Math.floor(random() * (opaque.length - index));
    const pixel = opaque[chosen];
    opaque[chosen] = opaque[index];

    const px = pixel % width + .15 + random() * .7;
    const py = Math.floor(pixel / width) + .15 + random() * .7;
    const latitude = 1 - 2 * (index + .5) / count;
    const azimuth = goldenAngle * index + (random() - .5) * .028;
    const circumference = Math.sqrt(1 - latitude * latitude);
    const radius = .977 + random() * .046;
    const tone = random();

    particles.push({
      x: (px - width / 2) * 2 / height,
      y: (height / 2 - py) * 2 / height,
      sphereX: Math.cos(azimuth) * circumference * radius,
      sphereY: latitude * radius,
      sphereZ: Math.sin(azimuth) * circumference * radius,
      phase: random() * fullTurn,
      size: .8 + random() ** 1.7 * 1.8,
      shade: tone < .16 ? 0 : tone < .56 ? 1 : tone < .83 ? 2 : 3,
    });
  }

  return particles;
}

export function createCanvasParticles(canvas, particles) {
  const context = canvas.getContext('2d', { alpha: true });
  if (!context) throw new Error('A 2D particle canvas is unavailable.');

  const random = randomSequence(0x4d415f31);
  const ambient = Array.from({ length: 34 }, () => ({
    x: .075 + random() * .85,
    y: .13 + random() * .74,
    phase: random() * fullTurn,
    radius: .35 + random() * .5,
  }));
  let width = 0;
  let height = 0;
  let logoScale = 0;
  let sphereScale = 0;
  let sizeScale = 1;
  let target = 0;
  let blend = 0;
  let lastTime;
  let disposed = false;

  function resize(nextWidth, nextHeight, dpr = 1) {
    if (disposed) return;
    width = Math.max(0, nextWidth);
    height = Math.max(0, nextHeight);
    const ratio = Math.min(2, Math.max(1, dpr));
    const pixelWidth = Math.max(1, Math.round(width * ratio));
    const pixelHeight = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    const scales = particleScales(width, height);
    logoScale = scales.logo;
    sphereScale = scales.globe;
    sizeScale = scales.dot;
  }

  function point(x, y, radius, color, opacity) {
    context.globalAlpha = opacity;
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, fullTurn);
    context.fill();
  }

  function draw(seconds) {
    if (disposed || !width || !height) return;

    const previous = lastTime !== undefined && seconds >= lastTime ? lastTime : seconds - 1 / 60;
    const elapsed = Math.min(.12, seconds - previous);
    lastTime = seconds;
    blend += (target - blend) * (1 - Math.exp(-elapsed * 4.35));
    if (Math.abs(target - blend) < .001) blend = target;

    const morph = blend * blend * (3 - 2 * blend);
    const lift = Math.sin(morph * Math.PI);
    const yaw = seconds * .28 + .45;
    const sinYaw = Math.sin(yaw);
    const cosYaw = Math.cos(yaw);
    const pitch = .23 + Math.sin(seconds * .21) * .065;
    const sinPitch = Math.sin(pitch);
    const cosPitch = Math.cos(pitch);
    const centerX = width / 2;
    const centerY = height / 2;

    context.clearRect(0, 0, width, height);
    for (const dot of ambient) {
      point(
        width * dot.x + Math.sin(seconds * .45 + dot.phase) * 5,
        height * dot.y + Math.cos(seconds * .41 + dot.phase) * 4,
        dot.radius * sizeScale,
        particleShades[2],
        .14 + Math.sin(seconds * .8 + dot.phase) * .06,
      );
    }

    for (const particle of particles) {
      const { x, y, sphereX, sphereY, sphereZ, phase, size, shade } = particle;
      const globeX = sphereX * cosYaw + sphereZ * sinYaw;
      const globeDepth = sphereZ * cosYaw - sphereX * sinYaw;
      const globeY = sphereY * cosPitch - globeDepth * sinPitch;
      const depth = globeDepth * cosPitch + sphereY * sinPitch;
      const front = Math.max(0, Math.min(1, (depth + 1) / 2));
      const perspective = 3.7 / (3.7 - depth * .72);
      const shimmer = .89 + Math.sin(seconds * 1.25 + phase) * .09;
      const drift = Math.sin(seconds * .8 + phase) * (1.25 + lift * 3.5);
      const dx = x * logoScale * (1 - morph) + globeX * sphereScale * perspective * morph;
      const dy = y * logoScale * (1 - morph) + globeY * sphereScale * perspective * morph;
      const drawX = centerX + dx + drift;
      const drawY = centerY - dy + Math.cos(seconds * .69 + phase) * (1 + lift * 4.5);
      const opacity = shimmer * (1 - morph) + (.19 + front * .71) * morph;
      const radius = size * sizeScale * (.5 + (front - .5) * .28 * morph);

      if (shade === 3) point(drawX, drawY, radius + .46 * sizeScale, particleShades[2], opacity * .28);
      point(drawX, drawY, radius, particleShades[shade], opacity);
    }

    context.globalAlpha = 1;
  }

  return {
    resize,
    setGlobe(isGlobe) { target = isGlobe ? 1 : 0; },
    draw,
    dispose() {
      if (!disposed && width && height) context.clearRect(0, 0, width, height);
      disposed = true;
    },
  };
}
