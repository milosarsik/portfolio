import { createCanvasParticles, sampleParticles } from './particle-field.js';

const demo = document.querySelector('[data-particle-demo]');

if (demo) {
  mountParticleDemo(demo);
}

function mountParticleDemo(figure) {
  const stage = figure.querySelector('[data-particle-stage]');
  const poster = stage.querySelector('.particle-poster');
  const canvas = stage.querySelector('[data-particle-layer="canvas"]');
  const gpuCanvas = stage.querySelector('[data-particle-layer="three"]');
  const controls = figure.querySelector('[data-particle-controls]');
  const toggle = controls.querySelector('button');
  const intro = document.querySelector('[data-logo-intro]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let inView = true;
  let frame = 0;
  let time = 0;
  let previousFrame;
  let scene;
  let fallback;
  let gpu;
  let starting = false;
  let pinned = false;
  let heldPointer;
  let globe = false;
  let idleUntil = 4.25;

  function canRun() {
    return inView && !document.hidden && !reducedMotion.matches && !intro?.open;
  }

  function resize(renderer) {
    renderer.resize(stage.clientWidth, stage.clientHeight, Math.min(window.devicePixelRatio || 1, 1.75));
  }

  function setMode() {
    const showGlobe = pinned || heldPointer !== undefined;
    if (globe !== showGlobe) {
      globe = showGlobe;
      idleUntil = time + 1.8;
      scene?.setGlobe(globe);
    }
    toggle.setAttribute('aria-pressed', String(pinned));
    stage.toggleAttribute('data-particle-pressing', heldPointer !== undefined);
    startDrawing();
  }

  function reflectRenderer() {
    if (!scene || reducedMotion.matches) {
      delete stage.dataset.particleBackend;
      controls.hidden = true;
      return;
    }

    stage.dataset.particleBackend = scene === gpu ? 'three' : 'canvas';
    controls.hidden = false;
  }

  function draw(now) {
    frame = 0;
    if (!scene || !canRun()) return;

    const elapsed = previousFrame === undefined ? 0 : now - previousFrame;
    if (scene !== fallback || previousFrame === undefined || elapsed >= 30) {
      time += Math.min(elapsed, 50) / 1000;
      previousFrame = now;
      try {
        scene.draw(time);
      } catch {
        useFallback();
      }
    }

    if (!globe && time >= idleUntil) previousFrame = undefined;
    startDrawing();
  }

  function startDrawing() {
    if (scene && !frame && canRun() && (globe || time < idleUntil)) {
      frame = window.requestAnimationFrame(draw);
    }
  }

  function stopDrawing() {
    window.cancelAnimationFrame(frame);
    frame = 0;
    previousFrame = undefined;
  }

  function useFallback() {
    if (gpu && scene === gpu) {
      gpu?.dispose();
      gpu = undefined;
      scene = fallback;
      resize(scene);
      scene.setGlobe(globe);
      scene.draw(time);
    } else {
      scene = undefined;
    }
    reflectRenderer();
  }

  async function startThree(particles) {
    if (!navigator.gpu) return;

    try {
      const { createWebGpuParticles } = await import('./particle-webgpu.js');
      gpu = await createWebGpuParticles(gpuCanvas, particles);
      resize(gpu);
      gpu.setGlobe(globe);
      gpu.draw(time);
      scene = gpu;
      reflectRenderer();
      startDrawing();
    } catch {
      gpu?.dispose();
      gpu = undefined;
    }
  }

  async function start() {
    if (starting) return;
    starting = true;
    try {
      const particles = await sampleParticles(poster.getAttribute('src'));
      fallback = createCanvasParticles(canvas, particles);
      resize(fallback);
      fallback.draw(time);
      scene = fallback;
      reflectRenderer();
      startDrawing();
      if (!reducedMotion.matches) startThree(particles);
    } catch {
      // The supplied mark stays visible when an animation cannot start.
    }
  }

  function synchronize() {
    reflectRenderer();
    if (!canRun()) {
      stopDrawing();
      heldPointer = undefined;
      setMode();
      return;
    }
    if (scene) startDrawing();
    else start();
  }

  function updateSize() {
    if (!scene) return;
    try {
      resize(scene);
      if (!frame && !reducedMotion.matches) scene.draw(time);
    } catch {
      useFallback();
    }
  }

  stage.addEventListener('pointerdown', (event) => {
    if (!scene || !canRun() || !event.isPrimary || event.button !== 0) return;
    heldPointer = event.pointerId;
    stage.setPointerCapture(event.pointerId);
    setMode();
  });

  for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stage.addEventListener(eventName, (event) => {
      if (event.pointerId !== heldPointer) return;
      heldPointer = undefined;
      setMode();
    });
  }

  toggle.addEventListener('click', () => {
    pinned = !pinned;
    setMode();
  });

  gpuCanvas.addEventListener('webglcontextlost', () => {
    if (gpu && scene === gpu) useFallback();
  });

  if ('ResizeObserver' in window) new ResizeObserver(updateSize).observe(stage);
  else window.addEventListener('resize', updateSize);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      synchronize();
    }).observe(stage);
  }

  if (intro) new MutationObserver(synchronize).observe(intro, { attributes: true, attributeFilter: ['open'] });
  reducedMotion.addEventListener('change', synchronize);
  document.addEventListener('visibilitychange', synchronize);
  synchronize();
}
