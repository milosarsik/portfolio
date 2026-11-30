(() => {
  'use strict';

  const intro = document.querySelector('[data-logo-intro]');
  const logo = intro?.querySelector('[data-logo-intro-image]');
  const skip = intro?.querySelector('[data-logo-intro-skip]');
  const source = logo?.dataset.revealSrc;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const navigation = window.performance.getEntriesByType('navigation')[0];
  const key = 'milos-arsik.logo-intro.v1';

  if (!intro?.showModal || !source || !skip || reducedMotion.matches
      || window.location.hash || window.scrollY > 0 || navigation?.type === 'back_forward') return;

  try {
    if (window.sessionStorage.getItem(key)) return;
  } catch {
    return;
  }

  let revealTimer;
  let fadeTimer;
  let moveFocus = false;

  function close() {
    if (intro.open) intro.close();
  }

  function dismiss(focusMain = false) {
    moveFocus ||= focusMain;
    if (!intro.open || intro.hasAttribute('data-exiting')) return;
    if (reducedMotion.matches) {
      close();
      return;
    }
    intro.setAttribute('data-exiting', '');
    fadeTimer = window.setTimeout(close, 225);
  }

  try {
    intro.showModal();
  } catch {
    return;
  }

  const hardStop = window.setTimeout(close, 2400);

  try {
    window.sessionStorage.setItem(key, 'seen');
  } catch {
    // The current visit can still complete if storage becomes unavailable.
  }

  function onMotionChange(event) {
    if (event.matches) close();
  }

  intro.addEventListener('close', () => {
    window.clearTimeout(hardStop);
    window.clearTimeout(revealTimer);
    window.clearTimeout(fadeTimer);
    window.removeEventListener('pagehide', close);
    reducedMotion.removeEventListener('change', onMotionChange);
    if (moveFocus) document.getElementById('main')?.focus({ preventScroll: true });
  }, { once: true });
  intro.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss(true);
  });
  skip.addEventListener('click', () => dismiss(true));
  window.addEventListener('pagehide', close);
  reducedMotion.addEventListener('change', onMotionChange);

  const reveal = new Image(258, 166);
  reveal.alt = '';
  reveal.addEventListener('load', () => {
    if (!intro.open || intro.hasAttribute('data-exiting')) return;
    logo.replaceWith(reveal);
    revealTimer = window.setTimeout(dismiss, 1690);
  }, { once: true });
  reveal.addEventListener('error', () => dismiss(), { once: true });
  reveal.src = source;
})();
