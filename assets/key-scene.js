(() => {
  'use strict';

  const scene = document.querySelector('[data-key-scene]');
  if (!scene) return;

  const stage = scene.querySelector('.key-scene-inner');
  const art = scene.querySelector('[data-key-scene-art]');
  const caption = scene.querySelector('[data-key-scene-caption]');
  if (!stage || !art || !caption) return;

  const motion = window.matchMedia('(min-width: 56rem) and (min-height: 34rem) and (prefers-reduced-motion: no-preference)');
  const values = [4, 8, 15, 16, 23, 42];
  const midpoint = 2;
  const offsets = [
    [-58, 36, -19],
    [-25, -53, 14],
    [12, 47, -11],
    [1, -39, 17],
    [37, 35, -13],
    [57, -37, 21],
  ];
  const captions = [
    'A sorted array puts its values in order. Pick 16 as the target.',
    'Check the middle. Index 2 holds 15.',
    '16 is greater than 15, so the next search starts to its right.',
  ];

  function element(tag, className, label) {
    const node = document.createElement(tag);
    node.className = className;
    if (label !== undefined) node.textContent = label;
    return node;
  }

  const board = element('div', 'key-scene-board');
  const keys = values.map((value, index) => {
    const slot = element('div', 'key-scene-slot');
    const key = element('div', 'key-scene-key');
    key.append(element('span', 'key-scene-value', value));
    slot.append(key, element('span', 'key-scene-index', `[${index}]`));
    if (index === midpoint) slot.classList.add('key-scene-midpoint');
    board.append(slot);
    return key;
  });
  art.append(board);

  let animationFrame = null;
  let currentProgress;

  function clamp(value) {
    return Math.min(1, Math.max(0, value));
  }

  function easeBetween(progress, start, end) {
    const part = clamp((progress - start) / (end - start));
    return part * part * (3 - 2 * part);
  }

  function render(progress) {
    if (progress === currentProgress) return;
    currentProgress = progress;

    const scatter = 1 - easeBetween(progress, 0, 0.37);
    const indices = easeBetween(progress, 0.33, 0.54);
    const comparison = easeBetween(progress, 0.45, 0.62);
    const discard = easeBetween(progress, 0.66, 0.87);
    const beat = progress < 0.44 ? 0 : progress < 0.68 ? 1 : 2;

    art.style.setProperty('--key-scene-indices', indices);
    art.style.setProperty('--key-scene-board-opacity', 1 - scatter * 0.78);
    art.style.setProperty('--key-scene-tilt', `${-6 + scatter * -5}deg`);
    art.style.setProperty('--key-scene-comparison', comparison);
    keys.forEach((key, index) => {
      const [x, y, rotation] = offsets[index];
      const lift = index === midpoint ? 9 * comparison + 15 * discard : 0;
      key.style.setProperty('--key-x', `${x * scatter}px`);
      key.style.setProperty('--key-y', `${y * scatter - lift}px`);
      key.style.setProperty('--key-rotation', `${rotation * scatter}deg`);
      key.style.setProperty('--key-angle', `${6 * scatter * (index % 2 ? 1 : -1)}deg`);
      key.style.setProperty('--key-opacity', index < midpoint ? 1 - discard * 0.49 : 1);
    });

    const text = motion.matches ? captions[beat] : 'Sort the values, compare the middle, then keep the half that can contain the target.';
    if (caption.textContent !== text) caption.textContent = text;
  }

  function update() {
    animationFrame = null;
    const frame = scene.getBoundingClientRect();
    const distance = Math.max(1, frame.height - stage.offsetHeight);
    const lead = window.innerHeight * 0.27;
    render(clamp((lead - frame.top) / (lead + distance)));
  }

  function schedule() {
    if (animationFrame === null) animationFrame = window.requestAnimationFrame(update);
  }

  function applyMotion() {
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    window.cancelAnimationFrame(animationFrame);
    animationFrame = null;

    currentProgress = undefined;
    scene.classList.toggle('key-scene--scrub', motion.matches);
    if (!motion.matches) {
      render(1);
      return;
    }

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
  }

  motion.addEventListener('change', applyMotion);
  applyMotion();
})();
