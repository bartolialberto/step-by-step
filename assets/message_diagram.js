/* Draws message diagrams. The data come from kind.py. */
StepByStep.kinds["message-diagram"] = (container, { visible, actors, groups, parts, steps }) => {
  const add = (parent, className, text = "", tag = "div") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };
  const center = (actor) => ((actor + 0.5) / actors.length) * 100; // in % of the width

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
    line.style.left = `${center(i)}%`;
    for (const part of [head, line]) part.style.setProperty("--color", actor.color);
    return [head, line];
  });

  const rows = steps.map((step, i) => {
    const [from, to = from] = step.actors;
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
      arrow.style.left = `${Math.min(center(from), center(to))}%`;
      arrow.style.width = `${Math.abs(center(from) - center(to))}%`;
      add(arrow, "md-shaft");
      if (step.outcome) add(arrow, "md-cross", "✗", "span");
      add(row, "md-number", i + 1, "span").style.left = `${center(from)}%`;
    }
    return { row, label, from, to };
  });

  // Labels are centered on their arrow, but never leave the diagram.
  function placeLabels() {
    const width = stage.clientWidth;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    for (const { label, from, to } of rows) {
      const span = (Math.abs(center(from) - center(to)) / 100) * width;
      label.style.maxWidth = `${Math.min(width - 8, Math.max(span - 3 * rem, 27 * rem))}px`;
      const middle = ((center(from) + center(to)) / 200) * width;
      const left = middle - label.offsetWidth / 2;
      label.style.left = `${Math.max(4, Math.min(left, width - label.offsetWidth - 4))}px`;
    }
  }
  // In a short window there is room for fewer messages.
  function room() {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    let count = visible;
    while (count > 2 && stage.clientHeight / count < 2.4 * rem) count--;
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
  const caption = add(right, "md-caption");
  const content = add(right, "", "", "pre");
  content.tabIndex = 0; // so that the keyboard can scroll it

  const bars = add(right, "md-bars");

  const wire = add(text, "md-packet");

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
    const current = number - 1, count = room();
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
    actorParts.forEach((parts, i) =>
      parts.forEach((part) => part.classList.toggle("md-involved", step.actors.includes(i))));

    const names = step.actors.map(fullName).join(" → ");
    who.textContent = names;
    explain.innerHTML = step.explain;
    content.textContent = step.content;
    const several = step.words.length > 0;           // then the content is the text before the next word
    caption.textContent = !several ? "Message content" : step.content ? "Next word after " : "Next word";
    if (several && step.content) add(caption, "md-before", step.content, "b");
    content.hidden = several;
    drawBars(step);
    drawPacket(step.packet);
    actorParts.forEach(([head], i) => {
      const mark = head.querySelector(".md-has");
      if (mark) mark.textContent = step.marks[i];
    });
    right.hidden = !step.content && !several;
    for (const part of [text, left, content, bars]) part.scrollTop = 0;
    placeLabels();                                 // the current label is bold, thus wider
  }

  return { titles: steps.map((s) => s.label), show, stage: diagram,
    parts: parts.map((name, i) => ({ name, step: steps.findIndex((s) => s.part === i) + 1 })) };
};
