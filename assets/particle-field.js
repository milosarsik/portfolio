export const particleShades = Object.freeze(['#113483', '#062bcb', '#78b7fd', '#ffffff']);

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
