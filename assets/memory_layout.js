/* Draws memory layouts. The content of the memory at every step comes from kind.py. */
StepByStep.kinds["memory-layout"] = (container, data) => {
  const { parts, steps, row, pages, colors } = data;
  const add = (parent, className, text = "", tag = "div") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };
  for (const [name, color] of Object.entries(colors)) container.style.setProperty(`--${name}`, color);

  const main = add(container, "ml-main");
  const panel = (name, title) => {
    const box = add(main, `ml-panel ml-${name}`);
    add(box, "ml-caption", title);
    return box;
  };
  const code = add(panel("program", "C program"), "ml-scroll");
  const memoryPanel = panel("memory", "Data section (imaginary addresses)");
  const caption = memoryPanel.firstChild;
  const input = add(memoryPanel, "ml-input");
  const shows = add(memoryPanel, "ml-shows");
  const functionsBox = add(memoryPanel, "ml-functions");
  const memory = add(memoryPanel, "ml-grid");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "ml-arrows");
  memoryPanel.append(svg);
  const page = add(memoryPanel, "ml-page");
  const text = add(container, "ml-text");
  text.setAttribute("aria-live", "polite");
  const explain = add(text, "");

  let shown = null, lines = [], bytes = [], labels = [], rest, names = [], functions = [];

  /* The parts that change only from one part to another. */
  function showPart(number) {
    shown = number;
    const { program, variables, start, hex, mark, functions: known } = parts[number];
    const own = steps.filter((s) => s.part === number);
    input.hidden = !own.some((s) => s.input.length);
    names = [...new Set(own.flatMap((s) => Object.keys(s.shows)))];      // each row has its place from the beginning
    code.replaceChildren();
    lines = program.map((parts) => {
      const line = add(code, "ml-line");
      for (const [part, role] of parts) add(line, role ? `ml-${role}` : "", part, "span");
      return line;
    });
    if (lines[mark.line]) add(lines[mark.line], "ml-mark", `◀ ${mark.text}`, "span");
    functionsBox.replaceChildren();
    /* With the functions, the panel contains two regions of the memory, each with its title.
       The input is not in memory: it goes near the program that reads it. */
    const regions = Object.keys(known).length > 0;
    memoryPanel.classList.toggle("ml-regions", regions);
    if (regions) {
      add(functionsBox, "ml-caption", "Code (imaginary addresses)");
      functionsBox.after(caption);
      code.after(shows, input);
    } else {
      memoryPanel.prepend(caption, input, shows);
    }
    functions = Object.entries(known).map(([name, place]) => {
      const line = add(functionsBox, "ml-function");
      add(line, "ml-address", `0x${place.toString(16)}`, "span");
      const text = add(line, "ml-function-name", `${name}()`, "span");
      add(text, "ml-running", "executing", "span");
      return { name, line, text };
    });
    memory.replaceChildren();
    bytes = [];
    const end = Math.max(...variables.map((v) => v.first + v.size));
    container.style.setProperty("--rows", Math.ceil(end / row) + 1);
    const at = (element, line, column, span = 1) => {
      element.style.gridArea = `${line + 1} / ${column} / span ${span}`;
      return element;
    };
    for (let i = 0; i < end; i += row) at(add(memory, "ml-address", hex ? `0x${(start + i).toString(16)}` : start + i), i / row, 1);
    for (let i = 0; i < end; i++) bytes[i] = at(add(memory, "ml-byte"), Math.floor(i / row), 2 + (i % row));
    labels = variables.map(({ name, first, size, role }) => {
      for (let i = first; i < first + size; i++) {
        bytes[i].classList.add(`ml-${role}`);
        if (i - first < row) bytes[i].classList.add("ml-first");   // border above the variable
      }
      const line = Math.floor(first / row);
      const label = at(add(memory, `ml-label ml-${role}`), line, 2 + row, Math.ceil((first + size) / row) - line);
      add(label, "ml-name", name, "span");
      const value = add(label, "ml-value", "", "span");
      add(label, "ml-running", "executing", "span");
      return value;
    });
    rest = at(add(memory, "ml-rest", "..."), Math.ceil(end / row), 2);
    rest.style.gridColumnEnd = `span ${row}`;
  }

  let step = steps[0];
  function reveal() {
    const line = lines[step.line];
    if (!line) return;
    const top = line.offsetTop, bottom = top + line.offsetHeight;
    if (top < code.scrollTop || bottom > code.scrollTop + code.clientHeight) {
      code.scrollTop = (top + bottom - code.clientHeight) / 2;
    }
  }

  /* From each function pointer to what it points to: a function, or a variable that contains code. The lane is on the right. */
  function drawArrows() {
    svg.replaceChildren();
    if (!step.arrows.length || pages[step.page]) return;
    const base = memoryPanel.getBoundingClientRect();
    const end = (element) => {                       // the point on the right of the last visible word
      const boxes = [...element.querySelectorAll("span"), element.matches("span") ? element : null]
        .filter((e) => e?.getClientRects().length).map((e) => e.getBoundingClientRect());
      const right = Math.max(...boxes.map((r) => r.right)), r = element.getBoundingClientRect();
      return { x: right - base.left - memoryPanel.clientLeft + 5, y: (r.top + r.bottom) / 2 - base.top - memoryPanel.clientTop };
    };
    const targets = step.arrows.map((a) => (a.function === null ? end(labels[a.variable].parentNode) : end(functions[a.function].text)));
    const starts = step.arrows.map((a) => end(labels[a.from].parentNode));
    const lane = Math.max(...[...targets, ...starts, ...labels.map((l) => end(l.parentNode))].map((p) => p.x)) + 14;
    step.arrows.forEach(({ hostile }, i) => {
      const from = starts[i], to = targets[i], x = lane + 9 * i, r = 6, up = to.y < from.y ? -1 : 1;
      const make = (tag, className, attributes) => {
        const element = document.createElementNS(svg.namespaceURI, tag);
        element.setAttribute("class", `${className}${hostile ? " ml-hostile" : ""}`);
        for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
        svg.append(element);
      };
      make("path", "ml-arrow", { d: `M${from.x} ${from.y} H${x - r} Q${x} ${from.y} ${x} ${from.y + up * r} V${to.y - up * r} Q${x} ${to.y} ${x - r} ${to.y} H${to.x + 7}` });
      make("polygon", "ml-arrow-head", { points: `${to.x},${to.y} ${to.x + 9},${to.y - 5} ${to.x + 9},${to.y + 5}` });
    });
  }
  const refresh = () => { reveal(); drawArrows(); };
  new ResizeObserver(refresh).observe(main);
  document.fonts.ready.then(refresh);

  function show(number, moving) {
    step = steps[number - 1];
    container.classList.toggle("ml-still", !moving || step.part !== shown);
    if (step.part !== shown) showPart(step.part);
    const shownPage = pages[step.page];                 // it takes the place of the memory, only in this step
    memoryPanel.classList.toggle("ml-paged", !!shownPage);
    caption.textContent = shownPage?.title ?? parts[step.part].title;
    page.replaceChildren();
    for (const { type, parts } of shownPage?.lines ?? []) {
      const line = add(page, `ml-page-${type}`);
      for (const [part, important, style] of parts) {
        add(line, `${style && `ml-${style}`} ${important && step.highlight ? "ml-important" : ""}`.trim(), part, "span");
      }
    }
    const sources = Object.entries(shownPage?.sources ?? {});
    if (sources.length) {
      const line = add(page, "ml-page-source", "Summary. Original: ");
      sources.forEach(([name, address], i) => {
        if (i) line.append(", ");
        Object.assign(add(line, "", name, "a"), { href: address, target: "_blank", rel: "noopener" });
      });
    }
    page.scrollTop = 0;
    lines.forEach((line, i) => line.classList.toggle("ml-current", i === step.line));
    bytes.forEach((byte, i) => {
      const order = step.changed.indexOf(i);
      byte.textContent = step.bytes[i];
      byte.style.setProperty("--order", Math.max(order, 0));
      byte.classList.toggle("ml-changed", order >= 0);
      byte.classList.toggle("ml-corrupted", step.corrupted.includes(i));
      byte.classList.toggle("ml-empty", step.bytes[i] === "\\0" && order < 0);
    });
    labels.forEach((label, i) => {
      const { first, size } = parts[step.part].variables[i];
      label.textContent = step.meanings[i] || `= ${step.values[i]}`;
      label.parentNode.classList.toggle("ml-executed", step.executes === parts[step.part].variables[i].name);
      label.parentNode.classList.toggle("ml-hostile", step.arrows.some((a) => a.hostile));
      label.classList.toggle("ml-corrupted", step.corrupted.some((n) => n >= first && n < first + size));
    });
    bytes.forEach((byte, i) => {
      byte.classList.toggle("ml-read", step.read.includes(i));
      byte.classList.toggle("ml-leaked", step.read.includes(i) && i >= step.bound);
    });
    rest.textContent = step.beyond || "...";
    rest.classList.toggle("ml-corrupted", !!step.beyond);
    shows.replaceChildren();
    for (const name of names) {
      const line = add(shows, "ml-show"), row = step.shows[name];
      add(line, "ml-input-name", name, "span");
      row?.bytes.forEach((byte, i) => add(line, i >= row.bound ? "ml-leaked" : "", byte, "span"));
      if (row?.note) add(line, "ml-note", row.note, "span");
      line.classList.toggle("ml-not-yet", !row);
    }
    for (const { name, line } of functions) {
      line.classList.toggle("ml-executed", step.executes === name);
      line.classList.toggle("ml-hostile", step.arrows.some((a) => a.hostile));
    }
    code.classList.toggle("ml-attacked", step.attacked);
    input.replaceChildren();
    add(input, "ml-input-name", "Input", "span");
    if (!step.input.length) add(input, "ml-none", "none yet", "span");
    if (step.code) add(input, `${step.written ? "ml-done" : "ml-waiting"} ml-code`, `${step.code} bytes of code`, "span");
    [...step.input, "\\n"].forEach((byte, i, all) => {
      if (i < step.code) return;
      if (all.length > 1) add(input, i < step.written ? "ml-done" : "ml-waiting", byte, "span");
    });
    explain.innerHTML = step.explain;
    text.scrollTop = 0;
    refresh();
  }
  return { titles: steps.map((s) => `${parts[s.part].name}: ${s.title}`), show, stage: memoryPanel,
    parts: parts.map(({ name }, i) => ({ name, step: steps.findIndex((s) => s.part === i) + 1 })) };
};
