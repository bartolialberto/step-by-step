/* Draws a program, the files and the memory of one or two processes. What each step contains comes from kind.py. */
StepByStep.kinds["process-memory"] = (container, data) => {
  const { programs, scenes, steps, parts, texts, colors } = data;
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
  const title = add(left, "pm-caption"), status = add(left, "pm-status");
  const code = add(left, "pm-scroll");
  const stage = add(main, "pm-stage");                    // two sections, always in the same place: files above, memory below
  const files = add(stage, "pm-section pm-files"), memory = add(stage, "pm-section pm-memory");
  add(files, "pm-caption pm-paper", texts.files);
  add(memory, "pm-caption pm-chip", texts.memory);
  const sheets = add(files, "pm-sheets"), scanner = add(files, "pm-scanner"), columns = add(memory, "pm-columns");
  const svg = drawing(stage);
  const rule = add(main, "pm-panel pm-rule");
  const both = add(container, "pm-panel pm-both");
  const text = add(container, "pm-text");
  text.setAttribute("aria-live", "polite");

  let step = steps[0], places = {}, pairs = [];
  const owner = (name) => name.split(" ")[0];

  function addProgram(parent, { program }) {
    return program.map((pieces) => {
      const line = add(parent, "pm-line");
      for (const [t, role] of pieces) add(line, role ? `pm-${role}` : "", t, "span");
      return line;
    });
  }

  function addContents(parent, contents) {
    const cell = add(parent, "pm-contents");
    if (contents && !contents.length) add(cell, "pm-content pm-empty", texts.empty);
    for (const { text: t, style } of contents ?? []) add(cell, `pm-content${style ? ` pm-${style}` : ""}`, t);
  }

  function addArea(parent, key, name, rights = "") {
    const contents = step.memory[key], area = places[key] = add(parent, `pm-area${contents ? "" : " pm-free"}`);
    const head = add(area, "pm-head");
    add(head, "", contents ? name : texts.free, "span");
    if (step.executing.includes(key)) add(add(head, "pm-executing", "►", "b"), "", ` ${texts.executing}`, "span");
    if (contents && rights) add(head, "pm-rights", rights, "b");
    addContents(area, contents);
    area.classList.toggle("pm-changed", step.changed.includes(key));
    if (step.pointers[key]) add(area, "pm-pointer", step.pointers[key]);
    return area;
  }

  function drawFiles(scene) {
    sheets.replaceChildren();
    for (const [id, name] of Object.entries(scene.files)) {
      const sheet = places[id] = add(sheets, "pm-file"), own = Object.entries(scene.contents).filter(([key]) => owner(key) === id);
      sheet.classList.toggle("pm-gone", !own.some(([key]) => step.disk[key]));       // its place remains: nothing moves
      add(sheet, "pm-file-name", name);
      for (const [key, label] of own) {
        const piece = places[key] = add(sheet, "pm-piece");
        add(piece, "pm-head", label);
        addContents(piece, step.disk[key]);
      }
      if (step.scan?.[0] === id) sheet.classList.add("pm-look", `pm-look-${step.scan[1]}`);
    }
    scanner.replaceChildren();
    scanner.hidden = !scene.signed;
    const known = add(scanner, "pm-signatures");
    if (step.signatures.length) add(known, "", `${texts.signatures}:`, "span");
    for (const t of step.signatures) add(known, "pm-signature", t, "b");
    const result = add(scanner, "pm-result");
    if (step.scan) {
      result.textContent = `🔍 ${texts[step.scan[1]]}`;
      result.classList.add(`pm-${step.scan[1]}`);
    }
  }

  function drawMemory({ processes, areas, section, pointed }) {
    columns.replaceChildren();
    columns.classList.toggle("pm-pointed", pointed);
    columns.classList.toggle("pm-three", Boolean(section));
    Object.entries(processes).forEach(([id, name], i) => {
      if (i && section) {                                  // between the two processes: it belongs to neither
        const box = add(columns, "pm-column pm-shared");
        addArea(box, "section", section).classList.toggle("pm-absent", !step.memory.section);
      }
      const column = places[`process ${id}`] = add(columns, "pm-column"), state = step.state[id], head = add(column, "pm-process-head");
      const label = places[`name ${id}`] = add(head, "pm-name");
      add(label, "", id, "b");
      add(label, "pm-file-name", name, "span");
      if (!state) return void add(column, "pm-none", texts.none);
      places[`state ${id}`] = add(head, `pm-state pm-${state}`, texts[state], "b");
      const space = add(column, "pm-space");
      for (const { id: key, title: t, rights } of areas) if (owner(key) === id) addArea(space, key, t, rights);
    });
    for (const key of step.focus?.on ?? []) places[key]?.classList.add("pm-look", `pm-look-${step.focus.result}`);
  }

  function addVerdict(parent, alert, partial = false) {
    const verdict = add(add(parent, ""), `pm-verdict${alert ? " pm-alert" : ""}`, alert === null ? "" : alert ? texts.raised : partial ? texts.pending : texts.silent, "b");
    verdict.classList.toggle("pm-partial", partial);
    verdict.classList.toggle("pm-unknown", alert === null);
  }
  function drawRule() {
    rule.hidden = !step.verdicts;
    rule.replaceChildren();
    if (!step.verdicts) return;
    const { conditions, excluded, rows, others } = step.verdicts, head = add(rule, "pm-rule-row pm-rule-head");
    const names = { allocates: texts.allocates, unlisted: `${texts.unlisted} (${excluded.join(", ")}, ...)`,
      suspended: texts.creates, removed: texts.removes, mapped: texts.maps, resumed: texts.resumes };
    rule.dataset.columns = conditions.length;
    add(head, "pm-caption", texts.rule);
    conditions.forEach((c, i) => add(head, "", `${i ? "AND " : ""}${names[c]}`));
    add(head, "");
    for (const { name, exists, marks, alert, partial } of rows) {
      const row = add(rule, "pm-rule-row");
      add(row, "pm-file-name", exists ? name : "\u00a0");
      conditions.forEach((c, i) => add(row, `pm-mark${marks?.[i] ? " pm-yes" : ""}`, marks ? (marks[i] ? "✔" : "✘") : ""));
      addVerdict(row, marks ? alert : null, partial);
    }
    for (const { name, alert } of others) {
      const row = add(rule, "pm-rule-row pm-rule-other");
      add(row, "pm-caption", name);
      addVerdict(row, alert);
    }
  }

  function drawStage() {
    const scene = scenes[step.part];
    places = {};
    drawFiles(scene);
    drawMemory(scene);
    drawRule();
    main.classList.toggle("pm-ruled", Boolean(step.verdicts));
  }

  /* Between files and memory the arrows run in the space between the two sections, and enter an area from its side:
     they never cross a process. Between two columns they run in the space between them. */
  function drawArrows() {
    svg.replaceChildren();
    const base = stage.getBoundingClientRect();
    const place = (name) => {
      const r = places[name].getBoundingClientRect();
      return { left: r.left - base.left, right: r.right - base.left, top: r.top - base.top, bottom: r.bottom - base.top,
        x: (r.left + r.right) / 2 - base.left, y: (r.top + r.bottom) / 2 - base.top };
    };
    const border = (files.getBoundingClientRect().bottom + memory.getBoundingClientRect().top) / 2 - base.top;
    step.arrows.forEach(([from, to], i) => {
      const a = place(from), b = place(to), contents = step.disk[from] ?? step.memory[from] ?? [], up = to in step.disk, down = from in step.disk;
      const style = contents.some((c) => c.style === "hostile" || c.style === "hidden") ? " pm-hostile" : contents.some((c) => c.style === "legitimate") ? " pm-legitimate" : "";
      const line = (d) => shape(svg, "path", { class: `pm-arrow${style}`, d });
      const tip = (x, y, dx, dy) => shape(svg, "polygon", { class: `pm-tip${style}`, points: `${x},${y} ${x - dx * 9 - dy * 5},${y - dy * 9 - dx * 5} ${x - dx * 9 + dy * 5},${y - dy * 9 + dx * 5}` });
      const gap = Math.min(13, a.left), lane = border + (i ? 3 : -3);
      if (down && to === "section") {
        line(`M${a.x} ${a.bottom} V${lane} H${b.x} V${b.top - 7}`);
        tip(b.x, b.top, 0, 1);
      } else if (down) {                                   // the second arrow enters from the other side
        const side = i ? 1 : -1, edge = side > 0 ? b.right : b.left, x = edge + side * gap;
        line(`M${a.x} ${a.bottom} V${lane} H${x} V${b.y} H${edge + side * 7}`);
        tip(edge, b.y, -side, 0);
      } else if (up) {
        const x = a.right + gap;
        line(`M${a.right} ${a.y} H${x} V${lane} H${b.x} V${b.bottom + 7}`);
        tip(b.x, b.bottom, 0, -1);
      } else if (a.left < b.right && b.left < a.right) {   // inside a process: in the space on its right
        line(`M${a.right} ${a.y} H${a.right + gap} V${b.y} H${b.right + 7}`);
        tip(b.right, b.y, -1, 0);
      } else {
        const way = b.left > a.left ? 1 : -1, start = way > 0 ? a.right : a.left, end = way > 0 ? b.left : b.right;
        line(`M${start} ${a.y} H${end - way * 14} V${b.y} H${end - way * 7}`);
        tip(end, b.y, way, 0);
      }
    });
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

  /* The program: on file, or executed by a process, with one line highlighted. */
  let lines = [], shown = null;
  function drawProgram() {
    const { title: name, file, process } = programs[step.program];
    if (step.program !== shown) {
      shown = step.program;
      code.replaceChildren();
      title.textContent = name;
      lines = addProgram(code, programs[shown]);
    }
    left.classList.toggle("pm-runs", step.running);
    status.className = `pm-status ${step.running ? "pm-chip" : "pm-paper"}`;
    status.textContent = step.running ? texts.executed.replace("{}", `${process}, ${scenes[step.part].processes[process]}`) : texts.on_file.replace("{}", file);
    lines.forEach((line, i) => line.classList.toggle("pm-current", i === step.line));
  }

  const refresh = () => {
    if (step.compare) return drawPairs();
    drawArrows();
    const line = lines[step.line];
    code.scrollTop = line ? line.offsetTop + (line.offsetHeight - code.clientHeight) / 2 : 0;
  };
  new ResizeObserver(refresh).observe(container);
  document.fonts.ready.then(refresh);

  function show(number) {
    step = steps[number - 1];
    main.hidden = Boolean(step.compare);
    both.hidden = !step.compare;
    if (step.compare) drawBoth();
    else {
      drawProgram();
      drawStage();
    }
    text.innerHTML = step.explain;
    text.scrollTop = 0;
    refresh();
  }
  return { titles: steps.map((s) => s.title), show, stage: memory, parts };
};
