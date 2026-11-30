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

    const visibleRows = rows.filter((row) => !row.hidden);
    const bounds = timeline.getBoundingClientRect();
    const markerRow = visibleRows[0] ?? rows[0];
    const marker = getComputedStyle(markerRow, '::before');
    const markerTop = Number.parseFloat(marker.top);
    const markerHeight = Number.parseFloat(marker.height);
    const markerOffset = (Number.isFinite(markerTop) ? markerTop : 34)
      + (Number.isFinite(markerHeight) ? markerHeight / 2 : 0)
      + markerRow.clientTop;
    const markers = visibleRows.map((row) => row.getBoundingClientRect().top + markerOffset);
    const start = markers[0] ?? bounds.top;
    const length = Math.max(0, (markers.at(-1) ?? start) - start);
    const fraction = length ? Math.max(0, Math.min(1, (readingLine - start) / length)) : 0;
    let current = null;

    if (readingLine <= bounds.bottom) {
      markers.forEach((position, index) => {
        if (position <= readingLine) current = visibleRows[index];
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
  }

  function initializeCareerFilters() {
    const controls = document.querySelector('[data-career-controls]');
    if (!controls || !rows.length) return;

    const buttons = [...controls.querySelectorAll('[data-career-filter]')];
    const filters = new Set(buttons.map((button) => button.dataset.careerFilter));
    const status = controls.querySelector('[data-career-status]');
    let current;

    function applyFilter(filter) {
      current = filters.has(filter) ? filter : 'all';
      for (const button of buttons) {
        button.setAttribute('aria-pressed', String(button.dataset.careerFilter === current));
      }
      for (const row of rows) row.hidden = current !== 'all' && row.dataset.roleTrack !== current;
      const count = rows.filter((row) => !row.hidden).length;
      status.textContent = `${count} ${count === 1 ? 'role' : 'roles'}`;
      requestUpdate();
    }

    function syncWithUrl() {
      applyFilter(new URLSearchParams(window.location.search).get('experience'));
    }

    controls.addEventListener('click', (event) => {
      const filter = event.target.closest('[data-career-filter]')?.dataset.careerFilter;
      if (!filter || filter === current) return;
      const url = new URL(window.location.href);
      if (filter === 'all') url.searchParams.delete('experience');
      else url.searchParams.set('experience', filter);
      url.hash = 'work';
      window.history.pushState(null, '', url);
      applyFilter(filter);
    });
    window.addEventListener('popstate', syncWithUrl);
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) syncWithUrl();
    });
    controls.hidden = false;
    syncWithUrl();
  }

  function initializeDirectory() {
    const directory = document.querySelector('.site-directory');
    const trigger = document.querySelector('[data-directory-open]');
    if (!trigger || typeof directory?.showModal !== 'function') return;

    trigger.hidden = false;
    trigger.closest('.site-header').setAttribute('data-directory-ready', '');
    trigger.addEventListener('click', () => directory.showModal());
    directory.addEventListener('click', (event) => {
      if (event.target === directory || event.target.closest('a[href]')) directory.close();
    });
  }

  function updateNavigation(readingLine) {
    let currentSection = null;
    let closestTop = -Infinity;

    for (const link of links) {
      const { top } = link.section.getBoundingClientRect();
      if (top <= readingLine && top > closestTop) {
        currentSection = link.section;
        closestTop = top;
      }
    }

    for (const { anchor, section } of links) {
      if (section === currentSection) {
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
    const input = document.querySelector('[data-skill-search]');
    if (!input) return;
    const controls = input.closest('[data-skill-controls]');
    const status = controls.querySelector('[data-skill-count]');
    const expand = controls.querySelector('[data-skill-expand]');
    const groups = [...document.querySelectorAll('.skill-category')].map((group) => {
      const category = group.querySelector('.skill-name').textContent.toLowerCase();
      const skills = [...group.querySelectorAll('ul li')].map((item) => ({
        item,
        text: `${category} ${item.textContent.toLowerCase()}`,
      }));
      const examples = [...group.querySelectorAll('[data-skill-highlight]')].map((item) => item.textContent);
      group.querySelector('[data-skill-preview]').textContent = examples.join(' · ');
      return { group, skills, wasOpen: false };
    });
    const total = groups.reduce((count, { skills }) => count + skills.length, 0);
    let searching = false;

    function updateExpandLabel() {
      const allOpen = groups.every(({ group }) => group.open);
      expand.textContent = allOpen ? 'Collapse all' : 'Expand all';
    }

    function filter() {
      const query = input.value.trim().toLowerCase();
      const terms = query.split(/\s+/).filter(Boolean);
      const hasQuery = terms.length > 0;
      let visible = 0;

      for (const entry of groups) {
        const { group, skills } = entry;
        if (hasQuery && !searching) entry.wasOpen = group.open;
        let groupVisible = 0;
        for (const { item, text } of skills) {
          item.hidden = !terms.every((term) => text.includes(term));
          if (!item.hidden) groupVisible += 1;
        }
        group.hidden = groupVisible === 0;
        if (hasQuery) group.open = groupVisible > 0;
        else if (searching) group.open = entry.wasOpen;
        visible += groupVisible;
      }

      searching = hasQuery;
      expand.hidden = searching;
      const count = visible === 0 ? 'No matches. Try a tool name or a category.'
        : searching ? `${visible} ${visible === 1 ? 'match' : 'matches'}` : `${total} skills`;
      if (status.textContent !== count) status.textContent = count;
      updateExpandLabel();
      requestUpdate();
    }

    for (const { group } of groups) group.addEventListener('toggle', updateExpandLabel);
    expand.addEventListener('click', () => {
      const open = groups.some(({ group }) => !group.open);
      for (const { group } of groups) group.open = open;
      updateExpandLabel();
    });
    input.addEventListener('input', filter);
    input.addEventListener('search', filter);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && input.value) {
        event.preventDefault();
        input.value = '';
        filter();
      }
    });
    controls.hidden = false;
    filter();
  }

  initializeSkillSearch();
  initializeCareerFilters();
  initializeDirectory();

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
