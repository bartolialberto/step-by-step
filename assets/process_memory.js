/* Draws a program, its file and the memory of its process. What each step contains comes from kind.py. */
StepByStep.kinds["process-memory"] = (container, data) => {
  const { programs, steps, parts, texts, colors } = data;
  const add = (parent, className, text = "", tag = "div") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };
  const drawing = (parent) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "pm-arrows");
    parent.append(svg);
    return svg;
  };
  const shape = (svg, tag, attributes) => {
    const element = document.createElementNS(svg.namespaceURI, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    svg.append(element);
  };
  for (const [name, color] of Object.entries(colors)) container.style.setProperty(`--${name}`, color);

  const main = add(container, "pm-main");
  const left = add(main, "pm-panel pm-left");
  const title = add(left, "pm-caption");
  const code = add(left, "pm-scroll");
  const stage = add(main, "pm-panel pm-stage");
  const disk = add(stage, "pm-column pm-disk"), memory = add(stage, "pm-column pm-memory");
  const svg = drawing(stage);
  const rule = add(main, "pm-panel pm-rule");
  const both = add(container, "pm-panel pm-both");
  const text = add(container, "pm-text");
  text.setAttribute("aria-live", "polite");

  let step = steps[0], places = {}, pairs = [];

  function addProgram(parent, { program }) {
    return program.map((pieces) => {
      const line = add(parent, "pm-line");
      for (const [t, role] of pieces) add(line, role ? `pm-${role}` : "", t, "span");
      return line;
    });
  }

  function addArea(parent, key, name, rights, contents) {
    const row = add(parent, "pm-row"), lane = add(row, "pm-lane");
    const area = places[key] = add(row, `pm-area${contents ? "" : " pm-free"}`);
    const head = add(area, "pm-head");
    add(head, "", contents ? name : texts.free, "span");
    if (contents && rights) add(head, "pm-rights", rights, "b");
    const cell = add(area, "pm-contents");
    if (contents && !contents.length) add(cell, "pm-content pm-empty", texts.empty);
    for (const { text: t, style } of contents ?? []) add(cell, `pm-content${style ? ` pm-${style}` : ""}`, t);
    return { lane, area };
  }

  function addScanner(parent, target) {                 // its place is always there: nothing moves
    const box = add(parent, "pm-scanner"), scan = step.scan?.[0] === target && step.scan;
    parent.classList.toggle("pm-scanned", Boolean(scan));
    if (!scan) return;
    add(box, "", `🔍 ${texts.scanner}:`, "span");
    add(box, `pm-result pm-${scan[1]}`, scan[2] ?? texts[scan[1]], "b");
  }

  function addFile(parent, { file, contents }) {
    add(parent, "pm-caption pm-paper", texts.file);
    const page = add(parent, "pm-file");
    page.hidden = !Object.keys(step.disk).length;
    add(page, "pm-file-name", file);
    for (const [id, name] of Object.entries(contents)) if (step.disk[id]) addArea(page, `disk ${id}`, name, "", step.disk[id]);
  }

  function addProcess(parent, id, { processes, areas }) {
    const column = add(parent, "pm-column pm-process"), state = step.state[id];
    const head = add(column, "pm-process-head pm-chip");
    add(head, "", id, "b");
    add(head, "pm-file-name", processes[id], "span");
    if (!state) return void add(column, "pm-space pm-absent").append(Object.assign(document.createElement("div"), { className: "pm-none", textContent: texts.none }));
    add(column, `pm-state pm-${state}`, texts[state]);
    const space = add(column, "pm-space");
    for (const { id: key, title: name, rights } of areas) {
      if (key.split(" ")[0] !== id) continue;
      const { area } = addArea(space, key, name, rights, step.memory[key]);
      area.classList.toggle("pm-executing", step.executing.includes(key));
      area.classList.toggle("pm-changed", step.changed.includes(key));
    }
  }

  /* Two processes, and the file between them: what goes from one to the other never crosses a process. */
  function drawProcesses(program) {
    const ids = Object.keys(program.processes);
    memory.style.setProperty("--columns", ids.length + (program.file ? 1 : 0));
    addProcess(memory, ids[0], program);
    if (program.file) {
      const middle = add(memory, "pm-column pm-disk");
      addFile(middle, program);
      if (program.section) {
        const { area } = addArea(middle, "section", program.section, "", step.memory.section);
        area.parentNode.classList.add("pm-section");
        area.firstChild.firstChild.classList.add("pm-chip");
        area.parentNode.style.visibility = step.memory.section ? "" : "hidden";
        area.classList.toggle("pm-changed", step.changed.includes("section"));
      }
      addScanner(middle, "disk");
    }
    if (ids[1]) addProcess(memory, ids[1], program);
  }

  function drawRule() {
    rule.hidden = !step.verdicts;
    rule.replaceChildren();
    if (!step.verdicts) return;
    const listed = step.rule.length > 0, head = add(rule, "pm-rule-row pm-rule-head");
    rule.classList.toggle("pm-short", !listed);
    add(head, "pm-caption", texts.rule);
    add(head, "", texts.allocates);
    if (listed) add(head, "", `AND ${texts.unlisted} (${step.rule.join(", ")}, ...)`);
    add(head, "");
    for (const { name, allocates, unlisted } of step.verdicts) {
      const row = add(rule, "pm-rule-row"), alert = allocates && unlisted;
      add(row, "pm-file-name", name);
      add(row, `pm-mark${allocates ? " pm-yes" : ""}`, allocates ? "✔" : "✘");
      if (listed) add(row, `pm-mark${unlisted ? " pm-yes" : ""}`, unlisted ? "✔" : "✘");
      add(add(row, ""), `pm-verdict${alert ? " pm-alert" : ""}`, alert ? texts.raised : texts.silent, "b");
    }
  }

  function drawStage() {
    const program = programs[step.part], { areas } = program;
    places = {};
    disk.replaceChildren();
    memory.replaceChildren();
    drawRule();
    main.classList.toggle("pm-ruled", Boolean(step.verdicts));
    stage.classList.toggle("pm-many", Boolean(program.processes));
    disk.hidden = Boolean(program.processes);
    memory.classList.remove("pm-scanned");
    if (program.processes) return drawProcesses(program);
    addFile(disk, program);
    addScanner(disk, "disk");
    const exists = Object.keys(step.memory).length > 0;
    add(memory, "pm-caption pm-chip", texts.memory);
    const space = add(memory, "pm-space");
    space.classList.toggle("pm-absent", !exists);
    if (!exists) add(space, "pm-none", texts.none);
    else for (const { id, title: name, rights } of areas) {
      const { lane, area } = addArea(space, id, name, rights, step.memory[id]);
      if (step.pointers[id]) add(lane, "pm-pointer", step.pointers[id]);
      if (step.executing.includes(id)) {
        add(lane, "pm-running", texts.executing);
        area.classList.add("pm-executing");
      }
      area.classList.toggle("pm-changed", step.changed.includes(id));
    }
    addScanner(memory, "memory");
  }

  /* From a column to another one: straight on, and then up or down just before the end. Inside a column, straight down. */
  function drawElbow(a, b, style) {
    if (a.left < b.right && b.left < a.right) {
      const x = (Math.max(a.left, b.left) + Math.min(a.right, b.right)) / 2;
      shape(svg, "path", { class: `pm-arrow${style}`, d: `M${x} ${a.bottom} V${b.top - 7}` });
      return shape(svg, "polygon", { class: `pm-tip${style}`, points: `${x},${b.top} ${x - 5},${b.top - 9} ${x + 5},${b.top - 9}` });
    }
    const way = b.left > a.left ? 1 : -1, start = way > 0 ? a.right : a.left, end = way > 0 ? b.left : b.right;
    const x = end - way * 17, y = b.center, up = Math.sign(y - a.center), r = Math.min(6, Math.abs(y - a.center) / 2);
    shape(svg, "path", { class: `pm-arrow${style}`, d: `M${start} ${a.center} H${x - way * r} Q${x} ${a.center} ${x} ${a.center + up * r} V${y - up * r} Q${x} ${y} ${x + way * r} ${y} H${end - way * 7}` });
    shape(svg, "polygon", { class: `pm-tip${style}`, points: `${end},${y} ${end - way * 9},${y - 5} ${end - way * 9},${y + 5}` });
  }

  /* From the file, the arrows go straight to the memory. Inside the memory, they are in the lane on its right. */
  function drawArrows() {
    svg.replaceChildren();
    const base = stage.getBoundingClientRect();
    const place = (name) => {
      const r = places[name].getBoundingClientRect(), x = base.left + stage.clientLeft, y = base.top + stage.clientTop;
      return { left: r.left - x, right: r.right - x, top: r.top - y, bottom: r.bottom - y, center: (r.top + r.bottom) / 2 - y };
    };
    for (const [from, to] of step.arrows) {
      const a = place(from), b = place(to), contents = (from.startsWith("disk ") ? step.disk[from.slice(5)] : step.memory[from]) ?? [];
      const style = contents.some((c) => c.style === "hostile" || c.style === "hidden") ? " pm-hostile" : contents.some((c) => c.style === "legitimate") ? " pm-legitimate" : "";
      if (programs[step.part].processes) {
        drawElbow(a, b, style);
        continue;
      }
      const straight = from.startsWith("disk "), x = a.right + 15, r = 6, down = b.center > a.center ? 1 : -1;
      shape(svg, "path", { class: `pm-arrow${style}`, d: straight
        ? `M${a.right} ${a.center} C${(a.right + b.left) / 2} ${a.center} ${(a.right + b.left) / 2} ${b.center} ${b.left - 7} ${b.center}`
        : `M${a.right} ${a.center} H${x - r} Q${x} ${a.center} ${x} ${a.center + down * r} V${b.center - down * r} Q${x} ${b.center} ${x - r} ${b.center} H${b.right + 7}` });
      const tip = straight ? b.left : b.right, back = straight ? -9 : 9;
      shape(svg, "polygon", { class: `pm-tip${style}`, points: `${tip},${b.center} ${tip + back},${b.center - 5} ${tip + back},${b.center + 5}` });
    }
  }

  function drawBoth() {
    both.replaceChildren();
    both.classList.toggle("pm-plain", step.plain);
    const listings = step.compare.map((n) => {
      const side = add(both, "pm-side");
      add(side, "pm-caption", step.plain ? programs[n].file : programs[n].title);   // a detector knows only the name
      return addProgram(side, programs[n]);
    });
    pairs = step.pairs.map((rows, i) => rows.map((row, side) => {
      const line = listings[side][row];
      line.classList.add("pm-paired");
      line.dataset.pair = i + 1;
      return line;
    }));
    drawing(both);
  }
  function drawPairs() {
    const lines = both.querySelector("svg");
    lines.replaceChildren();
    const base = both.getBoundingClientRect();
    for (const [a, b] of pairs) {
      const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(), x = base.left + both.clientLeft, y = base.top + both.clientTop;
      shape(lines, "path", { class: "pm-pair", d: `M${p.right - x} ${(p.top + p.bottom) / 2 - y} L${q.left - x} ${(q.top + q.bottom) / 2 - y}` });
    }
  }

  let lines = [], shown = -1;
  const refresh = () => {
    if (step.compare) return drawPairs();
    drawArrows();
    const first = lines[step.lines[0]], last = lines[step.lines.at(-1)];
    code.scrollTop = first ? Math.min(first.offsetTop - 4, (first.offsetTop + last.offsetTop + last.offsetHeight - code.clientHeight) / 2) : 0;
  };
  new ResizeObserver(refresh).observe(container);
  document.fonts.ready.then(refresh);

  function show(number) {
    step = steps[number - 1];
    if (step.part !== shown) {
      shown = step.part;
      code.replaceChildren();
      title.textContent = programs[shown].title;
      lines = addProgram(code, programs[shown]);
    }
    lines.forEach((line, i) => line.classList.toggle("pm-current", step.lines.includes(i)));
    main.hidden = Boolean(step.compare);
    both.hidden = !step.compare;
    if (step.compare) drawBoth();
    else drawStage();
    text.innerHTML = step.explain;
    text.scrollTop = 0;
    refresh();
  }
  return { titles: steps.map((s) => s.title), show, stage, parts };
};
