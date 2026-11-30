(() => {
  'use strict';

  const timeline = document.querySelector('[data-career-timeline]');
  const rows = timeline ? [...timeline.children].filter((entry) => entry.matches('.career-entry')) : [];
  const links = [...document.querySelectorAll('[data-profile-nav] a[href^="#"]')]
    .map((anchor) => ({ anchor, section: document.getElementById(anchor.hash.slice(1)) }))
    .filter(({ section }) => section);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let activeRow = null;

  function setTimelineProperty(name, value) {
    if (timeline.style.getPropertyValue(name) !== value) {
      timeline.style.setProperty(name, value);
    }
  }

  function updateTimeline(readingLine) {
    if (!rows.length) return;

    const bounds = timeline.getBoundingClientRect();
    const marker = getComputedStyle(rows[0], '::before');
    const markerTop = Number.parseFloat(marker.top);
    const markerHeight = Number.parseFloat(marker.height);
    const markerOffset = (Number.isFinite(markerTop) ? markerTop : 34)
      + (Number.isFinite(markerHeight) ? markerHeight / 2 : 0)
      + rows[0].clientTop;
    const markers = rows.map((row) => row.getBoundingClientRect().top + markerOffset);
    const start = markers[0];
    const length = Math.max(0, markers[markers.length - 1] - start);
    const fraction = length ? Math.max(0, Math.min(1, (readingLine - start) / length)) : 1;
    let current = null;

    if (readingLine <= bounds.bottom) {
      markers.forEach((position, index) => {
        if (position <= readingLine) current = rows[index];
      });
    }

    setTimelineProperty('--career-rail-start', `${start - bounds.top}px`);
    setTimelineProperty('--career-rail-length', `${length}px`);
    setTimelineProperty('--career-progress', reducedMotion.matches ? '1' : fraction.toFixed(4));
    if (!timeline.hasAttribute('data-career-ready')) timeline.setAttribute('data-career-ready', '');

    if (current !== activeRow) {
      activeRow?.removeAttribute('data-active');
      current?.setAttribute('data-active', '');
      activeRow = current;
    }

    if (current && !reducedMotion.matches && !current.hasAttribute('data-entered')) {
      current.setAttribute('data-entered', '');
    }
  }

  function updateNavigation(readingLine) {
    let current = null;
    let closestTop = -Infinity;

    for (const link of links) {
      const { top } = link.section.getBoundingClientRect();
      if (top <= readingLine && top > closestTop) {
        current = link.anchor;
        closestTop = top;
      }
    }

    for (const { anchor } of links) {
      if (anchor === current) {
        if (anchor.getAttribute('aria-current') !== 'location') {
          anchor.setAttribute('aria-current', 'location');
        }
      } else {
        anchor.removeAttribute('aria-current');
      }
    }
  }

  function requestUpdate() {
    if (frame) return;
    frame = window.requestAnimationFrame(() => {
      frame = 0;
      const readingLine = window.innerHeight * .36;
      updateTimeline(readingLine);
      updateNavigation(readingLine);
    });
  }

  function initializeSkillSearch() {
    const search = document.querySelector('[data-skill-search]');
    const input = search?.matches('input') ? search : search?.querySelector('input');
    if (!input) return;
    const controls = input.closest('[data-skill-controls]');
    if (controls) controls.hidden = false;

    const status = document.querySelector('[data-skill-count]');
    const groups = [...document.querySelectorAll('.skills-grid > div')].map((group) => {
      const category = group.querySelector('dt')?.textContent.toLowerCase() ?? '';
      const skills = [...group.querySelectorAll('ul li')].map((item) => ({
        item,
        text: `${category} ${item.textContent.toLowerCase()}`,
      }));
      return { group, skills };
    });
    const total = groups.reduce((count, { skills }) => count + skills.length, 0);

    function filter() {
      const query = input.value.trim().toLowerCase();
      const terms = query.split(/\s+/).filter(Boolean);
      let visible = 0;

      for (const { group, skills } of groups) {
        let groupVisible = 0;
        for (const { item, text } of skills) {
          item.hidden = !terms.every((term) => text.includes(term));
          if (!item.hidden) groupVisible += 1;
        }
        group.hidden = groupVisible === 0;
        visible += groupVisible;
      }

      const count = visible === 0 && query ? 'No matching skills'
        : query ? `${visible} of ${total} skills`
          : `${total} ${total === 1 ? 'skill' : 'skills'}`;
      if (status && status.textContent !== count) status.textContent = count;
      requestUpdate();
    }

    input.addEventListener('input', filter);
    input.addEventListener('search', filter);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && input.value) {
        event.preventDefault();
        input.value = '';
        filter();
      }
    });
    input.form?.addEventListener('submit', (event) => event.preventDefault());
    input.form?.addEventListener('reset', () => window.requestAnimationFrame(filter));
    filter();
  }

  initializeSkillSearch();

  if (rows.length || links.length) {
    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate, { passive: true });
    window.addEventListener('hashchange', requestUpdate);
    window.addEventListener('pageshow', requestUpdate);
    reducedMotion.addEventListener('change', requestUpdate);
    if ('ResizeObserver' in window) {
      new ResizeObserver(requestUpdate).observe(document.body);
    }
    requestUpdate();
  }
})();
