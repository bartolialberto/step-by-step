/* Draws code flows. Which variables have been reached at every step comes from kind.py. */
StepByStep.kinds["code-flow"] = (container, data) => {
  const { files, flows, steps, parts, texts, colors } = data;
  const add = (parent, className, text = "", tag = "div") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };
  for (const [name, color] of Object.entries(colors)) container.style.setProperty(`--${name}`, color);
  const drawing = add(container, "cf-stage");
  const source = add(drawing, "cf-source");
  add(source, "cf-label", texts.source, "span");
  const origin = add(source, "cf-origin", "", "span");
  const status = add(source, "cf-status", "", "span");
  const scroll = add(drawing, "cf-scroll");
  const area = add(scroll, "cf-files");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "cf-arrows");
  scroll.append(svg);
  const text = add(container, "cf-text");
  text.setAttribute("aria-live", "polite");

  let shown = "", lines = new Map(), step = steps[0], latest = new Set();

  function showFiles(names) {
    shown = names.join();
    area.replaceChildren();
    lines = new Map();
    for (const name of names) {
      const box = add(area, "cf-file");
      add(box, "cf-name", name);
      const code = add(box, "cf-code");
      for (const { number, parts } of files[name]) {
        const line = add(code, number ? "cf-line" : "cf-line cf-gap");
        add(line, "cf-number", number ?? "", "span");
        const content = add(line, "", number ? "" : "...", "span");
        for (const [piece, variable] of parts) {
          const word = add(content, variable ? "cf-variable" : "", piece, "span");
          if (variable) word.dataset.variable = variable;
        }
        if (number) lines.set(`${name} ${number}`, { line, content });
      }
    }
  }

  const kindOf = (name) => (step.hostile.includes(name) ? "cf-hostile" : step.reach.includes(name) ? "cf-depends" : "");

  function drawArrows() {
    svg.replaceChildren();
    const base = scroll.getBoundingClientRect();
    svg.setAttribute("width", 0);                             // never the reason of a scrollbar
    svg.setAttribute("height", 0);
    const { offsetWidth, offsetHeight } = area;
    svg.setAttribute("width", offsetWidth - 2);
    svg.setAttribute("height", offsetHeight - 2);
    const rect = (element) => {
      const r = element.getBoundingClientRect(), x = r.left - base.left + scroll.scrollLeft, y = r.top - base.top + scroll.scrollTop;
      return { left: x, right: x + r.width, top: y, bottom: y + r.height, middle: x + r.width / 2, center: y + r.height / 2 };
    };
    const word = (place, name) => [...place.content.children].find((e) => e.dataset.variable === name);
    const done = new Set();
    for (const [[fromFile, fromLine, fromName], [toFile, toLine, toName]] of flows) {
      const from = `${fromFile} ${fromName}`, to = `${toFile} ${toName}`;
      if (!step.files.includes(fromFile) || !step.files.includes(toFile) || !kindOf(from) || !kindOf(to)) continue;
      const start = lines.get(`${fromFile} ${fromLine}`), end = lines.get(`${toFile} ${toLine}`);
      const a = rect(word(start, from)), b = rect(word(end, to));
      const color = kindOf(from) === "cf-hostile" && kindOf(to) === "cf-hostile" ? "cf-hostile" : "cf-depends";
      let path, head;                                      // the tip points down, right or up
      if (fromFile === toFile && fromLine === toLine) {
        const high = Math.min(18, 11 + Math.abs(a.middle - b.middle) / 20);
        path = `M${a.middle} ${a.top + 1} C${a.middle} ${a.top - high} ${b.middle} ${b.top - high} ${b.middle} ${b.top - 5}`;
        head = [b.middle, b.top + 1, "down"];
      } else if (fromFile === toFile) {
        const up = b.center < a.center, y1 = up ? a.top + 1 : a.bottom - 1, y2 = up ? b.bottom + 5 : b.top - 5;
        path = `M${a.middle} ${y1} C${a.middle} ${(y1 + y2) / 2} ${b.middle} ${(y1 + y2) / 2} ${b.middle} ${y2}`;
        head = [b.middle, up ? y2 - 5 : y2 + 5, up ? "up" : "down"];
      } else {
        const beside = rect(end.line).left > rect(start.line).right;
        const once = `${fromFile} ${fromLine} ${toFile} ${toLine}`;      // two arguments of a call: one arrow
        if (beside && done.has(once)) continue;
        done.add(once);
        if (beside) {
          const x1 = rect(start.content).right + 4, x2 = rect(end.line).left - 2, bend = Math.min(60, (x2 - x1) / 2);
          path = `M${x1} ${a.center} C${x1 + bend} ${a.center} ${x2 - bend} ${b.center} ${x2 - 5} ${b.center}`;
          head = [x2 + 3, b.center, "right"];
        } else {
          path = `M${a.middle} ${a.bottom - 3} C${a.middle} ${(a.bottom + b.top) / 2} ${b.middle} ${(a.bottom + b.top) / 2} ${b.middle} ${b.top}`;
          head = [b.middle, b.top + 4, "down"];
        }
      }
      const className = `${color}${latest.has(to) ? " cf-latest" : ""}`;
      const make = (tag, attributes) => {
        const element = document.createElementNS(svg.namespaceURI, tag);
        for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
        svg.append(element);
      };
      make("path", { class: `cf-arrow ${className}`, d: path });
      const [x, y, direction] = head;
      const shape = { down: `${x},${y} ${x - 4},${y - 7} ${x + 4},${y - 7}`, up: `${x},${y} ${x - 4},${y + 7} ${x + 4},${y + 7}`,
        right: `${x},${y} ${x - 8},${y - 5} ${x - 8},${y + 5}` }[direction];
      make("polygon", { class: `cf-head ${color}`, points: shape });
    }
  }

  /* On small screens the files scroll: the point of the step must be visible. */
  function reveal() {
    const wanted = step.at.length ? step.at.map((a) => lines.get(a).line) : [...area.querySelectorAll(".cf-latest")];
    if (!wanted.length || scroll.scrollHeight <= scroll.clientHeight + 1) return void (scroll.scrollTop = 0);
    const base = scroll.getBoundingClientRect().top - scroll.scrollTop, places = wanted.map((e) => e.getBoundingClientRect());
    const top = Math.min(...places.map((r) => r.top)) - base, bottom = Math.max(...places.map((r) => r.bottom)) - base;
    scroll.scrollTop = Math.min(top - 8, (top + bottom - scroll.clientHeight) / 2);
  }
  const refresh = () => { drawArrows(); reveal(); };
  new ResizeObserver(refresh).observe(scroll);
  document.fonts.ready.then(refresh);

  function show(number) {
    step = steps[number - 1];
    const before = steps[number - 2], same = before && before.files.join() === step.files.join();
    if (step.files.join() !== shown) showFiles(step.files);
    const old = (name, field) => same && before[field].includes(name);
    latest = new Set([...step.reach.filter((n) => !old(n, "reach")), ...step.hostile.filter((n) => !old(n, "hostile"))]);
    for (const word of area.querySelectorAll(".cf-variable")) {
      const name = word.dataset.variable;
      word.className = `cf-variable ${kindOf(name)}${latest.has(name) ? " cf-latest" : ""}`;
    }
    for (const [name, { line }] of lines) line.classList.toggle("cf-current", step.at.includes(name));
    const count = step.hostile.length ? step.hostile : step.reach;
    const modules = new Set(count.map((n) => n.split(" ")[0])).size;
    source.classList.toggle("cf-hostile-source", step.hostile.length > 0);
    source.style.visibility = step.source ? "" : "hidden";
    origin.textContent = step.source;
    status.classList.toggle("cf-waiting", !count.length);
    status.replaceChildren();
    if (!count.length) status.textContent = texts.waiting;
    else {
      const several = (n, name) => `${n} ${name}${n === 1 ? "" : "s"}`;
      add(status, "cf-label", `${step.hostile.length ? texts.hostile : texts.depends} `, "span");
      status.append(`${several(count.length, "variable")} in ${several(modules, "module")}`);
    }
    text.innerHTML = step.explain;
    text.scrollTop = 0;
    refresh();
  }
  return { titles: steps.map((s) => s.title), show, stage: source, parts };
};
