/* Draws message diagrams. The data come from kind.py. */
StepByStep.kinds["message-diagram"] = (container, { visible, actors, groups, areas, veil, parts, steps, files, cryptos, stores, items, store, bands: variants }, go, shownNumber) => {
  const add = (parent, className, text = "", tag = "div") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  };
  // In % of the width. A part can show only some of the actors.
  const ATTACKER = { name: "Attacker", color: "#c00000" };          // -1: a step under the red icon, on the right of the diagram
  const person = (i) => (i < 0 ? ATTACKER : actors[i]);
  const share = (shown) => shown.reduce((sum, a) => sum + actors[a].width, 0);
  const center = (actor, shown) => ((share(shown.slice(0, shown.indexOf(actor))) + actors[actor].width / 2) / share(shown)) * 100;

  const place = (actor, half, shown) => center(actor, shown) + (half === null ? 0 : ((half - 0.5) / 2) * (actors[actor].width / share(shown)) * 100);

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
  const strip = add(diagram, "md-badges");
  const shelf = add(diagram, "md-stores");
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
  // Bands behind the actors of an organization: the same place behind the boxes, behind the lines and in the row of the names.
  const areaNames = add(diagram, "md-area-names");
  areaNames.hidden = !areas.length;
  diagram.classList.toggle("md-with-areas", areas.length > 0);
  const bands = areas.map((area) => [heads, stage, areaNames].map((parent) => {
    const band = add(parent, "md-area");
    band.style.setProperty("--color", area.color);
    if (parent !== areaNames) return band;
    add(band, "md-long", area.name, "span");
    add(band, "md-short", area.short, "span").setAttribute("aria-hidden", "true");
    return band;
  }));

  // The veil covers the actors that cannot be seen from the organization, in the steps that ask for it.
  const veils = steps.some((step) => step.veil >= 0) ? [heads, stage, areaNames].map((parent) => add(parent, "md-veil")) : [];
  if (veils.length) {
    const words = add(veils[1], "md-veil-text");
    add(words, "md-long", veil.text, "span");
    add(words, "md-short", veil.short, "span").setAttribute("aria-hidden", "true");
  }
  function drawVeil({ veil: last, shown }) {
    for (const part of veils) {
      part.hidden = last < 0;
      part.style.left = `${((shown.indexOf(last) + 1) / shown.length) * 100}%`;
    }
  }

  // What an actor sees of a message that it has received: a veil on everything else, and a question mark on what it does not know.
  const doubts = steps.some((step) => step.unknown) ? ["md-veil md-doubt", "md-veil md-doubt", "md-question"].map((name) => add(diagram, name)) : [];
  if (doubts.length) {
    doubts[2].textContent = "?";
    doubts[2].setAttribute("role", "img");
  }
  function drawDoubt({ unknown, actors: [me] }) {
    for (const part of doubts) part.hidden = !unknown;
    if (!unknown || !doubts.length) return;
    const [what, message] = unknown, [before, after, mark] = doubts;
    const all = diagram.getBoundingClientRect(), room = stage.getBoundingClientRect(), names = heads.getBoundingClientRect();
    const mine = actorParts[me][0].getBoundingClientRect(), top = stores.length ? shelf.getBoundingClientRect().top : names.top;
    const put = (part, left, right) => {
      part.style.left = `${left - all.left - diagram.clientLeft}px`;
      part.style.width = `${Math.max(0, right - left)}px`;
      part.style.top = `${top - all.top - diagram.clientTop}px`;
      part.style.height = `${room.bottom - top}px`;
    };
    put(before, room.left, mine.left - 3);
    put(after, mine.right + 3, room.right);
    const size = mark.offsetWidth, sender = rows[message].from, middle = (sender + rows[message].to) / 2;
    let x = room.left + ((what === "sender" ? sender : middle) / 100) * room.width;
    if (what === "message") x = middle < rows[message].to ? Math.min(x, mine.left - size / 2 - 3) : Math.max(x, mine.right + size / 2 + 3);
    const y = what === "sender" ? (top + names.bottom) / 2 : names.bottom - size / 2;        // just above the message
    mark.style.left = `${x - all.left - diagram.clientLeft}px`;
    mark.style.top = `${y - all.top - diagram.clientTop}px`;
    mark.setAttribute("aria-label", `Unknown: ${what}`);
  }

  const halfLines = actors.map(({ halves, color }) => halves.map(() => {
    const line = add(stage, "md-line");
    line.style.setProperty("--color", color);
    return line;
  }));
  const actorParts = actors.map((actor, i) => {
    const head = add(heads, "md-actor");
    if (actor.halves.length) {                       // two halves with a dashed line in between, and the short name on it
      head.classList.add("md-halved");
      head.title = actor.name;
      actor.halves.forEach((half) => add(head, "md-half", half, "span"));
      add(head, "md-whole", actor.short, "span");
    } else {
      add(head, "md-long", actor.name, "span");
      add(head, "md-short", actor.short, "span").setAttribute("aria-hidden", "true");
    }
    if (steps.some((step) => step.marks[i])) add(head, "md-has", "", "b");
    const line = add(stage, `md-line${actor.halves.length ? " md-line-halved" : ""}`);
    if (withFiles) add(head, "md-files");
    if (steps.some((step) => step.identity[i])) add(head, "md-identity");
    for (const part of [head, line]) part.style.setProperty("--color", actor.color);
    return [head, line];
  });

  // ---- What the actors keep, above them: each row has its place from the beginning, so that nothing moves
  function writeName(parent, name) {                 // K_U is a K with a small U below it
    name.split(/K_([\w'-]+)/).forEach((piece, i) => {
      if (i % 2) parent.append("K");
      if (i % 2) add(parent, "", piece, "sub");
      else if (piece) parent.append(piece);
    });
  }
  const kindOf = (name) => items[name] ?? (/^K_priv-/.test(name) ? "private" : /^K_pub-/.test(name) ? "public" : /^CERT\(/.test(name) ? "certificate" : /^K_[^-\s]+-/.test(name) ? "session" : /^K_/.test(name) ? "hash" : undefined);   // also those that nobody keeps
  function addItem(parent, name) {
    const kind = kindOf(name), item = add(parent, `md-item md-item-${kind}${/K_(priv|pub)-X/.test(name) ? " md-item-forged" : ""}`, "", "span");
    item.style.setProperty("--color", store[kind]);
    item.title = `${name}: ${store.names[kind]}`;
    writeName(item, name);
    return item;
  }
  shelf.hidden = !stores.length;
  container.classList.toggle("md-kept", stores.length > 0);
  const cells = stores.length ? actors.map(() => add(shelf, "md-cell")) : [];
  const boxes = stores.map(({ actor, name, look, columns }) => {
    const box = add(cells[actor], `md-store md-${look}`), inside = add(box, "md-store-name", "", "div");
    box.style.setProperty("--color", store[look]);
    add(inside, "", name, "span");
    const table = add(box, "md-store-columns");
    return columns.flatMap((rows) => {
      const column = add(table, "md-store-column");
      return rows.flatMap((names) => {
        const row = add(column, "md-store-row");
        for (const n of names) {                     // "=text" is fixed, "=text|short" has another one on phones
          const [long, short = long] = n.startsWith("=") ? n.slice(1).replaceAll("_", " ").split("|") : [];
          if (!long) continue;
          add(add(row, "md-store-text", "", "span"), "md-wide", long, "span");
          add(row.lastChild, "md-narrow", short, "span").setAttribute("aria-hidden", "true");
        }
        return names.filter((n) => !n.startsWith("=")).map((n) => ({ name: n, item: addItem(row, n) }));
      });
    });
  });
  const storeParts = stores.length ? [...shelf.querySelectorAll(".md-store")] : [];
  const inOrder = stores.map((s, i) => i).sort((a, b) => stores[a].actor - stores[b].actor || a - b);      // storeParts goes from left to right
  storeParts.forEach((box, n) => (box.dataset.store = inOrder[n]));
  function drawLooks({ rules, titles, idle, warning, actors: active }) {
    for (const box of storeParts) {
      const number = box.dataset.store;
      box.querySelector(".md-store-name span").textContent = titles[number] ?? stores[number].name;
      box.querySelector(".md-rules")?.remove();
      if (rules[number]) for (const [list, text] of rules[number].map((text, i, all) => [i ? box.lastChild : add(box, "md-rules"), text])) addNoted(list, text, "div");
    }
    actorParts.forEach(([head, line], i) => {
      for (const part of [head, line, cells[i]]) part?.classList.toggle("md-idle", idle.includes(i) && !active.includes(i));
    });
    caution.hidden = !warning;
    caution.textContent = warning && `⚠ ${warning}`;
  }
  function addNoted(parent, text, tag) {             // a text that ends with " !" is where the attack will come from
    const noted = text.endsWith(" !"), element = add(parent, noted ? "md-noted" : "", "", tag);
    writeName(element, noted ? `⚠ ${text.slice(0, -2)}` : text);
    return element;
  }
  if (stores.length) actorParts.forEach(([head], i) => {          // exactly above each other, and above the lines
    for (const element of [head, cells[i]]) element.style.setProperty("--share", `${(actors[i].width / share(actors.map((_, a) => a))) * 100}%`);
  });
  function drawStores({ kept, stored, stolen }) {
    const isIn = (pairs, box, name) => pairs.some(([b, n]) => b === box && n === name);
    boxes.forEach((list, b) => list.forEach(({ name, item }) => {
      item.hidden = !kept[b].includes(name);
      item.classList.toggle("md-item-new", isIn(stored, b, name));
      item.classList.toggle("md-item-stolen", isIn(stolen, b, name));
    }));
  }

  // ---- An attack: badges on the actors for the whole part, then the threat model, the likelihood or the logs instead of the messages
  const withBoards = steps.some((step) => step.board);
  strip.hidden = !withBoards;
  container.classList.toggle("md-attacks", withBoards);
  const BLIND = '<svg viewBox="0 0 24 24" role="img" aria-label="sees nothing"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 21 20 3"/></svg>';
  const TARGET = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.6"/></svg>';
  const KEY = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.5" cy="12" r="4.5"/><path d="M12 12h10M18 12v4.5M21.5 12v3.5"/></svg>';
  const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.500 15.500 19 19M19 5l-3.500 3.500M8.500 15.500 5 19"/></svg>';
  const WARN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 21h20zM12 10v5M12 17.500v1"/></svg>';
  const pins = withBoards ? actors.map(() => add(strip, "md-pin-cell")) : [];
  const logs = withBoards && stores.length ? cells.map((cell) => add(cell, "md-log")) : [];
  const board = add(stage, "md-board");
  board.hidden = true;
  if (withBoards) pins.forEach((pin, i) => pin.style.setProperty("--share", `${(actors[i].width / share(actors.map((_, a) => a))) * 100}%`));
  function drawBadges({ badges }) {
    pins.forEach((cell, i) => {
      cell.replaceChildren();
      const { needs, target, reached } = badges;
      if (needs[i]) add(cell, "md-pin md-needs", "", "span").insertAdjacentHTML("beforeend", KEY);
      if (needs[i]) add(cell.lastChild, "", needs[i], "span");
      if (target[i]) add(cell, `md-pin md-target${reached ? ` md-reached-${reached}` : ""}`, "", "span").insertAdjacentHTML("beforeend", TARGET);
      if (target[i]) add(cell.lastChild, "", target[i] + (reached === "yes" ? " ✓" : reached ? " (partly)" : ""), "span");
      actorParts[i][0].classList.toggle("md-controlled", !!needs[i]);
    });
  }
  function addGauge(parent, title, [word, level], note, ends) {
    const gauge = add(parent, "md-gauge");
    add(gauge, "md-gauge-title", title);
    const bar = add(gauge, `md-gauge-bar${ends.length ? " md-gauge-range" : ""}`);
    if (ends.length) return ends.forEach((end) => add(bar, "", end, "span"));
    for (let i = 1; i <= 3; i++) add(bar, i <= level ? `md-level-${level}` : "", "", "i");
    const words = add(gauge, "md-gauge-word", "", "span");
    add(words, "", word, "b");
    if (note) words.append(` ${note}`);
  }
  const CASES = ["1 log", "2 events, 1 computer", "2 computers"];
  let compared = null;                                // the line between two logs, with its text
  function drawBoard({ board: now }) {
    board.hidden = !now;
    board.replaceChildren();
    left.querySelector(".md-log-list")?.remove();
    compared = null;
    const logged = now?.kind === "logs";
    shelf.classList.toggle("md-logged", logged);
    shelf.classList.toggle("md-aside", ["facts", "purpose"].includes(now?.kind) || !!now?.abuses?.length);      // on phones the facts take its place
    if (!now) return;
    board.className = `md-board md-board-${now.kind}`;
    if (now.kind === "threat") {
      for (const [kind, icon, title, text] of [["needs", KEY, "Threat model", now.threat], ["target", TARGET, "Objective", now.objective]]) {
        const box = add(board, `md-claim md-claim-${kind}`);
        box.innerHTML = icon;
        const words = add(box, "");
        add(words, "", title, "b");
        add(words, "", text, "span");
      }
    }
    const toParts = (box, list) => list.forEach(([number, name, step], i) => {
      if (i) box.append(", ");
      const link = add(box, "", `${number + 1}. ${name}`, "a");
      link.href = `#step=${shownNumber(step)}`;
    });
    if (now.kind === "threat" && now.abuses.length) {
      const box = add(board, "md-claim md-claim-abuses");
      box.innerHTML = GEAR;
      const words = add(box, "");
      add(words, "", "Abuses", "b");
      toParts(add(words, "", "", "span"), now.abuses);
    }
    if (now.kind === "purpose") {
      for (const [kind, icon, title, text] of [["purpose", GEAR, "Legitimate functionality", now.purpose], ["weakness", WARN, "Will be abused in part ", now.weakness]]) {
        const box = add(board, `md-claim md-claim-${kind}`);
        box.innerHTML = icon;
        const words = add(box, ""), head = add(words, "", title, "b");
        if (kind === "weakness") toParts(head, now.abused);
        add(words, "", text, "span");
      }
    }
    if (now.kind === "facts") {
      for (const [title, text] of now.facts) {
        const words = add(add(board, "md-claim md-claim-fact"), "");
        add(words, "", title, "b");
        add(words, "", text, "span");
      }
    }
    if (now.kind === "chances") {
      addGauge(board, "Getting what is needed", now.needs, "", []);
      addGauge(board, "Then, success", now.success, now.note, now.ends);
      const fails = add(board, "md-fails");
      add(fails, "md-gauge-title", "What makes it fail");
      const list = add(fails, "", "", "ul");
      for (const text of now.fails) add(list, "", text, "li");
    }
    if (!logged) return;
    now.sheets.forEach(({ rows, blind }, i) => {
      const sheet = logs[i];
      sheet.replaceChildren();
      sheet.className = `md-log${rows.length ? "" : " md-log-blind"}${now.case === 0 && now.ends[0][0] === i ? " md-log-enough" : ""}`;
      sheet.hidden = !rows.length && !blind;
      add(sheet, "md-log-name", "Log");
      for (const [number, text] of rows) {
        const row = add(sheet, "md-log-row");
        add(row, "md-log-number", number, "b");
        add(row, "", text, "span");
      }
      if (blind) add(sheet, "md-log-row", "", "div").innerHTML = BLIND;
      if (blind) add(sheet.lastChild, "", blind, "span");
    });
    const small = add(left, "md-log-list");           // on phones the boxes have only the numbers
    left.insertBefore(small, explain);
    now.sheets.forEach(({ rows, blind }, i) => {
      for (const [number, text] of rows) add(add(small, ""), "md-log-number", number, "b").after(` ${actors[i].short}: ${text}`);
      if (blind) add(small, "", `${actors[i].short}: ${blind}`).insertAdjacentHTML("afterbegin", BLIND);
    });
    const line = add(board, `md-compare${now.case ? "" : " md-compare-one"}`), text = add(board, `md-compare-text${now.case ? "" : " md-compare-one"}`);
    if (now.case) add(line, "", "≠", "b");
    text.textContent = now.case ? "" : "This log is enough";
    if (now.case) add(text, "", "Compare: ", "b").after(now.text);
    const x = now.ends.map(([actor, half]) => place(actor, half, actors.map((_, a) => a)));
    compared = { line, text, x: [Math.min(...x), Math.max(...x)] };
    const cases = add(board, "md-cases");
    CASES.forEach((name, i) => add(cases, i === now.case ? "md-case-now" : "", name, "span"));
  }
  function placeBoard() {
    if (!compared) return;
    const { line, text, x: [from, to] } = compared, width = stage.clientWidth;
    line.style.left = `${from}%`;
    line.style.width = `${to - from}%`;
    text.style.left = `${Math.max(2, Math.min(((from + to) / 200) * width - text.offsetWidth / 2, width - text.offsetWidth - 2))}px`;
  }

  const legend = add(diagram, "md-legend");
  legend.hidden = !withFiles && !stores.length;
  if (stores.length) for (const [kind, name] of Object.entries(store.names).filter(([kind]) => Object.values(items).includes(kind))) add(legend, "md-key", name, "span").style.setProperty("--color", store[kind]);

  // At the beginning of a part: its actors, with the place for all the files that they will have.
  let part = null;
  function openPart({ part: number, shown }) {
    if (part === number) return;
    part = number;
    const own = steps.filter((s) => s.part === number);
    strip.hidden = !own.some((s) => Object.keys(s.badges.needs).length + Object.keys(s.badges.target).length);
    container.classList.toggle("md-banded", own.some((s) => s.band !== null));       // more room for the messages
    actorParts.forEach(([head, line], i) => {
      for (const element of [head, line]) element.hidden = !shown.includes(i);
      line.style.left = `${center(i, shown)}%`;
      halfLines[i].forEach((half, n) => {
        half.hidden = !shown.includes(i);
        half.style.left = `${place(i, n, shown)}%`;
      });
      const box = head.querySelector(".md-files");
      box?.replaceChildren();
      if (box) for (const name of new Set(own.flatMap((s) => s.owned[i]))) addFile(box, name).dataset.name = name;
    });
    areas.forEach((area, i) => {
      const places = area.actors.filter((a) => shown.includes(a)).map((a) => shown.indexOf(a));
      for (const band of bands[i]) {
        band.hidden = !places.length;
        band.style.left = `${(Math.min(...places) / shown.length) * 100}%`;
        band.style.width = `${(places.length / shown.length) * 100}%`;
      }
    });
    if (stores.length) return;
    legend.replaceChildren();
    const names = [...new Set(own.flatMap((s) => s.owned.flat()))];
    for (const [id, { name, color }] of Object.entries(cryptos)) {
      if (names.some((n) => files[n].crypto.includes(id))) add(legend, "md-key", name, "span").style.setProperty("--color", color);
    }
    if (names.some((n) => files[n].secret)) add(legend, "md-key md-key-secret", "Secret", "span").insertAdjacentHTML("afterbegin", EYE);
  }

  const rows = steps.map((step, i) => {
    const [from, to = from] = step.actors;
    const at = (actor) => (actor < 0 ? 100 : place(actor, step.halves[step.actors.indexOf(actor)], step.shown));
    const action = step.actors.length === 1;
    const row = add(stage, `md-row ${action ? "md-action" : "md-message"}${from < 0 ? " md-by-attacker" : ""}`);
    const theft = step.actors.length > 1 && step.stolen?.length > 0;
    row.style.setProperty("--color", theft ? store.stolen : person(from).color);
    const label = add(row, "md-label");
    if (action) add(label, "md-number", shownNumber(i + 1), "span");
    row.classList.toggle("md-secure", step.secure);          // for example a message on HTTPS
    if (step.secure) label.append("🔒 ");
    let rest = step.label;
    for (const piece of step.highlight) {            // what changes from the band before
      const at = rest.indexOf(piece);
      if (at < 0) continue;
      writeName(label, rest.slice(0, at));
      writeName(add(label, "", "", "mark"), piece);
      rest = rest.slice(at + piece.length);
    }
    writeName(label, rest);
    if (step.warning) add(label, "md-warn", "⚠", "span").setAttribute("aria-label", "will be abused");
    if (step.repeat) add(label, "md-repeat", step.repeat, "span");
    if (action && step.outcome) {
      const mark = add(label, `md-outcome md-${step.outcome === "question" ? "asked" : step.outcome}`, { ok: "✓", question: "?" }[step.outcome] ?? "✗", "span");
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
      add(row, "md-number", shownNumber(i + 1), "span").style.left = `${at(from)}%`;
    }
    return { row, label, from: at(from), to: at(to), attacker: from < 0 };
  });

  // The line below the red icon, for the steps of the attacker. It returns its place, from the left of the stage.
  const attackLine = document.createElement("div");
  attackLine.className = "md-attack-line";
  if (steps.some((step) => step.actors[0] < 0)) diagram.append(attackLine);
  function placeAttackLine() {
    const icon = diagram.querySelector(".attack")?.getBoundingClientRect(), all = diagram.getBoundingClientRect(), room = stage.getBoundingClientRect();
    if (!icon?.width || attackLine.hidden) return room.width;
    const x = icon.left + icon.width / 2;
    attackLine.style.left = `${x - all.left - diagram.clientLeft}px`;
    attackLine.style.top = `${icon.bottom - all.top}px`;
    attackLine.style.height = `${room.bottom - icon.bottom}px`;
    return x - room.left;
  }

  // Labels are centered on their arrow, but never leave the diagram.
  function placeLabels() {
    const width = stage.clientWidth;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const strip = attackLine.isConnected ? placeAttackLine() : 0;
    for (const { label, from, to, attacker } of rows) {
      const span = (Math.abs(from - to) / 100) * width;
      label.style.maxWidth = `${Math.min(width - 8, Math.max(span - 3 * rem, 27 * rem))}px`;
      const middle = attacker ? strip : ((from + to) / 200) * width;
      const left = middle - label.offsetWidth / 2, end = attacker ? diagram.getBoundingClientRect().right - stage.getBoundingClientRect().left : width;
      label.style.left = `${Math.max(4, Math.min(left, end - label.offsetWidth - 4))}px`;
    }
  }
  // In a short window there is room for fewer messages.
  function room() {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    let count = visible;
    while (count > (withFiles || stores.length ? 1 : 2) && stage.clientHeight / count < (withFiles || stores.some((s) => s.look === "card") ? 2.8 : 2.4) * rem) count--;
    stage.style.setProperty("--visible", count);
    return count;
  }
  // ---- Bands: the messages of a variant below those of the variants before it, in gray. If there is no room, a line for each of them
  const bandParts = variants.map(({ name }) => {
    const band = add(stage, "md-band");
    add(band, "", name, "span");
    stage.prepend(band);
    return band;
  });
  const strips = add(stage, "md-strips");
  function bandLayout(current) {
    const step = steps[current], isMessage = (i) => steps[i].actors.length === 2;
    bandParts.forEach((band) => (band.hidden = true));
    strips.replaceChildren();
    stage.style.setProperty("--top", "0px");
    if (step.board || step.band === null) return null;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), all = steps.map((_, i) => i);
    const before = all.filter((i) => steps[i].part === step.part && steps[i].band !== null && steps[i].band < step.band && isMessage(i));
    let own = all.filter((i) => i <= current && steps[i].part === step.part && steps[i].band === step.band && (isMessage(i) || i === current));
    const elsewhere = steps.some((s) => s.band !== null && s.band < step.band && s.part !== step.part);
    const size = Math.max(own.length, all.filter((i) => steps[i].part === step.part && steps[i].band === step.band && isMessage(i)).length);
    const whole = all.filter((i) => steps[i].part === step.part && steps[i].band !== null && isMessage(i)).length;      // the same rows for all the bands of the part
    const total = Math.max(before.length + size, whole), small = elsewhere || stage.clientHeight / total < 2.45 * rem;
    let top = 0, count = Math.max(total, visible);
    if (small) {
      for (const { name, summary } of variants.slice(0, step.band)) {
        const strip = add(strips, "", "", "div");
        add(strip, "", `${name}: `, "b");
        writeName(strip, summary);
      }
      top = strips.offsetHeight + (step.band ? 2 : 0);
      count = Math.max(1, Math.min(3, Math.floor((stage.clientHeight - top) / (2.45 * rem))));
      own = own.slice(-count);
    } else for (const n of new Set(before.map((i) => steps[i].band))) {
      const mine = before.filter((i) => steps[i].band === n);
      placeBand(bandParts[n], before.indexOf(mine[0]) / count, mine.length / count, false);
    }
    const start = small ? 0 : before.length;
    if (!small) placeBand(bandParts[step.band], start / count, 1 - start / count, true);
    else if (count > 1) { placeBand(bandParts[step.band], 0, 1, true); bandParts[step.band].style.top = `${top}px`; bandParts[step.band].style.height = `calc(100% - ${top}px)`; }
    stage.style.setProperty("--top", `${top}px`);
    return { count, place: new Map([...(small ? [] : before), ...own].map((i, slot) => [i, slot])) };
  }
  function placeBand(band, from, size, now) {
    band.hidden = false;
    band.style.top = `${from * 100}%`;
    band.style.height = `${size * 100}%`;
    band.classList.toggle("md-band-now", now);
  }

  let last = 0;
  new ResizeObserver(() => {
    placeLabels();
    placeBoard();
    if (last) show(last, false);
  }).observe(stage);
  document.fonts?.ready.then(placeLabels);

  // ---- Infection chain: the payloads executed so far, each with its role
  const chain = add(container, "md-chain");
  function drawChain({ chain: payloads, part: number }) {
    chain.hidden = !steps.some((s) => s.part === number && s.chain.length);
    chain.replaceChildren();
    add(chain, "md-caption", "Infection chain", "span");
    if (!payloads.length) add(chain, "md-not-yet", "not started yet", "span");
    payloads.forEach(([role, name], i) => {
      if (i) add(chain, "md-gives", "→", "span");
      const { name: roleName, color } = cryptos[`payload-${role}`];
      const item = add(chain, "md-payload", "", "span");
      item.style.setProperty("--color", color);
      add(item, "", name, "b");
      add(item, "", roleName, "small");
    });
  }

  // ---- Text
  const text = add(container, "md-text");
  text.setAttribute("aria-live", "polite");
  const left = add(text, "md-explain");
  const who = add(left, "md-caption");
  const explain = add(left, "");
  const caution = add(left, "md-warning");
  caution.hidden = true;
  const right = add(text, "md-content");
  const call = add(right, "md-call");
  const caption = add(right, "md-caption");
  const content = add(right, "", "", "pre");
  content.tabIndex = 0; // so that the keyboard can scroll it

  // The pieces of a message: a sealed one has the name of its key and a padlock, open if the receiver has the key.
  const pieces = add(right, "md-pieces");
  function drawPieces({ pieces: list = [], actors: ends }) {
    pieces.replaceChildren();
    pieces.hidden = !list.length;
    for (const { name, key, inside, open, sealed, signed } of list) {
      const box = add(pieces, `md-piece${key ? (open ? " md-open" : " md-closed") : ""}`);
      if (key) {
        const lock = add(box, "md-lock");
        add(lock, "", open ? "🔓" : "🔒", "span");
        writeName(add(lock, "", "", "b"), key);
        add(lock, "md-who", (sealed ? store.sealed : open ? store.can : store.cannot).replace("{}", person(ends.at(-1)).halves?.length ? person(ends.at(-1)).short : person(ends.at(-1)).name), "small");
      }
      if (signed) {
        box.classList.add("md-signed");
        const seal = add(box, "md-lock", "🖋 ");
        add(seal, "md-who", store.signed, "small");
        addItem(seal, signed);
      }
      const row = add(box, "md-inside");
      if (name) writeName(add(row, "md-piece-name", "", "b"), name);
      for (const text of inside) {
        if (kindOf(text)) addItem(row, text);
        else if (text.endsWith(" ?")) add(add(row, "md-doubtful", `${text.slice(0, -2)} `, "span"), "", "?", "b");
        else addNoted(row, text, "span");
      }
    }
  }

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

  // The current name or address of an actor. When it changes, the pattern of the box and of the line changes too.
  function drawIdentity({ identity, part: number }) {
    const own = steps.filter((s) => s.part === number);
    actorParts.forEach(([head, line], i) => {
      const box = head.querySelector(".md-identity"), now = identity[i];
      if (!box) return;
      box.style.minHeight = `${Math.max(...own.map((s) => s.identity[i]?.lines.length ?? 0))}lh`;    // the boxes do not grow later
      box.replaceChildren();
      for (const text of now?.lines ?? []) {
        const row = add(box, now.new.includes(text) ? "md-changed" : "", "", "span");
        text.split(/(?=[.:])/).forEach((piece, n) => {     // on phones a line can break before a dot
          if (n) row.append(document.createElement("wbr"));
          row.append(piece);
        });
      }
      for (const part of [head, line]) part.dataset.pattern = now ? now.version % 4 : 0;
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
    bars.style.setProperty("--color", person(actor).color);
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
    drawChain(steps[current]);                     // before room(): the strip takes some height
    drawIdentity(steps[current]);
    openPart(steps[current]);                      // it changes the room for the messages
    const seen = steps[current].unknown?.[1];      // then only the received message and the current step, whose label is also the title: a short window omits it
    const banded = bandLayout(current);
    const count = banded ? banded.count : seen === undefined ? room() : Math.min(room(), 2);
    stage.style.setProperty("--visible", count);
    last = number;
    const first = Math.max(steps[current].start, number - count);
    container.classList.toggle("md-still", !moving);
    rows.forEach(({ row }, i) => {
      const hidden = banded ? !banded.place.has(i) : seen === undefined ? i < first || i > current : i !== seen && (i !== current || count < 2);
      const boarded = steps[current].board || steps[i].board;      // these steps have no message
      const slot = banded ? banded.place.get(i) ?? (i < current ? -1 : count) : seen === undefined ? i - first : i === seen ? 0 : i === current ? 1 : i < current ? -1 : count;
      // Hidden rows wait just outside the visible ones, ready to come in.
      row.style.setProperty("--slot", Math.max(-1, Math.min(slot, count)));
      row.classList.toggle("md-hidden", hidden || !!boarded);
      row.classList.toggle("md-next", i > current);
      row.classList.toggle("md-current", i === current);
      row.classList.toggle("md-seen", i === seen);
      row.setAttribute("aria-hidden", hidden || !!boarded);
    });
    const step = steps[current];
    drawFiles(step);
    if (stores.length) drawStores(step);
    drawLooks(step);
    drawPieces(step);
    drawVeil(step);
    drawCall(step);
    attackLine.hidden = step.actors[0] >= 0;
    if (!attackLine.hidden) setTimeout(placeLabels);       // the icon appears after this function
    actorParts.forEach((parts, i) => {
      const involved = !step.board && step.actors.includes(i), half = involved ? step.halves[step.actors.indexOf(i)] : null;
      parts.forEach((part) => part.classList.toggle("md-involved", involved));
      [parts[0].querySelectorAll(".md-half"), halfLines[i]].forEach((list) =>
        list.forEach((part, n) => part.classList.toggle("md-involved", involved && (half === null || half === n))));
    });

    const names = step.actors.map((a, n) => (a < 0 ? ATTACKER.name : fullName(a) + (step.halves[n] === null ? "" : `, ${actors[a].halves[step.halves[n]]}`))).join(" → ");
    who.textContent = step.board && step.board.kind !== "facts" ? { purpose: "Preliminary", threat: "Threat model", chances: "Likelihood", logs: "Detection" }[step.board.kind] : names;
    explain.innerHTML = step.explain;
    content.textContent = step.content;
    const several = step.words.length > 0;           // then the content is the text before the next word
    const sealed = step.pieces?.length > 0;
    caption.hidden = !step.content && !several && !sealed || !!step.call;
    content.style.display = step.content ? "" : "none";
    caption.textContent = !several ? step.content_name || (withFiles || step.actors.length === 1 ? "Content" : "Message content") : step.content ? "Next word after " : "Next word";
    caption.classList.toggle("md-named", !several && !!step.content_name);
    if (several && step.content) add(caption, "md-before", step.content, "b");
    content.hidden = several;
    drawBars(step);
    drawPacket(step.packet);
    actorParts.forEach(([head], i) => {
      const mark = head.querySelector(".md-has");
      if (mark) mark.textContent = step.marks[i];
    });
    right.hidden = !step.content && !several && !step.call && !sealed;
    for (const part of [text, left, content, bars]) part.scrollTop = 0;
    placeLabels();                                 // the current label is bold, thus wider
    drawDoubt(step);
    if (withBoards) {
      drawBadges(step);
      drawBoard(step);
      placeBoard();
    }
  }

  return { titles: steps.map((s) => s.label), show, stage: diagram,
    parts: parts.map((name, i) => ({ name, step: steps.findIndex((s) => s.part === i) + 1, abuses: steps.find((s) => s.part === i).board?.abuses?.map(([part]) => part) })) };
};
