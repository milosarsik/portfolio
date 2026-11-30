(() => {
  const demo = document.querySelector("[data-algorithm-demo]");
  if (!demo) return;

  const values = [3, 8, 12, 18, 24, 27, 31, 42];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const interval = 950;

  function element(tag, className, label) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (label) node.textContent = label;
    return node;
  }

  const heading = element("h2", "", "Binary search");
  const target = element("p", "demo-target");
  const header = element("div", "demo-header");
  header.append(heading, target);

  const keys = element("div", "demo-keys");
  keys.setAttribute("role", "group");
  keys.setAttribute("aria-label", "Choose a search target");

  const keyButtons = values.map((value) => {
    const button = element("button", "demo-key", String(value));
    button.type = "button";
    button.addEventListener("click", () => reset(value));
    keys.append(button);
    return button;
  });

  const status = element("p", "demo-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-atomic", "true");

  const run = element("button", "", "Run");
  const step = element("button", "", "Step");
  const clear = element("button", "", "Reset");
  const actions = element("div", "demo-actions");
  for (const button of [run, step, clear]) {
    button.type = "button";
    actions.append(button);
  }

  let selected = 31;
  let first;
  let last;
  let midpoint;
  let comparisons;
  let found;
  let message;
  let timer = null;

  function render() {
    target.textContent = `Target ${selected}`;
    status.textContent = message;
    run.textContent = timer === null ? "Run" : "Pause";
    step.disabled = found;

    keyButtons.forEach((button, index) => {
      button.setAttribute("aria-pressed", String(values[index] === selected));

      if (index === midpoint) {
        button.dataset.state = found ? "found" : "active";
      } else if (index < first || index > last) {
        button.dataset.state = "discarded";
      } else {
        delete button.dataset.state;
      }
    });
  }

  function stop() {
    window.clearInterval(timer);
    timer = null;
  }

  function reset(value = selected) {
    stop();
    selected = value;
    first = 0;
    last = values.length - 1;
    midpoint = -1;
    comparisons = 0;
    found = false;
    message = "Pick a target, then run or step through the search.";
    render();
  }

  function formatRange(left, right) {
    return left === right ? String(values[left]) : `${values[left]}–${values[right]}`;
  }

  function compare() {
    midpoint = Math.floor((first + last) / 2);
    const value = values[midpoint];
    comparisons += 1;

    if (value === selected) {
      found = true;
      stop();
      const label = comparisons === 1 ? "comparison" : "comparisons";
      message = `Found ${selected} after ${comparisons} ${label}.`;
      return;
    }

    if (value < selected) {
      message = `${value} is less than ${selected}. Discard ${formatRange(first, midpoint)} and search right.`;
      first = midpoint + 1;
    } else {
      message = `${value} is greater than ${selected}. Discard ${formatRange(midpoint, last)} and search left.`;
      last = midpoint - 1;
    }
  }

  function advance() {
    compare();
    render();
  }

  run.addEventListener("click", () => {
    if (timer !== null) {
      stop();
      render();
      return;
    }

    if (found) reset();

    if (reducedMotion.matches) {
      while (!found) compare();
    } else {
      compare();
      if (!found) timer = window.setInterval(advance, interval);
    }
    render();
  });

  step.addEventListener("click", () => {
    stop();
    if (!found) advance();
  });

  clear.addEventListener("click", () => reset());

  demo.replaceChildren(header, keys, status, actions);
  reset();
})();
