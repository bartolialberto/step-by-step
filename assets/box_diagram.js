/* Draws box diagrams. Which boxes are visible at every step, and where, comes from kind.py. */
StepByStep.kinds["box-diagram"] = (container, data) => {
  const { steps, colors, parts, timeline } = data;
  const add = (parent, className, text = "", tag = "div") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };
  const zones = [], zoom = {};
  let strip = null;
  if (timeline) {
    strip = add(container, "bd-time");
    for (const [zone, items] of Object.entries(timeline)) {
      const area = add(strip, `bd-zone bd-zone-${zone}`);
      area.style.setProperty("--color", zone === "training" ? colors.algorithm : colors.model);
      if (zone !== "ready") add(area, "bd-zone-name", zone, "span");
      items.forEach(([wide, narrow], i) => {
        const item = add(area, "bd-moment", "", "span");
        add(item, "bd-if-wide", wide, "span");
        add(item, "bd-if-narrow", narrow, "span");
        zones.push({ zone, number: i + 1, item });
      });
    }
    zoom.shape = add(container, "bd-zoom");
  }
  const stage = add(container, "bd-stage");
  const text = add(container, "bd-text");
  text.setAttribute("aria-live", "polite");
  const narrow = matchMedia("(max-width: 900px)");
  const elements = new Map();                       // name of the box -> its element

  const title = (box, parent) => {
    if (!box.title) return;
    const line = add(parent, "bd-title");
    if (box.icon) add(line, "bd-icon", box.icon, "span");
    add(line, "", box.title, "span");
    if (box.new) add(line, "bd-badge", "new", "span");
  };

  /* A text in the words of the real world. The marks are on pieces of it. */
  const prose = (box, parent) => {
    const marks = ["used", "lost", "useless", "maybe"].flatMap((mark) => (box[mark] ?? []).map((piece) => [piece, mark]));
    const area = add(parent, `bd-prose bd-look-${box.look ?? "plain"}`);
    for (const line of box.text.trim().split("\n")) {
      const row = add(area, "bd-prose-line");
      let rest = line;
      while (rest) {
        const next = marks.map(([piece, mark]) => ({ piece, mark, at: rest.indexOf(piece) })).filter(({ at }) => at >= 0)
          .sort((a, b) => a.at - b.at)[0];
        row.append(next ? rest.slice(0, next.at) : rest);
        if (!next) break;
        add(row, `bd-piece bd-${next.mark}`, next.piece, "span");
        rest = rest.slice(next.at + next.piece.length);
      }
    }
  };

  const draw = {
    card(box, parent) {
      parent.classList.toggle("bd-never-seen", Boolean(box.new));
      if (box.used_color) parent.style.setProperty("--used", colors[box.used_color]);
      title(box, parent);
      const body = add(parent, "bd-body");
      if (box.text) prose(box, body);
      const facts = add(body, "bd-facts");
      for (const [name, value] of box.facts ?? []) {
        const mark = box.used?.includes(name) ? " bd-used" : box.lost?.includes(name) ? " bd-lost"
          : box.useless?.includes(name) ? " bd-useless" : box.maybe?.includes(name) ? " bd-maybe" : "";
        const fact = add(facts, "bd-fact" + mark);
        add(fact, "bd-name", name, "span");
        add(fact, "bd-value", value, "span");
      }
      for (const item of box.items ?? []) add(facts, "bd-item", item);
      facts.classList.toggle("bd-many-facts", (box.facts?.length ?? 0) > 4);
      facts.hidden = !facts.children.length;
      if (!box.known) return;
      const known = add(body, "bd-known" + (box.known[1] === "?" ? " bd-not-known" : ""));
      add(known, "", box.known[0], "span");
      add(known, "bd-value", box.known[1], "span");
    },
    array(box, parent) {
      title(box, parent);
      const groups = ["input", "output", "predicted", "error"].flatMap((g) => (box[g] ?? []).map(() => g));
      const names = [...(box.input ?? []), ...(box.output ?? []), ...(box.predicted ?? []), ...(box.error ?? [])];
      parent.style.setProperty("--input", colors[box.color] ?? colors.input);
      const table = add(parent, "bd-table" + (names.length > 9 ? " bd-many-columns" : ""));
      table.style.setProperty("--columns", names.length);
      const labels = box.labels?.length;
      table.classList.toggle("bd-with-labels", Boolean(labels));
      const side = (i) => ` bd-${groups[i]}` + (i && groups[i] !== groups[i - 1] ? " bd-first" : "");
      const mark = (i) => (box.lost?.includes(names[i]) ? " bd-discarded" : "") + (box.chosen === names[i] ? " bd-chosen" : "");
      if (labels) add(table, "");
      names.forEach((name, i) => add(table, "bd-column" + side(i) + mark(i), name));
      box.rows.forEach((row, r) => {
        if (labels) add(table, "bd-label", box.labels[r]);
        row.forEach((value, i) => add(table, "bd-cell" + side(i) + mark(i), value));
      });
      if (box.size) add(parent, "bd-size", box.size);
    },
    model(box, parent) {
      const state = box.state ?? "trained";
      parent.classList.add(`bd-${state}`);
      if (state === "training") parent.style.setProperty("--color", colors.algorithm);
      add(parent, "bd-model-title", state === "trained" ? `${box.title} 🔒` : box.title);
      if (box.knobs) {
        const row = add(parent, "bd-knobs");
        box.knobs.forEach((angle, i) => {
          const knob = add(row, "bd-knob" + (box.turned?.includes(i) ? " bd-turned" : ""));
          knob.style.transform = `rotate(${angle}deg)`;
          if (moves && box.turned?.includes(i)) {
            knob.animate([{ transform: `rotate(${box.before[i]}deg)` }, { transform: `rotate(${angle}deg)` }], { duration: 900, easing: "ease-in-out" });
          }
        });
      }
      const about = add(parent, "bd-model-text", box.text ? `${box.text}, ` : "");
      add(about, "bd-state", { unknown: "to be built", training: "in training", trained: "trained" }[state], "span");
    },
    arrow(box, parent) {
      parent.classList.toggle("bd-wide", Boolean(box.wide));
      parent.classList.toggle("bd-up", Boolean(box.up));
      parent.classList.toggle("bd-big", Boolean(box.big));
      add(parent, "bd-line");
      if (!box.text && !box.icon) return;
      const label = add(parent, "bd-arrow-text");
      if (box.icon) add(label, "bd-icon", box.icon, "span");
      if (box.text) add(label, "", box.text, "span");
    },
    bars(box, parent) {
      title(box, parent);
      const top = Math.max(...box.bars.map(([, value]) => value), 1);
      const list = add(parent, "bd-bar-list");
      for (const [name, value] of box.bars) {
        add(list, "bd-name", name);
        add(add(list, "bd-track"), "bd-bar").style.width = `${Math.max(value / top * 100, 1.5)}%`;
        add(list, "bd-value", value);
      }
    },
    comparison(box, parent) {
      const list = add(parent, `bd-comparison bd-only-${box.emphasis ?? "all"}`);
      const squares = (count, side) => {
        const cell = add(list, `bd-squares bd-arrays bd-${side}`), row = add(cell, "bd-row");
        for (let i = 0; i < Math.min(count, 14); i++) add(row, "bd-square");
        if (count > 14) add(row, "bd-rest", "...");
        add(cell, "bd-count", count);
      };
      for (const problem of box.problems) {
        const name = add(list, "bd-problem");
        name.style.setProperty("--color", colors[problem.color]);
        add(name, "bd-icon", problem.icon, "span");
        add(name, "", problem.name, "span");
        squares(problem.input, "input");
        const model = add(list, "bd-small-model bd-models", problem.model);
        model.style.setProperty("--color", colors[problem.color]);
        squares(problem.output, "output");
        const type = add(list, "bd-type bd-types");
        type.style.setProperty("--color", colors[problem.type_color]);
        add(type, "bd-type-name", problem.type);
        add(type, "bd-type-about", problem.about);
      }
    },
  };

  /* The drawing is a zoom of the current moment: a light shape joins the two. */
  function drawZoom() {
    if (!strip) return;
    const current = zones.find(({ item }) => item.classList.contains("bd-current"))?.item;
    zoom.shape.classList.toggle("bd-no-zoom", !current);
    if (!current) return;
    const all = zoom.shape.getBoundingClientRect(), place = current.getBoundingClientRect();
    zoom.shape.style.clipPath = `polygon(${place.left - all.left}px 0, ${place.right - all.left}px 0, 100% 100%, 0 100%)`;
  }
  function showTime(now) {
    if (!strip) return;
    container.classList.toggle("bd-with-time", Boolean(now));
    strip.hidden = zoom.shape.hidden = !now;
    if (!now) return;
    for (const { zone, number, item } of zones) item.classList.toggle("bd-current", zone === now[0] && number === now[1]);
    strip.dataset.phase = now[0];                 // only the phases reached so far are visible, and the past ones are grey
    container.style.setProperty("--phase", now[0] === "training" ? colors.algorithm : colors.model);
    drawZoom();
  }

  let step = steps[0], moves = false;
  function place() {
    const grid = (narrow.matches && step.grids.narrow) || step.grids.wide;
    stage.style.gridTemplateAreas = grid.rows.map((row) => `"${row}"`).join(" ");
    const visible = new Set(grid.rows.flatMap((row) => row.split(" ")));
    for (const [name, element] of elements) {
      element.hidden = !visible.has(name);
      element.classList.toggle("bd-horizontal", grid.horizontal.includes(name));
    }
  }
  narrow.addEventListener("change", place);

  function show(number, moving) {
    moves = moving && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const before = new Map([...elements].filter(([, e]) => !e.hidden).map(([name, e]) => [name, e.getBoundingClientRect()]));
    const contents = new Map([...elements].map(([name, e]) => [name, e.dataset.content]));
    step = steps[number - 1];
    for (const [name, element] of elements) {
      if (step.boxes[name]) continue;
      element.remove();
      elements.delete(name);
    }
    for (const [name, box] of Object.entries(step.boxes)) {
      const content = JSON.stringify(box);
      let element = elements.get(name);
      if (element?.dataset.content === content) continue;
      if (!element) {
        element = add(stage, "");
        element.style.gridArea = name;
        elements.set(name, element);
      }
      element.className = `bd-box bd-${box.type}`;
      element.dataset.content = content;
      element.style.setProperty("--color", colors[box.color] ?? colors[box.type] ?? colors.reality);
      element.replaceChildren();
      draw[box.type](box, element);
    }
    showTime(step.now);
    place();
    // What is new or different has a mark, unless everything is new.
    const same = [...elements].filter(([name, e]) => before.has(name) && contents.get(name) === e.dataset.content);
    for (const [name, element] of elements) {
      element.classList.toggle("bd-new", same.length > 0 && !same.some(([other]) => other === name));
      if (!moves || element.hidden) continue;
      const from = before.get(name), to = element.getBoundingClientRect();
      if (!from) element.animate([{ opacity: 0 }, { opacity: 1 }], 350);
      else if (Math.abs(from.left - to.left) + Math.abs(from.top - to.top) > 2) {
        element.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: "none" }],
          { duration: 350, easing: "ease-out" });
      }
    }
    text.innerHTML = step.explain;
    text.scrollTop = 0;
  }
  new ResizeObserver(drawZoom).observe(container);
  return { titles: steps.map((s) => s.title), show, stage, parts };
};
