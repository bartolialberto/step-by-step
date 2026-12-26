/* Draws address spaces. The state of every process at every step comes from kind.py.
   Every arrow is drawn in one layer above the whole stage: it goes from a register, an
   instruction or a piece of data to a place in memory. */
StepByStep.kinds["address-space"] = (container, data) => {
  const { processes, steps, colors, columns, zooms } = data;
  const several = processes.filter((process) => process.cpu).length > 1;
  const add = (parent, className, text = "", tag = "div") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };
  for (const [name, color] of Object.entries(colors)) container.style.setProperty(`--${name}`, color);
  const stage = add(container, "as-stage");
  const text = add(container, "as-text");
  text.setAttribute("aria-live", "polite");
  const explain = add(text, "");
  const layout = several ? "as-several" : processes.length > 1 ? "as-pair" : "as-one";
  stage.classList.add(layout);
  stage.classList.toggle("as-with-rights", steps.some((step) => step.rights));

  let step = steps[0], cpus = [], memories = [], magnified = [], layer = null;

  /* ---------- Parts of the drawing */
  function drawCpu(parent, state, before) {
    const switched = before && before.privilege !== state.privilege;
    const cpu = add(parent, "as-cpu cpu-chip");
    add(cpu, "as-chip cpu-name", several ? "V-CPU" : "CPU");
    const register = (name, value, changed) => {
      const row = add(cpu, "as-register");
      row.classList.toggle("as-changed", Boolean(changed));
      add(row, "as-register-name", name, "span");
      const box = add(row, "as-register-value", "", "span");
      if (value) box.append(value);
      return { row, box };
    };
    const level = document.createElement("span");
    if (switched) level.append(before.privilege, "→");
    add(level, `as-${state.privilege.toLowerCase()}`, state.privilege, "b");
    register("privilege", level, switched);
    const esp = data.stack ? register("ESP", "", switched) : null;   // above EIP: their arrows do not cross
    const eip = register("EIP", "", switched);
    esp?.row.classList.toggle("as-off", state.privilege === "Low");
    return { cpu, eip: eip.box, esp: esp?.box };
  }

  function drawLine(parent, parts) {
    const region = parts.length === 1 && parts[0].match(/^\s*\[(.+)\]$/);
    const line = add(parent, region ? "as-line as-region" : "as-line");
    for (const part of region ? [region[1]] : parts) add(line, "", part, "span");
    return line;
  }

  function drawMemory(parent, process, number) {
    const space = add(parent, "as-space");
    add(space, "as-name", process.name);
    const column = add(space, "as-column");
    const lines = [], descriptors = [];
    let os = null, table = null;
    for (const area of process.areas) {
      const box = add(column, `as-area as-${area.type}`);
      box.style.flexGrow = area.size;
      if (area.type === "user" && process.malicious) box.classList.add("as-malicious");
      if (area.label) add(box, "as-label", area.label);
      if (area.type === "os" && !os) {               // the descriptors are always the first box of the O.S.
        os = box;
        if (columns.length) {
          table = add(box, "as-code as-descriptors");
          table.classList.toggle("as-hidden", !step.descriptor);
          table.style.setProperty("--columns", columns.length);
          add(table, "as-caption", data.caption);
          for (const name of columns) add(table, "as-head", name);
          for (const values of step.descriptors) descriptors.push(values.map((value) => add(table, "as-value", value)));
        }
      }
      for (const rows of area.boxes) {
        const code = add(box, "as-code");
        for (const original of rows) {               // the program can be another one at this step
          const parts = step.programs[number]?.[lines.length - data.loaded[number]] ?? original;
          const line = drawLine(code, parts);
          lines.push(line);
          line.classList.toggle("as-hidden", line.matches(".as-region") && area.type === "os" && step.hidden.includes(line.textContent));
        }
        code.classList.toggle("as-regions", [...code.children].every((line) => line.matches(".as-region")));
      }
    }
    return { column, lines, descriptors, os };
  }

  function drawZoom(parent, name, state) {
    const { title, region, process, lines, stack } = zooms[name];
    const box = add(parent, "as-zoom");
    add(box, "as-zoom-title", title);
    const rows = add(box, "as-zoom-rows");
    const drawn = [];
    if (stack) {
      box.classList.add("as-stack");
      for (let i = 0; i <= data.depth; i++) {        // the stack grows downwards; the last cell is free
        const cell = add(add(rows, "as-cell"), "", state.cells[i] ?? "", "span").parentNode;
        cell.classList.toggle("as-popped", i >= state.live);
        cell.classList.toggle("as-top", i === state.live - 1);
        drawn.push(cell);
      }
    } else {
      rows.classList.toggle("as-pairs", lines.some((parts) => parts.length > 1));
      for (const parts of lines) drawn.push(drawLine(rows, parts));
    }
    return { box, lines: drawn, region, process };
  }

  /* A row of boxes and arrows, instead of the address space. */
  function drawDiagram(items) {
    const row = add(stage, "as-diagram");
    for (const item of items) {
      const arrow = item.startsWith("->");
      add(row, arrow ? "as-flow" : "as-box", arrow ? item.slice(2).trim() : item);
    }
  }

  /* ---------- Arrows */
  function element(place) {
    if (place.zoom !== undefined) return magnified[place.zoom[0]].lines[place.zoom[1]];
    const memory = memories[place.process];
    if (place.row !== undefined) return memory.descriptors[place.row][place.column];
    return place.line === undefined ? memory.column : memory.lines[place.line];
  }

  function drawArrows() {
    if (!layer) return;
    const origin = stage.getBoundingClientRect();
    const unit = parseFloat(getComputedStyle(stage).fontSize);
    const rect = (e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left - origin.left, right: r.right - origin.left, top: r.top - origin.top,
               bottom: r.bottom - origin.top, y: (r.top + r.bottom) / 2 - origin.top };
    };
    const parts = [], labels = [];
    const path = (d, name, both) =>
      parts.push(`<path class="${name}" d="${d}" marker-end="url(#as-${name})" ${both ? `marker-start="url(#as-${name})"` : ""}/>`);

    /* A wide arrow that contains a sequence of bytes, from (x1, y1) to (x2, y2). They move one after the other. */
    const copyBytes = (x1, y1, x2, y2) => {
      const length = Math.hypot(x2 - x1, y2 - y1), left = x2 < x1, half = unit * .62, head = unit * .9;
      const angle = Math.atan2(left ? y1 - y2 : y2 - y1, Math.abs(x2 - x1)) * 180 / Math.PI;
      const flip = left ? (x) => length - x : (x) => x;           // distances are from the source
      const at = (points) => points.map(([x, y]) => `${flip(x)},${y}`).join(" ");
      const body = length - head, width = Math.max(unit * .85, Math.min(unit * 1.5, body / 8));
      const count = Math.max(1, Math.floor((body - 3) / width)), size = (body - 3) / count;
      const cells = Array.from({ length: count }, (_, i) => {
        const text = i === (left ? count - 2 : 1) && count > 3 ? "…" : data.bytes[(left ? count - 1 - i : i) % data.bytes.length];
        const start = 2 + i * size, x = left ? length - start - size : start;
        return `<g class="byte" style="--from:${left ? start : -start}px;--turn:${count - 1 - i}">` +
          `<rect x="${x}" y="${-half * .72}" width="${size}" height="${half * 1.44}"/><text x="${x + size / 2}" y="${unit * .2}">${text}</text></g>`;
      });
      parts.push(`<g transform="translate(${left ? x2 : x1} ${left ? y2 : y1}) rotate(${angle})"><polygon class="copy" points="${
        at([[0, -half], [body, -half], [body, -half * 1.8], [length, 0], [body, half * 1.8], [body, half], [0, half]])}"/>${cells.join("")}</g>`);
    };

    /* From a register to a line: straight if the memory is beside the CPU, else along its left side. */
    const fromRegister = (register, memory, line, name, shift = 0) => {
      const from = rect(register), to = rect(line), edge = rect(memory.column).left;
      if (from.right < edge) return path(`M${from.right - unit * .35} ${from.y}L${edge - 2} ${to.y}`, name);
      const x = Math.min(edge, from.left) - unit * (.5 + shift);
      path(`M${from.left + unit * .35} ${from.y}H${x}V${to.y}H${edge - 2}`, name);
    };
    cpus.forEach((cpu, i) => {
      if (!cpu) return;
      const state = step.states[i], memory = memories[i], active = i === step.process;
      const line = state.at?.line;
      if (active && step.ghost != null) fromRegister(cpu.eip, memory, memory.lines[step.ghost], "ghost", .3);
      if (line != null) fromRegister(cpu.eip, memory, memory.lines[line], "run");
      if (cpu.esp && state.privilege === "High" && state.live) {
        fromRegister(cpu.esp, memory, memory.lines[zooms[data.stack].region], "run", .4);
      }
    });

    for (const zoom of magnified) {                                      // two lines from the region to its enlargement
      const region = rect(memories[zoom.process].lines[zoom.region]), box = rect(zoom.box);
      const edge = rect(memories[zoom.process].column).right;
      parts.push(box.left > edge
        ? `<path class="zoom" d="M${edge} ${region.top}L${box.left} ${box.top}M${edge} ${region.bottom}L${box.left} ${box.bottom}"/>`
        : `<path class="zoom" d="M${edge} ${region.y}H${edge + unit * .35}V${box.bottom}"/>`);
    }

    const side = (place) => {                        // the two edges where an arrow can begin or end
      const line = rect(element(place));
      const outer = place.zoom === undefined ? rect(memories[place.process].column) : rect(magnified[place.zoom[0]].box);
      if (place.line === undefined && place.zoom === undefined && place.row === undefined) line.y = line.top + (line.bottom - line.top) * .3;
      const inner = place.zoom === undefined ? outer : { left: outer.left, right: rect(element(place).lastChild).right + 4 };
      const ends = place.zoom === undefined ? [outer.right] : [...element(place).children].map((cell) => rect(cell).right + 4);
      return { ...inner, ends, outer: outer.right, y: line.y, memory: place.zoom === undefined ? place.process : -1 };
    };
    step.arrows.forEach(({ from, to, type }, i) => {
      const a = side(from), b = side(to);
      const name = { "->": "link", "-x": "denied", "=>": "copy" }[type];
      const label = i ? "" : step.operation.replace(/[<&]/g, "");
      let x = b.right, middle;
      const pair = stage.classList.contains("as-pair");
      if (a.memory === b.memory || !pair && a.left < b.right && b.left < a.right) {
        const out = Math.max(a.outer, b.outer) + unit * (stage.classList.contains("as-one") ? .8 + i * .35 : .7);
        if (type === "=>") copyBytes(b.right - unit * 3, a.y + unit * .6, b.right - unit * 3, b.y);   // the zoom is above
        else path(`M${a.outer} ${a.y}H${out}V${b.y}H${b.right + 2}`, name);
        middle = out + unit * 3.5 < origin.width ? [out + unit * .4, (a.y + b.y) / 2, "start"]
          : [out - unit * .4, (a.y + b.y) / 2, "end"];
      } else {
        const right = pair ? b.memory === 1 : a.right <= b.left;   // the target is on the right
        const x1 = right ? Math.min(a.right, b.left - 4) : a.left >= b.right ? a.left
          : a.ends.find((end) => end > b.right) ?? b.right + 4;    // from the end of a cell, if possible
        x = right ? b.left : b.right;
        if (type === "=>") copyBytes(x1, a.y, x, b.y);
        else path(`M${x1} ${a.y}L${x + (right ? -2 : 2)} ${b.y}`, name);
        middle = [(x1 + x) / 2, (a.y + b.y) / 2 - unit * (type === "=>" ? 1.6 : .7), "middle"];
      }
      if (type === "-x") {
        const points = Array.from({ length: 20 }, (_, k) => {
          const radius = unit * (k % 2 ? .38 : .75 + .13 * ((k / 2) % 2)), angle = (k * Math.PI) / 10;
          return `${x + (x === b.right ? .4 : -.4) * unit + radius * Math.cos(angle)},${b.y + radius * Math.sin(angle)}`;
        });
        parts.push(`<polygon class="burst" points="${points}"/>`);
      }
      if (label) labels.push(`<text class="${name}" x="${middle[0]}" y="${middle[1]}" text-anchor="${middle[2]}">${label}</text>`);
    });

    const memory = memories[step.process];
    if (step.rights && memory.os && !several) {
      const space = rect(memory.column), border = rect(memory.os).top, x = space.right + unit * 1.2;
      const range = (top, bottom, name, label) => {
        path(`M${x} ${top + 3}V${bottom - 3}`, `range ${name}`, true);
        labels.push(`<text class="${name}" x="${x + unit * .7}" y="${(top + bottom) / 2 + 5}">${label}</text>`);
      };
      range(space.top, border, "low", "Low");
      range(border, space.bottom, "high", "High");
    }
    const heads = { ghost: "#b4b8c8", run: "#222", link: colors.high, denied: colors.denied, copy: "#222", low: colors.low, high: colors.high };
    const markers = Object.entries(heads).map(([name, color]) => {
      const id = name === "low" || name === "high" ? `range ${name}` : name, size = id === name ? 6 : 3;
      return `<marker id="as-${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="${size}" markerHeight="${size}" orient="auto-start-reverse" style="--head:${color}"><path d="M0 0L10 5L0 10z"/></marker>`;
    });
    layer.innerHTML = `<defs>${markers.join("")}</defs>${parts.join("")}${labels.join("")}`.replaceAll("as-range ", "as-range-");
  }
  new ResizeObserver(drawArrows).observe(stage);
  document.fonts?.ready.then(drawArrows);

  /* ---------- One step */
  function show(number, moving) {
    step = steps[number - 1];
    container.classList.toggle("as-still", !moving);
    stage.replaceChildren(...stage.querySelectorAll(".attack"));   // the icon of player.js stays
    cpus = []; memories = []; magnified = []; layer = null;
    if (step.diagram.length) {
      drawDiagram(step.diagram);
    } else {
      processes.forEach((process, i) => {
        const parent = several ? add(stage, "as-scene") : stage;
        const active = i === step.process;
        if (several) parent.classList.toggle("as-active", active);
        cpus.push(process.cpu ? drawCpu(parent, step.states[i], active ? step.before : null) : null);
        memories.push(drawMemory(parent, process, i));
        memories[i].column.parentNode.classList.toggle("as-other", !process.cpu);
        const { at } = step.states[i];
        if (at?.line != null) memories[i].lines[at.line].classList.add("as-current");
      });
      const side = step.zooms.length ? add(stage, "as-side") : null;
      magnified = step.zooms.map((name) => {
        const state = step.states[step.process], zoom = drawZoom(side, name, state);
        memories[zoom.process].lines[zoom.region].classList.add("as-enlarged");
        if (state.at?.in === name) zoom.lines[state.at.zoom].classList.add("as-current");
        return zoom;
      });
      for (const place of step.highlight) element(place).classList.add("as-highlight");
      for (const [place, style] of step.marks) element(place).classList.add(`as-mark-${style}`);
      layer = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      layer.setAttribute("class", "as-arrows");
      stage.append(layer);
    }
    explain.innerHTML = step.explain;
    text.scrollTop = 0;
    drawArrows();
  }
  return { titles: steps.map((s) => s.title), show, stage,
    parts: data.parts.map((name, i) => ({ name, step: steps.findIndex((s) => s.part === i) + 1 })) };
};
