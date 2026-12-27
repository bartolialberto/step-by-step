/* Draws network captures. The data come from kind.py. */
StepByStep.kinds["network-capture"] = (container, { visible, colors, areas, actors, views, frames, meanings }, go, shownNumber) => {
  const add = (parent, className, text = "", tag = "div") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };
  for (const [layer, color] of Object.entries(colors)) container.style.setProperty(`--${layer}`, color);
  // Each view has the color of the layer that it adds.
  const viewColor = { application: colors.application, packets: colors.ip, frames: colors.ethernet };
  const phone = matchMedia("(max-width: 700px)");

  // The name of an actor in a view. On phones its short name, unless the view gives it another name.
  const nameOf = (view, i) => view.names[i];
  const shortOf = (view, i) => {
    const { name, short } = actors[i], own = nameOf(view, i);
    return own === name ? short : /[.:]/.test(own) ? "Server" : own;
  };

  // ================================================================ Diagram
  const diagram = add(container, "nc-diagram");
  diagram.append(document.getElementById("views"));
  const panels = views.map((view, v) => {
    const panel = add(diagram, "nc-panel");
    const heads = add(panel, "nc-heads");
    const stage = add(panel, "nc-stage");
    if (view.id === "frames") panel.classList.add("nc-frames");
    // Actors with the same "column" share a place.
    const columns = [...new Set(view.actors.map((i) => actors[i].column))];
    const center = (actor) => ((columns.indexOf(actors[actor].column) + 0.5) / columns.length) * 100;
    // In the view Frames, stripes beyond the middle of the router: the frames of the capture do not get there.
    const names = view.id === "frames" ? add(panel, "nc-areas") : null;
    if (names) {
      const border = view.border == null ? 100 : center(view.border);
      add(names, "", areas.local, "span").style.width = `${border}%`;      // the other name takes the rest
      if (border < 100) {
        add(names, "nc-remote", areas.remote, "span");
        const area = document.createElement("div");
        area.className = "nc-stripes";
        area.style.left = `${border}%`;
        panel.prepend(area);
      }
    }
    // Who is in each column at each step: the last one used in the same part.
    const present = [];
    const starts = [];
    view.steps.forEach((step, i) => {
      const before = i && view.steps[i - 1].part === step.part ? present[i - 1] : {};
      const now = { ...before };
      for (const a of view.actors) if (view.actors.filter((b) => actors[b].column === actors[a].column).length === 1) now[actors[a].column] = a;
      for (const a of step.actors) now[actors[a].column] = a;
      present.push(now);
      // When an actor leaves its place, the previous arrows leave with it.
      const left = i && Object.entries(present[i - 1]).some(([column, a]) => now[column] !== a);
      starts.push(!i || left ? i : starts[i - 1]);
    });
    const parts = new Map(view.actors.map((i) => {
      const { ip, mac, group } = actors[i];
      const head = add(heads, "nc-actor");
      head.style.gridColumn = columns.indexOf(actors[i].column) + 1;
      add(head, "nc-long", nameOf(view, i), "span");
      add(head, "nc-short", shortOf(view, i), "span").setAttribute("aria-hidden", "true");
      // An address can be broken only in the middle, where there is no room for it.
      const address = add(head, "", "", "small");
      const pieces = (group || (view.id === "frames" && mac ? mac : ip)).split(/(?<=[.:])/);
      for (const half of [pieces.slice(0, pieces.length / 2), pieces.slice(pieces.length / 2)]) add(address, "", half.join(""), "span");
      const line = add(stage, "nc-line");
      line.style.left = `${center(i)}%`;
      return [i, [head, line]];
    }));
    heads.style.gridTemplateColumns = `repeat(${columns.length}, minmax(0, 1fr))`;

    const rows = view.steps.map((step, i) => {
      const row = add(stage, `nc-row nc-is-${step.type}`);
      row.style.setProperty("--color", step.layer ? `var(--${step.layer})` : "#8a8fa3");
      // A click anywhere on a previous step goes there. The button is for the keyboard, and shows where the mouse is.
      const jump = add(row, "nc-go", "", "button");
      jump.type = "button";
      jump.title = `Go to step ${shownNumber(i + 1, v)}`;
      jump.setAttribute("aria-label", `Go to step ${shownNumber(i + 1, v)}: ${step.title}`);
      row.addEventListener("click", () => go(i + 1));
      const label = add(row, "nc-label", step.suffix ? "" : step.title);
      if (step.suffix) {                    // when there is little room, only the beginning is cut
        add(label, "nc-begin", step.title.slice(0, -step.suffix.length), "span");
        add(label, "", step.suffix, "span");
      }
      if (step.type === "note") label.prepend("··· ");
      const [from, to] = step.actors;
      const router = step.router ?? null;
      const arrow = (a, b, className = "") => {
        const element = add(row, `nc-arrow ${className}`);
        element.classList.toggle("nc-left", center(b) < center(a));
        element.style.left = `${Math.min(center(a), center(b))}%`;
        element.style.width = `${Math.abs(center(a) - center(b))}%`;
        add(element, "nc-shaft");
        return element;
      };
      if (step.type === "group") {
        step.arrows.forEach(([a, b], k) => {
          // In the view Frames, only the piece between the host and the router is in the capture.
          const pieces = router === null ? [[a, b]] : [[a, router], [router, b]];
          for (const [c, d] of pieces) {
            const beyond = !(actors[c].local && actors[d].local);
            arrow(c, d, beyond ? "nc-beyond" : "").style.setProperty("--k", step.one_way ? k + 1.4 - (step.arrows.length - 1) / 2 : k);
          }
        });
        (step.ports ?? []).forEach((port, k) => {      // next to the client, next to the server
          const [here, there] = k ? [to, from] : [from, to];
          const chip = add(row, `nc-port ${center(here) < center(there) ? "nc-port-left" : "nc-port-right"}`, port, "span");
          chip.title = `Port ${port} of ${nameOf(view, here)}`;
          chip.style.left = `${center(here)}%`;
        });
      }
      if (step.type === "arrow") {
        // In the view Frames, a frame goes only as far as the router: the rest is pale and dashed.
        if (router === null) arrow(from, to);
        else {
          arrow(from, router, actors[from].local ? "" : "nc-beyond");
          arrow(router, to, actors[from].local ? "nc-beyond" : "");
        }
      }
      const number = step.type !== "note" && add(row, "nc-number", shownNumber(i + 1, v), "span");
      if (number) number.style.left = `${center(router !== null && !actors[from].local && step.type === "arrow" ? router : from)}%`;
      return { row, jump, label, middle: (center(from) + center(to)) / 2 };
    });

    function placeLabels() {               // centered on their arrow, but never outside
      const width = stage.clientWidth;
      const remote = names?.querySelector(".nc-remote");
      if (remote) {
        remote.textContent = areas.remote;
        if (remote.scrollWidth > remote.clientWidth) remote.textContent = areas.remote_short;
      }
      for (const { label, middle } of rows) {
        label.style.left = `${Math.max(4, Math.min((middle / 100) * width - label.offsetWidth / 2, width - label.offsetWidth - 4))}px`;
      }
    }
    return { panel, stage, rows, parts, present, starts, placeLabels };
  });

  const comment = add(container, "nc-comment");
  comment.setAttribute("aria-live", "polite");
  const caption = add(comment, "nc-caption");
  const explain = add(comment, "nc-explain");

  // ================================================================ Bytes and fields
  const content = add(container, "nc-content");
  const title = add(content, "nc-caption");
  const none = add(content, "nc-none");
  const bytes = add(content, "nc-bytes");
  const fields = add(content, "nc-fields");
  const about = add(container, "nc-about");
  about.setAttribute("aria-live", "polite");
  for (const box of [bytes, fields]) box.tabIndex = 0;       // so that the keyboard can scroll them
  bytes.setAttribute("aria-label", "Bytes in hexadecimal");
  fields.setAttribute("aria-label", "Fields of each layer");
  const open = new Set();                  // names of the open fields: they stay open in the next steps
  const closed = new Set();
  let shown = null, selected = null, cells = [];

  // Source and destination are in bold: "Src: ..., Dst: ..." in the line of a header, or a field of its own.
  const ENDS = /^(eth|ip|ipv6)\.(src|dst)$|^(tcp|udp)\.(src|dst)port$/;
  function write(element, node) {
    const pieces = !node.parent ? node.text.split(/((?:Src|Dst)(?: Port)?: [^,]+)/) : ENDS.test(node.name) ? ["", node.text] : [node.text];
    element.replaceChildren(...pieces.map((piece, i) => {
      if (i % 2 === 0) return piece;
      const bold = document.createElement("b");
      bold.textContent = piece;
      return bold;
    }));
    return element;
  }

  const inside = (node, position) => position >= node.start && position < node.start + node.size;
  const holds = (node, position) => inside(node, position) || node.children.some((child) => holds(child, position));

  // The smallest field that contains a byte. When several fields share the byte, bit by bit, the one that contains them all.
  function fieldAt(position) {
    let node = shown.layers.find((layer) => holds(layer, position));
    while (node) {
      const found = node.children.filter((child) => holds(child, position));
      if (!found.length || (node.parent && found.length > 1)) return node;
      node = found[0];
    }
    return null;
  }

  // In the view Application, what is probably of interest is already selected: the first line of the message.
  // For an e-mail, whose first line is only a header, it is the whole e-mail.
  function selectFirstLine() {
    const message = shown.layers.find((layer) => ["smtp", "pop", "http"].includes(layer.name)), line = message?.children[0];
    if (!line) return select(null);
    if (line.name.endsWith("mail_header")) select(message, "smtp.mail");
    else select(line);
  }

  function select(node, meaningOf = node?.name) {
    selected = node && node === selected && shown.summary ? null : node;      // a second click shows the summary again, if there is one
    cells.forEach((pair, i) => pair.forEach((cell) => cell.classList.toggle("nc-selected", Boolean(selected) && inside(selected, i + shown.offset))));
    fields.querySelectorAll(".nc-field.nc-selected").forEach((e) => e.classList.remove("nc-selected"));
    about.replaceChildren();
    about.style.setProperty("--color", selected ? `var(--${selected.layer})` : "transparent");
    about.classList.toggle("nc-empty", !selected);
    const summary = shown?.summary;
    if (summary && (!selected || !selected.parent && ["dns", "arp"].includes(selected.name))) {      // the notation of the course
      about.style.setProperty("--color", `var(--${shown.layers.at(-1).layer})`);
      about.classList.remove("nc-empty");
      for (const text of summary) add(about, "nc-tshark nc-summary", text, "p");
      if (!selected) {
        about.scrollTop = 0;
        return;
      }
    }
    if (!selected) {
      add(about, "", "Click a byte or a field to see its meaning.", "p");
      return;
    }
    for (let up = selected.parent; up; up = up.parent) toggle(up, true);
    selected.row.classList.add("nc-selected");
    // The box with the meaning never shows \r\n.
    const plain = selected.text.replace(/\\r\\n$/, "") || "(empty line)";
    if (selected.decoded) {
      const line = add(about, "nc-tshark", selected.decoded, "p");
      add(line, "nc-encoded", " (decoded: in the raw message it is Base64 encoded)", "span");
    } else if (!summary || selected.parent || !["dns", "arp"].includes(selected.name)) write(add(about, "nc-tshark", "", "p"), { ...selected, text: plain });
    const meaning = meanings[meaningOf];
    if (meaning) add(about, "", meaning, "p");
    about.scrollTop = 0;
    reveal(fields, selected.row);
    const cell = cells[Math.max(0, selected.start - shown.offset)]?.[0];
    if (cell) reveal(bytes, cell);
  }

  function reveal(box, element) {          // scrolls only the box, never the page
    const b = box.getBoundingClientRect(), e = element.getBoundingClientRect();
    if (e.top < b.top + 4) box.scrollTop -= b.top + 4 - e.top;
    else if (e.bottom > b.bottom - 4) box.scrollTop += Math.min(e.bottom - b.bottom + 4, e.top - b.top - 4);
  }

  function toggle(node, show) {
    if (!node.list) return;
    node.list.hidden = !show;
    node.arrow.textContent = show ? "▾" : "▸";
    node.arrow.setAttribute("aria-expanded", show);
    (show ? open : closed).add(node.name);
    (show ? closed : open).delete(node.name);
  }

  function drawFields() {
    const draw = (node, parent) => {
      const row = add(parent, `nc-field${node.parent ? "" : " nc-layer"}`);
      row.style.setProperty("--color", `var(--${node.layer})`);
      node.row = row;
      if (node.children.length) {
        node.arrow = add(row, "nc-toggle", "", "button");
        node.arrow.type = "button";
        node.arrow.setAttribute("aria-label", `Fields of ${node.text}`);
        node.arrow.addEventListener("click", () => toggle(node, node.list.hidden));
      }
      const button = write(add(row, "nc-text", "", "button"), node);
      button.type = "button";
      button.addEventListener("click", () => select(node));
      if (node.children.length) {
        node.list = add(parent, "nc-list");
        node.children.forEach((child) => draw(child, node.list));
        const last = !node.parent && node === shown.layers.at(-1);       // at first, only the last layer is open
        const known = open.has(node.name) || closed.has(node.name);
        const show = known ? open.has(node.name) : last;
        node.list.hidden = !show;
        node.arrow.textContent = show ? "▾" : "▸";
        node.arrow.setAttribute("aria-expanded", show);
      }
    };
    fields.replaceChildren();
    shown.layers.forEach((layer) => draw(layer, fields));
    fields.scrollTop = 0;
  }

  function drawBytes() {
    const { data, offset, length } = shown;
    const perRow = phone.matches ? 8 : 16;
    const layerOf = (position) => shown.layers.find((layer) => holds(layer, position))?.layer ?? "none";
    bytes.replaceChildren();
    cells = [];
    for (let start = 0; start < data.length; start += perRow) {
      const row = add(bytes, "nc-line-of-bytes");
      add(row, "nc-offset", start.toString(16).padStart(4, "0"), "span");
      const hex = add(row, "nc-hex", "", "span"), ascii = add(row, "nc-ascii", "", "span");
      data.slice(start, start + perRow).forEach((byte, k) => {
        const layer = `var(--${layerOf(start + k + offset)}, #999)`;
        const pair = [add(hex, "", byte.toString(16).padStart(2, "0"), "span"),
          add(ascii, "", byte > 32 && byte < 127 ? String.fromCharCode(byte) : byte === 32 ? " " : "·", "span")];
        for (const cell of pair) {
          cell.style.setProperty("--color", layer);
          cell.dataset.at = start + k;
        }
        cells.push(pair);
      });
    }
    if (length > data.length) add(bytes, "nc-more", `... ${(length - data.length).toLocaleString("en")} more bytes (original message larger, not shown in full here)`);
    bytes.scrollTop = 0;
  }
  bytes.addEventListener("click", (event) => {
    const at = event.target.dataset.at;
    if (at !== undefined) select(fieldAt(Number(at) + shown.offset));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && selected) select(null);
  });
  phone.addEventListener("change", () => {
    if (!shown) return;
    drawBytes();
    const again = selected;
    selected = null;
    select(again);
  });

  // What a step shows: all the frame, the frame without its Ethernet header, or only the message.
  function read(view, step) {
    const frame = frames[step.frame];
    if (!frame) return null;
    const source = view === "application" ? frame.message : frame;
    let data = source.bytes.match(/../g).map((b) => parseInt(b, 16));
    let tree = source.tree, offset = 0;
    if (view === "packets") {
      const inner = tree.filter(([layer]) => layer !== "ethernet");
      const head = tree.find(([layer]) => layer === "ethernet");
      offset = head ? head[4] : 0;
      const end = data.length - trailer(head);
      data = data.slice(offset, end);
      tree = inner;
    }
    const build = ([text, name, start, size, children, decoded], layer, parent) => {
      const node = { text, name, start, size, layer, parent, decoded };
      node.children = children.map((child) => build(child, layer, node));
      return node;
    };
    return { data, offset, summary: frame.summary, length: view === "application" ? source.length : data.length,
      layers: tree.map(([layer, ...node]) => build(node, layer, null)) };
  }
  const trailer = (head) => (head?.[5] ?? []).filter(([, , start]) => start >= head[4]).reduce((sum, field) => sum + field[3], 0);

  // ================================================================ One step
  let last = [0, 0];
  function room(stage) {                   // in a short window there is room for fewer rows
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    let count = visible;
    while (count > 2 && stage.clientHeight / count < 2.8 * rem) count--;
    stage.style.setProperty("--visible", count);
    return count;
  }

  function drawDiagram(number, moving, v) {
    const current = number - 1, view = views[v];
    panels.forEach(({ panel }, i) => (panel.hidden = i !== v));
    const { stage, rows, parts, present, starts, placeLabels } = panels[v];
    const count = room(stage), step = view.steps[current];
    const first = Math.max(starts[current], number - count);
    diagram.classList.toggle("nc-still", !moving);
    diagram.style.setProperty("--view", viewColor[view.id]);
    rows.forEach(({ row, jump }, i) => {
      const hidden = i < first || i > current;
      row.style.setProperty("--slot", Math.max(-1, Math.min(i - first, count)));
      row.classList.toggle("nc-hidden", hidden);
      row.classList.toggle("nc-next", i > current);
      row.classList.toggle("nc-current", i === current);
      row.setAttribute("aria-hidden", hidden);
      jump.hidden = hidden || i === current;
    });
    const here = new Set(Object.values(present[current]));
    for (const [i, elements] of parts) {
      const involved = step.type !== "note" && (step.actors.includes(i) || step.router === i);
      for (const element of elements) {
        element.classList.toggle("nc-away", !here.has(i));
        element.classList.toggle("nc-involved", involved);
      }
    }
    placeLabels();
  }

  function show(number, moving, v) {
    last = [number, v];
    drawDiagram(number, moving, v);
    const view = views[v], step = view.steps[number - 1];
    const [from, to] = step.actors.map((i) => nameOf(view, i));
    const near = step.router != null ? nameOf(view, step.router) : null;
    const ends = near ? (actors[step.actors[0]].local ? [from, near] : [near, to]) : [from, step.broadcast ? "all (broadcast)" : to];
    caption.textContent = step.frame ? `Frame ${step.frame} · ${ends.join(" → ")}` : step.type === "note" ? "Not shown" : `Frame${step.frames.length > 1 ? "s" : ""} ${step.frames.join(", ")} · ${from} ${step.one_way ? "→" : "↔"} ${to}`;
    explain.innerHTML = step.explain;
    shown = read(view.id, step);
    selected = null;
    for (const box of [bytes, about, fields]) box.hidden = !shown;
    none.hidden = Boolean(shown);
    title.textContent = "Raw content";
    if (shown) {
      title.textContent = `${{ application: "Message", packets: "Packet", frames: "Frame" }[view.id]}: ${shown.length.toLocaleString("en")} bytes`;
      drawFields();
      drawBytes();
      if (view.id === "application") selectFirstLine();
      else select(null);
    } else {
      cells = [];
      none.textContent = step.type === "note" ? "The bytes of these packets are not shown."
        : "These packets only handle the TCP connection: they do not carry any message.";
    }
    for (const box of [comment, content]) box.scrollTop = 0;
    if (phone.matches) container.scrollTop = 0;
  }
  const again = () => last[0] && drawDiagram(last[0], false, last[1]);
  new ResizeObserver(again).observe(diagram);
  document.fonts?.ready.then(again);

  return {
    show, stage: diagram,
    views: views.map(({ id, name, steps, parts }) => ({
      id, name, color: viewColor[id], titles: steps.map((s) => s.title), from: steps.map((s) => s.from),
      parts: parts.map(([name, step]) => ({ name, step })),
    })),
  };
};
