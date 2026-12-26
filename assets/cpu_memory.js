/* Draws the CPU above the memory. What each step contains comes from kind.py. */
StepByStep.kinds["cpu-memory"] = (container, data) => {
  const { program, steps, parts, texts, colors } = data;
  const add = (parent, className, text = "", tag = "div") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };
  for (const [name, color] of Object.entries(colors)) container.style.setProperty(`--${name}`, color);
  const style = (name) => (name ? ` cm-${name}` : "");

  const main = add(container, "cm-main");
  const left = add(main, "cm-panel cm-left");
  add(left, "cm-caption", texts.program);
  const instructionsTitle = add(left, "cm-caption", texts.instructions);
  const code = add(left, "cm-scroll");
  const lines = program.map((pieces) => {
    const line = add(code, "cm-line");
    for (const [text, role] of pieces) add(line, role ? `cm-${role}` : "", text, "span");
    return line;
  });
  const instructions = add(left, "cm-instructions", "", "ol");
  const right = add(main, "cm-panel cm-right");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "cm-arrows");
  const text = add(container, "cm-text");
  text.setAttribute("aria-live", "polite");

  let step = steps[0], cells = {};

  function addRow(name, className, parent = right) {
    const row = add(parent, `cm-row ${className}${name === "..." ? " cm-gap" : ""}`);
    if (name === "...") return void add(row, "cm-cell", "...");
    row.classList.toggle("cm-changed", step.changed.includes(name));
    add(row, `cm-name${program.flat().some(([t, role]) => t === name && role === "pointer") ? " cm-pointer" : ""}`, name);
    const cell = cells[name] = add(row, "cm-cell");
    for (const { text, style: s } of step.values[name]) add(cell, `cm-value${style(s)}`, s === "unused" ? texts.unused : text);
    const note = step.notes[name];
    if (note) add(row, `cm-note${style(note.style)}`, note.text);
  }

  function drawRows() {
    const icon = right.querySelector(".attack");              // it belongs to player.js
    right.replaceChildren();
    cells = {};
    const chip = add(right, "cm-cpu cpu-chip"), cpu = add(chip, "cm-cpu-title cpu-name", texts.cpu);
    chip.style.setProperty("--registers", step.cpu.length);
    if (step.check) {
      const [result, compared] = step.check, box = add(cpu, `cm-check${result === "valid" ? "" : " cm-hostile"}`);
      add(box, "cm-compared", compared);
      add(box, "cm-result", texts[result]);
    }
    for (const name of step.cpu) addRow(name, "cm-register", chip);
    add(right, "cm-caption cm-memory-title", texts.memory);
    if (step.bits) {
      const cell = add(add(right, "cm-row cm-bits"), "cm-cell");
      add(cell, "cm-value", "16 bits");
      add(cell, "cm-value", "48 bits");
    }
    step.memory.forEach((name, i) => addRow(name, i ? "" : "cm-first"));
    right.append(svg);
    if (icon) right.append(icon);
  }

  /* The arrows are in the lane at the left of the cells, the overflow is over them. */
  function drawArrows() {
    svg.replaceChildren();
    const base = right.getBoundingClientRect();
    const place = (name) => {
      const r = cells[name].getBoundingClientRect(), x = base.left + right.clientLeft, y = base.top + right.clientTop;
      return { left: r.left - x, right: r.right - x, top: r.top - y, bottom: r.bottom - y, center: (r.top + r.bottom) / 2 - y };
    };
    const make = (tag, attributes) => {
      const element = document.createElementNS(svg.namespaceURI, tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
      svg.append(element);
    };
    const lane = parseFloat(getComputedStyle(cells[step.cpu[0]].parentNode).gridTemplateColumns.split(" ")[1]);
    step.arrows.forEach(([from, to], i) => {
      const a = place(from), b = place(to), up = b.center < a.center ? -1 : 1;
      const x = a.left - lane * (step.arrows.length > 1 ? .45 + .35 * (i % 2) : .65), r = 5;
      const styles = step.values[from].map((v) => v.style);
      const color = styles.includes("hostile") ? " cm-hostile" : styles.length === 1 && styles[0] === "safe" ? " cm-safe" : "";
      make("path", { class: `cm-arrow${color}`, d: `M${a.left} ${a.center} H${x + r} Q${x} ${a.center} ${x} ${a.center + up * r} V${b.center - up * r} Q${x} ${b.center} ${x + r} ${b.center} H${b.left - 6}` });
      make("polygon", { class: `cm-head${color}`, points: `${b.left},${b.center} ${b.left - 8},${b.center - 5} ${b.left - 8},${b.center + 5}` });
    });
    if (step.overflow) {
      const a = place(step.overflow[0]), b = place(step.overflow[1]), x = a.right - 14, y = b.top + 3;
      make("polygon", { class: "cm-flood", points: `${x - 4},${a.bottom - 3} ${x - 4},${y + 11} ${x - 10},${y + 11} ${x},${y} ${x + 10},${y + 11} ${x + 4},${y + 11} ${x + 4},${a.bottom - 3}` });
    }
  }

  function reveal() {
    if (!step.lines.length) return void (code.scrollTop = 0);
    const first = lines[step.lines[0]], last = lines[step.lines.at(-1)];
    code.scrollTop = Math.min(first.offsetTop - 4, (first.offsetTop + last.offsetTop + last.offsetHeight - code.clientHeight) / 2);
  }
  const refresh = () => { drawArrows(); reveal(); };
  new ResizeObserver(refresh).observe(main);
  document.fonts.ready.then(refresh);

  function show(number) {
    step = steps[number - 1];
    lines.forEach((line, i) => line.classList.toggle("cm-current", step.lines.includes(i)));
    code.classList.toggle("cm-attacked", step.attacked);
    instructionsTitle.style.visibility = step.instructions.length ? "" : "hidden";
    instructions.replaceChildren();
    step.instructions.forEach(({ text, style: s }, i) => add(instructions, `${style(s)}${step.now.includes(i + 1) ? " cm-now" : ""}`, text, "li"));
    drawRows();
    text.innerHTML = step.explain;
    text.scrollTop = 0;
    refresh();
  }
  return { titles: steps.map((s) => s.title), show, stage: right, parts };
};
