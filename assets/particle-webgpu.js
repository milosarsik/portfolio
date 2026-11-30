import { animate, motionValue } from 'https://cdn.jsdelivr.net/npm/motion@14.14.0/+esm';
import { threeEffect } from 'https://cdn.jsdelivr.net/npm/motion@14.14.0/three/+esm';
import {
  Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial,
  OrthographicCamera, PlaneGeometry, Scene, WebGPURenderer,
} from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.webgpu.js';
import {
  attribute, cos, float, length, mix, positionGeometry, sin, smoothstep, uniform, uv, vec2, vec3,
} from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.tsl.js';
import { particleScales, particleShades } from './particle-field.js';

function makeGeometry(particles) {
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry().copy(quad);
  quad.dispose();

  const logo = new Float32Array(particles.length * 2);
  const globe = new Float32Array(particles.length * 3);
  const detail = new Float32Array(particles.length * 2);
  const colors = new Float32Array(particles.length * 3);
  const palette = particleShades.map((shade) => new Color(shade));

  particles.forEach(({ x, y, sphereX, sphereY, sphereZ, phase, size, shade }, index) => {
    logo.set([x, y], index * 2);
    globe.set([sphereX, sphereY, sphereZ], index * 3);
    detail.set([phase, size], index * 2);
    palette[shade].toArray(colors, index * 3);
  });

  geometry.instanceCount = particles.length;
  geometry.setAttribute('logoPoint', new InstancedBufferAttribute(logo, 2));
  geometry.setAttribute('globePoint', new InstancedBufferAttribute(globe, 3));
  geometry.setAttribute('particleDetail', new InstancedBufferAttribute(detail, 2));
  geometry.setAttribute('particleColor', new InstancedBufferAttribute(colors, 3));
  return geometry;
}

function makeMaterial({ progress, clock, logoScale, globeScale, pointScale }) {
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const logo = attribute('logoPoint', 'vec2');
  const globe = attribute('globePoint', 'vec3');
  const detail = attribute('particleDetail', 'vec2');
  const phase = detail.x;
  const morph = progress.clamp(0, 1);
  const arc = sin(morph.mul(Math.PI));
  const yaw = clock.mul(.28).add(.45);
  const pitch = sin(clock.mul(.21)).mul(.065).add(.23);
  const right = globe.x.mul(cos(yaw)).add(globe.z.mul(sin(yaw)));
  const turnedDepth = globe.z.mul(cos(yaw)).sub(globe.x.mul(sin(yaw)));
  const up = globe.y.mul(cos(pitch)).sub(turnedDepth.mul(sin(pitch)));
  const depth = turnedDepth.mul(cos(pitch)).add(globe.y.mul(sin(pitch)));
  const front = depth.add(1).mul(.5).clamp(0, 1);
  const perspective = float(3.7).div(float(3.7).sub(depth.mul(.72)));

  const flatPosition = vec3(logo.mul(logoScale), 0);
  const roundPosition = vec3(vec2(right, up).mul(globeScale).mul(perspective), depth.mul(globeScale));
  const drift = vec3(
    sin(clock.mul(.8).add(phase)).mul(arc.mul(3.5).add(1.25)),
    cos(clock.mul(.69).add(phase)).mul(arc.mul(4.5).add(1)),
    0,
  );
  const diameter = detail.y.mul(pointScale).mul(front.sub(.5).mul(.56).mul(morph).add(1));
  material.positionNode = mix(flatPosition, roundPosition, morph).add(drift).add(positionGeometry.mul(diameter));

  const distance = length(uv().sub(vec2(.5)));
  const softEdge = float(1).sub(smoothstep(.32, .5, distance));
  const shimmer = sin(clock.mul(1.25).add(phase)).mul(.09).add(.89);
  material.colorNode = attribute('particleColor', 'vec3');
  material.opacityNode = softEdge.mul(mix(shimmer, front.mul(.71).add(.19), morph));
  return material;
}

export async function createWebGpuParticles(canvas, particles) {
  if (!globalThis.navigator?.gpu) throw new Error('WebGPU is unavailable.');

  const nodes = { progress: uniform(0), clock: uniform(0), logoScale: uniform(1), globeScale: uniform(1), pointScale: uniform(1) };
  const geometry = makeGeometry(particles);
  const material = makeMaterial(nodes);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;

  const scene = new Scene();
  scene.add(mesh);
  const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 1600);
  camera.position.z = 800;

  const renderer = new WebGPURenderer({ canvas, alpha: true, antialias: false });
  renderer.setClearColor(0x000000, 0);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const blend = motionValue(0);
  const unbind = threeEffect(nodes.progress, { value: blend });
  let animation;
  let globe = false;
  let disposed = false;
  let deviceLost = false;
  renderer.onDeviceLost = () => { deviceLost = true; };

  function resize(width, height, dpr = 1) {
    if (disposed || width <= 0 || height <= 0) return;

    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();
    const scales = particleScales(width, height);
    nodes.logoScale.value = scales.logo;
    nodes.globeScale.value = scales.globe;
    nodes.pointScale.value = scales.dot;
    renderer.setPixelRatio(Math.min(2, Math.max(1, dpr)));
    renderer.setSize(width, height, false);
  }

  function setGlobe(isGlobe) {
    if (disposed || globe === isGlobe) return;
    globe = isGlobe;
    animation?.stop();
    const target = globe ? 1 : 0;

    if (reducedMotion.matches) {
      blend.set(target);
      nodes.progress.value = target;
      return;
    }
    animation = animate(blend, target, { duration: globe ? .97 : .76, ease: [.22, .68, .28, 1] });
  }

  function draw(seconds) {
    if (disposed) return;
    if (deviceLost) throw new Error('The WebGPU device stopped responding.');

    nodes.clock.value = reducedMotion.matches ? 0 : seconds;
    renderer.render(scene, camera);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    animation?.stop();
    unbind();
    blend.destroy();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  }

  try {
    await renderer.init();
    if (!renderer.backend.isWebGPUBackend) throw new Error('A WebGPU backend could not be initialized.');

    resize(canvas.clientWidth || 1, canvas.clientHeight || 1);
    const device = renderer.backend.device;
    device.pushErrorScope('validation');
    try {
      await renderer.compileAsync(scene, camera);
      draw(0);
    } finally {
      const validation = await device.popErrorScope();
      if (validation) throw new Error(`The WebGPU particle shader could not be initialized: ${validation.message}`);
    }
  } catch (error) {
    try { dispose(); } catch { /* Preserve the initialization error for the fallback. */ }
    throw error;
  }

  return { resize, setGlobe, draw, dispose };
}
