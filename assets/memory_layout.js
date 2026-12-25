/* Draws memory layouts. The content of the memory at every step comes from kind.py. */
StepByStep.kinds["memory-layout"] = (container, data) => {
  const { parts, steps, row, pages, start, colors } = data;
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
  const input = add(memoryPanel, "ml-input");
  const shows = add(memoryPanel, "ml-shows");
  const memory = add(memoryPanel, "ml-grid");
  const page = add(memoryPanel, "ml-page");
  const text = add(container, "ml-text");
  text.setAttribute("aria-live", "polite");
  const explain = add(text, "");

  let shown = null, lines = [], bytes = [], labels = [], rest, names = [];

  /* The parts that change only from one part to another. */
  function showPart(number) {
    shown = number;
    const { program, variables } = parts[number];
    const own = steps.filter((s) => s.part === number);
    input.hidden = !own.some((s) => s.input.length);
    names = [...new Set(own.flatMap((s) => Object.keys(s.shows)))];      // each row has its place from the beginning
    code.replaceChildren();
    lines = program.map((parts) => {
      const line = add(code, "ml-line");
      for (const [part, role] of parts) add(line, role ? `ml-${role}` : "", part, "span");
      return line;
    });
    memory.replaceChildren();
    bytes = [];
    const end = Math.max(...variables.map((v) => v.first + v.size));
    container.style.setProperty("--rows", Math.ceil(end / row) + 1);
    const at = (element, line, column, span = 1) => {
      element.style.gridArea = `${line + 1} / ${column} / span ${span}`;
      return element;
    };
    for (let i = 0; i < end; i += row) at(add(memory, "ml-address", start + i), i / row, 1);
    for (let i = 0; i < end; i++) bytes[i] = at(add(memory, "ml-byte"), Math.floor(i / row), 2 + (i % row));
    labels = variables.map(({ name, first, size, role }) => {
      for (let i = first; i < first + size; i++) {
        bytes[i].classList.add(`ml-${role}`);
        if (i - first < row) bytes[i].classList.add("ml-first");   // border above the variable
      }
      const line = Math.floor(first / row);
      const label = at(add(memory, `ml-label ml-${role}`), line, 2 + row, Math.ceil((first + size) / row) - line);
      add(label, "ml-name", name, "span");
      return add(label, "ml-value", "", "span");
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
  new ResizeObserver(reveal).observe(main);

  function show(number, moving) {
    step = steps[number - 1];
    container.classList.toggle("ml-still", !moving || step.part !== shown);
    if (step.part !== shown) showPart(step.part);
    const shownPage = pages[step.page];                 // it takes the place of the memory, only in this step
    memoryPanel.classList.toggle("ml-paged", !!shownPage);
    memoryPanel.querySelector(".ml-caption").textContent = shownPage?.title ?? parts[step.part].title;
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
      label.textContent = `= ${step.values[i]}`;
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
    input.replaceChildren();
    add(input, "ml-input-name", "Input", "span");
    if (!step.input.length) add(input, "ml-none", "none yet", "span");
    [...step.input, "\\n"].forEach((byte, i, all) => {
      if (all.length > 1) add(input, i < step.written ? "ml-done" : "ml-waiting", byte, "span");
    });
    explain.innerHTML = step.explain;
    text.scrollTop = 0;
    reveal();
  }
  return { titles: steps.map((s) => `${parts[s.part].name}: ${s.title}`), show, stage: memoryPanel,
    parts: parts.map(({ name }, i) => ({ name, step: steps.findIndex((s) => s.part === i) + 1 })) };
};
