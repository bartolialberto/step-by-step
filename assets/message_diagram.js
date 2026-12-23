/* Draws message diagrams. The data come from kind.py. */
StepByStep.kinds["message-diagram"] = (container, { visible, actors, groups, parts, steps, files, cryptos }) => {
  const add = (parent, className, text = "", tag = "div") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };
  // In % of the width. A part can show only some of the actors.
  const center = (actor, shown) => ((shown.indexOf(actor) + 0.5) / shown.length) * 100;

  // ---- Files: the color is the type of cryptography, a dark color with a crossed-out eye is a secret
  const EYE = '<svg class="md-eye" viewBox="0 0 24 24" role="img" aria-label="secret"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 21 20 3"/></svg>';
  function addFile(parent, name) {
    const { crypto, secret } = files[name], colors = crypto.map((c) => cryptos[c].color);
    const chip = add(parent, `md-file${secret ? " md-secret" : ""}${colors[1] ? " md-mixed" : ""}`, "", "span");
    chip.style.setProperty("--color", colors[0]);
    chip.style.setProperty("--other", colors[1] ?? colors[0]);
    if (secret) chip.innerHTML = EYE;
    add(chip, "", name, "span");
    chip.title = `${name}: ${crypto.map((c) => cryptos[c].name).join(", ")}${secret ? ", secret" : ""}`;
    return chip;
  }
  const withFiles = Object.keys(files).length > 0;
  container.classList.toggle("md-crypto", withFiles);
  const CHANNELS = { secure: "secure channel", public: "public, not modifiable", untrusted: "not trusted" };

  // ---- Diagram
  const diagram = add(container, "md-diagram");
  const heads = add(diagram, "md-heads");
  const stage = add(diagram, "md-stage");
  diagram.classList.toggle("md-grouped", groups.length > 0);
  const levels = Math.max(0, ...groups.map((g) => g.level + 1));
  diagram.style.setProperty("--levels", levels);
  for (const group of [...groups].sort((a, b) => a.level - b.level)) {   // frames around some actors, outer ones first
    const inner = groups.find((g) => g.level > group.level && g.first > group.first && g.last <= group.last);
    const frame = add(diagram, "md-group");
    frame.style.setProperty("--from", group.first / actors.length);
    frame.style.setProperty("--size", (group.last - group.first + 1) / actors.length);
    frame.style.setProperty("--level", group.level);
    frame.style.setProperty("--out", levels - 1 - group.level);          // how many frames it must contain
    // The name is above the actors that are not in an inner frame.
    frame.style.setProperty("--name", ((inner?.first ?? group.last + 1) - group.first) / 2 / (group.last - group.first + 1));
    frame.style.setProperty("--color", group.color);
    add(frame, "md-group-name", group.name, "span");
  }
  const actorParts = actors.map((actor, i) => {
    const head = add(heads, "md-actor");
    add(head, "md-long", actor.name, "span");
    add(head, "md-short", actor.short, "span").setAttribute("aria-hidden", "true");
    if (steps.some((step) => step.marks[i])) add(head, "md-has", "", "b");
    const line = add(stage, "md-line");
    if (withFiles) add(head, "md-files");
    for (const part of [head, line]) part.style.setProperty("--color", actor.color);
    return [head, line];
  });

  const legend = add(diagram, "md-legend");
  legend.hidden = !withFiles;

  // At the beginning of a part: its actors, with the place for all the files that they will have.
  let part = null;
  function openPart({ part: number, shown }) {
    if (part === number) return;
    part = number;
    const own = steps.filter((s) => s.part === number);
    actorParts.forEach(([head, line], i) => {
      for (const element of [head, line]) element.hidden = !shown.includes(i);
      line.style.left = `${center(i, shown)}%`;
      const box = head.querySelector(".md-files");
      box?.replaceChildren();
      if (box) for (const name of new Set(own.flatMap((s) => s.owned[i]))) addFile(box, name).dataset.name = name;
    });
    legend.replaceChildren();
    const names = [...new Set(own.flatMap((s) => s.owned.flat()))];
    for (const [id, { name, color }] of Object.entries(cryptos)) {
      if (names.some((n) => files[n].crypto.includes(id))) add(legend, "md-key", name, "span").style.setProperty("--color", color);
    }
    if (names.some((n) => files[n].secret)) add(legend, "md-key md-key-secret", "Secret", "span").insertAdjacentHTML("afterbegin", EYE);
  }

  const rows = steps.map((step, i) => {
    const [from, to = from] = step.actors;
    const at = (actor) => center(actor, step.shown);
    const action = step.actors.length === 1;
    const row = add(stage, `md-row ${action ? "md-action" : "md-message"}`);
    row.style.setProperty("--color", actors[from].color);
    const label = add(row, "md-label");
    if (action) add(label, "md-number", i + 1, "span");
    row.classList.toggle("md-secure", step.secure);          // for example a message on HTTPS
    label.append((step.secure ? "🔒 " : "") + step.label);
    if (step.repeat) add(label, "md-repeat", step.repeat, "span");
    if (action && step.outcome) {
      const mark = add(label, `md-outcome md-${step.outcome}`, step.outcome === "ok" ? "✓" : "✗", "span");
      mark.setAttribute("role", "img");
      mark.setAttribute("aria-label", step.outcome);
    }
    if (!action) {
      row.classList.toggle("md-impossible", step.outcome === "impossible");
      const arrow = add(row, "md-arrow");
      arrow.classList.toggle("md-left", to < from);
      arrow.classList.toggle("md-reply", step.reply);
      arrow.style.left = `${Math.min(at(from), at(to))}%`;
      arrow.style.width = `${Math.abs(at(from) - at(to))}%`;
      add(arrow, "md-shaft");
      if (step.channel) {
        row.classList.add("md-channel", `md-${step.channel}`);
        add(arrow, "md-channel-name", CHANNELS[step.channel], "span");
      }
      if (step.outcome) add(arrow, "md-cross", "✗", "span");
      add(row, "md-number", i + 1, "span").style.left = `${at(from)}%`;
    }
    return { row, label, from: at(from), to: at(to) };
  });

  // Labels are centered on their arrow, but never leave the diagram.
  function placeLabels() {
    const width = stage.clientWidth;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    for (const { label, from, to } of rows) {
      const span = (Math.abs(from - to) / 100) * width;
      label.style.maxWidth = `${Math.min(width - 8, Math.max(span - 3 * rem, 27 * rem))}px`;
      const middle = ((from + to) / 200) * width;
      const left = middle - label.offsetWidth / 2;
      label.style.left = `${Math.max(4, Math.min(left, width - label.offsetWidth - 4))}px`;
    }
  }
  // In a short window there is room for fewer messages.
  function room() {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    let count = visible;
    while (count > (withFiles ? 1 : 2) && stage.clientHeight / count < (withFiles ? 2.75 : 2.4) * rem) count--;
    stage.style.setProperty("--visible", count);
    return count;
  }
  let last = 0;
  new ResizeObserver(() => {
    placeLabels();
    if (last) show(last, false);
  }).observe(stage);
  document.fonts?.ready.then(placeLabels);

  // ---- Text
  const text = add(container, "md-text");
  text.setAttribute("aria-live", "polite");
  const left = add(text, "md-explain");
  const who = add(left, "md-caption");
  const explain = add(left, "");
  const right = add(text, "md-content");
  const call = add(right, "md-call");
  const caption = add(right, "md-caption");
  const content = add(right, "", "", "pre");
  content.tabIndex = 0; // so that the keyboard can scroll it

  const bars = add(right, "md-bars");

  const wire = add(text, "md-packet");
  const list = add(text, "md-list");                 // on phones, the names of the files

  // The function with its files: inputs, then the files that it creates. A text is between quotes.
  function drawCall({ call: made }) {
    call.replaceChildren();
    call.hidden = !made;
    if (!made) return;
    const put = (values) => values.forEach((value, i) => {
      if (i) call.append(", ");
      value.startsWith("'") ? call.append(value.slice(1, -1)) : addFile(call, value);
    });
    add(call, "", made.name, "b");
    call.append("(");
    put(made.inputs);
    call.append(")");
    if (!made.outputs.length) return;
    add(call, "md-gives", " → ", "span");
    put(made.outputs);
  }

  function drawFiles({ owned, fresh, used, shown }) {
    const isIn = (pairs, actor, name) => pairs.some(([a, n]) => a === actor && n === name);
    list.replaceChildren();
    list.hidden = !withFiles;
    actorParts.forEach(([head], i) => {
      for (const chip of head.querySelectorAll(".md-file")) {
        const { name } = chip.dataset;
        chip.classList.toggle("md-absent", !owned[i].includes(name));
        chip.classList.toggle("md-new", isIn(fresh, i, name));
        chip.classList.toggle("md-used", isIn(used, i, name));
      }
      if (!withFiles || !shown.includes(i) || !owned[i].length) return;
      const line = add(list, "");
      add(line, "", `${actors[i].name}: `, "b");
      for (const name of owned[i]) addFile(line, name);
    });
  }

  // Two actors can have the same name in different groups: "Client TLS", "Server TLS".
  const fullName = (i) => {
    const group = groups.filter((g) => g.first <= i && i <= g.last).at(-1);
    return group && actors.filter((a) => a.name === actors[i].name).length > 1 ? `${group.name} ${actors[i].name}` : actors[i].name;
  };

  // A message with the headers added by each level, one row per level.
  function drawPacket(packet) {
    wire.replaceChildren();
    wire.hidden = !packet;
    if (!packet) return;
    add(wire, "md-caption", "Encapsulation");
    wire.style.setProperty("--headers", packet.at(-1).headers.length);
    for (const { level, headers, data, encrypted, network, color } of packet) {
      const row = add(wire, "md-level");
      row.classList.toggle("md-network", network);
      row.style.setProperty("--color", color);
      add(row, "md-level-name", level, "span");
      const track = add(row, "md-track");
      track.style.setProperty("--missing", packet.at(-1).headers.length - headers.length);
      for (const header of headers) add(track, "md-header", header.name, "span").style.setProperty("--color", header.color);
      add(track, `md-data${encrypted ? " md-encrypted" : ""}`, (encrypted ? "🔒 " : "") + data, "span");
    }
  }

  // The most likely next words, each one with a bar.
  function drawBars({ words, chosen, actors: [actor] }) {
    bars.replaceChildren();
    bars.hidden = !words.length;
    bars.style.setProperty("--color", actors[actor].color);
    const largest = Math.max(...words.map(([, value]) => value));
    for (const [word, value] of words) {
      const row = add(bars, "md-word");
      row.classList.toggle("md-chosen", word === chosen);
      add(row, "", word, "span");
      add(row, "", value.toFixed(2), "span");
      add(add(row, "", "", "span"), "md-bar", "", "i").style.width = `${(value / largest) * 100}%`;
      add(row, "md-mark", word === chosen ? "chosen" : "", "span");
    }
    if (words.length) add(add(bars, "md-word"), "", "...", "span");
  }

  function show(number, moving) {
    const current = number - 1;
    openPart(steps[current]);                      // it changes the room for the messages
    const count = room();
    last = number;
    const first = Math.max(steps[current].start, number - count);
    container.classList.toggle("md-still", !moving);
    rows.forEach(({ row }, i) => {
      const hidden = i < first || i > current;
      // Hidden rows wait just outside the visible ones, ready to come in.
      row.style.setProperty("--slot", Math.max(-1, Math.min(i - first, count)));
      row.classList.toggle("md-hidden", hidden);
      row.classList.toggle("md-next", i > current);
      row.classList.toggle("md-current", i === current);
      row.setAttribute("aria-hidden", hidden);
    });
    const step = steps[current];
    drawFiles(step);
    drawCall(step);
    actorParts.forEach((parts, i) =>
      parts.forEach((part) => part.classList.toggle("md-involved", step.actors.includes(i))));

    const names = step.actors.map(fullName).join(" → ");
    who.textContent = names;
    explain.innerHTML = step.explain;
    content.textContent = step.content;
    const several = step.words.length > 0;           // then the content is the text before the next word
    caption.hidden = !step.content && !several || !!step.call;
    content.style.display = step.content ? "" : "none";
    caption.textContent = !several ? (withFiles ? "Content" : "Message content") : step.content ? "Next word after " : "Next word";
    if (several && step.content) add(caption, "md-before", step.content, "b");
    content.hidden = several;
    drawBars(step);
    drawPacket(step.packet);
    actorParts.forEach(([head], i) => {
      const mark = head.querySelector(".md-has");
      if (mark) mark.textContent = step.marks[i];
    });
    right.hidden = !step.content && !several && !step.call;
    for (const part of [text, left, content, bars]) part.scrollTop = 0;
    placeLabels();                                 // the current label is bold, thus wider
  }

  return { titles: steps.map((s) => s.label), show, stage: diagram,
    parts: parts.map((name, i) => ({ name, step: steps.findIndex((s) => s.part === i) + 1 })) };
};
