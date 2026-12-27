/* Controls shared by every kind of animation.
 *
 * A kind registers itself with
 *     StepByStep.kinds["name"] = (container, data, go) => ({ titles, show, stage, parts })
 * where titles is the list of the step titles, shown in large font above the
 * animation as in a slide (a kind must not repeat them), stage is the panel
 * with the main drawing, where the icon of the malicious attempts goes, parts
 * (optional) is the list of the parts of the example, { name, step, abuses } with their first step, and optionally the numbers,
 * from 0, of the parts that an attack abuses,
 * shown as buttons above the animation, and show(step, moving) draws
 * a step, counted from 1. "moving" is true only between neighbouring steps:
 * everything else must be instant. go(step) is for the kinds whose drawing can be clicked to change step.
 *
 * A kind can show the same example in several ways. Then, instead of titles and parts, it returns
 * views, a list of { id, name, titles, parts, from, color }: color (optional) is that of its button, "from" gives for each step its position in the
 * example, the same in all the views, so that the student stays at the same point when the view
 * changes. show receives the number of the view, from 0, as third argument.
 *
 * Before the first step there is the introduction, and after the last one the lessons learned: two panels
 * that cover the animation, written by build.py. A kind knows nothing about them. Here they are the steps 0 and count + 1.
 */
window.StepByStep = { kinds: {} };

document.addEventListener("DOMContentLoaded", () => {
  const $ = (id) => document.getElementById(id);
  const container = $("animation");
  const data = JSON.parse($("data").textContent);
  const { titles, show, stage, parts = [], views = [{ titles, parts }] } = StepByStep.kinds[container.dataset.kind](container, data, go);
  const introduction = $("introduction"), lessons = $("lessons");       // the network captures have no lessons
  const viewsPlace = [$("views").parentNode, $("views").nextSibling];     // a kind can move the buttons of the views
  let view = -1, count, last, segments, partButtons, ends, abuses = [];
  let current = -1, drawn = 0;                // drawn: the step under the panel
  if (data.attacks?.some(Boolean)) {      // the strip of the icon is there in every step: nothing moves
    stage.classList.add("with-attack");
    stage.append($("attack"));
  }

  // The buttons of a view: one for each step and for each part.
  function open(index) {
    view = index;
    current = -1;
    drawn = 0;
    const { titles, parts = [] } = views[view];
    count = titles.length;
    last = lessons ? count + 1 : count;
    // The lists for each step in the data (attacks, edit links) contain the steps of all the views.
    $("step-title").dataset.first = views.slice(0, view).reduce((sum, v) => sum + v.titles.length, 0);
    $("bar").replaceChildren();
    $("parts").replaceChildren();
    segments = titles.map((title, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.tabIndex = -1; // the keyboard has the arrow keys
      button.title = `${i + 1}. ${title}`;
      button.setAttribute("aria-label", `Step ${i + 1}: ${title}`);
      button.addEventListener("click", () => go(i + 1));
      $("bar").append(button);
      return button;
    });

    ends = [[introduction, 0], [lessons, count + 1]].filter(([panel]) => panel).map(([panel, step]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "end";
      button.tabIndex = -1;
      button.title = panel.dataset.title;
      button.setAttribute("aria-label", panel.dataset.title);
      button.addEventListener("click", () => go(step));
      $("bar")[step ? "append" : "prepend"](button);
      return { button, step };
    });

    partButtons = parts.map(({ name, step }, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.title = `Go to part ${i + 1}: ${name}`;
      button.setAttribute("aria-label", `Part ${i + 1}: ${name}`);
      const text = document.createElement("span");     // hidden on phones, except for the current part
      text.textContent = name;
      const side = views.length < 2 && data.sides?.[step - 1];      // who moves in this part
      if (side) {
        text.textContent = `${{ attack: "⚔️", defense: "🛡️", background: "📘" }[side]} ${name}`;
        button.dataset.side = side;
      }
      button.append(`${i + 1}.`, text);
      button.addEventListener("click", () => go(step));
      $("parts").append(button);
      return button;
    });
    $("parts").hidden = !parts.length;
    // A line from the parts that are abused to the attack that does it. Not on phones, where the buttons are narrow.
    abuses = parts.flatMap(({ abuses: list = [] }, i) => (list.length ? [{ from: Math.min(...list), to: i }] : []));
    $("parts").classList.toggle("with-abuses", abuses.length > 0);
    for (const line of abuses) {
      line.element = document.createElement("i");
      line.element.className = "abuse";
      line.element.append(document.createElement("span"));
      line.element.firstChild.textContent = "abused by";
      $("parts").append(line.element);
    }
    placeAbuses();
  }

  function placeAbuses() {
    for (const { from, to, element } of abuses) {
      const start = partButtons[from], before = partButtons[to - 1], end = partButtons[to];
      element.style.left = `${start.offsetLeft + 12}px`;
      element.style.width = `${end.offsetLeft + end.offsetWidth / 2 - start.offsetLeft - 12}px`;
      element.style.setProperty("--middle", `${(before.offsetLeft + before.offsetWidth - start.offsetLeft) / 2 - 12}px`);
    }
  }
  new ResizeObserver(placeAbuses).observe($("parts"));

  const viewButtons = views.length < 2 ? [] : views.map(({ name, color }, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    if (color) button.style.setProperty("--view", color);
    button.addEventListener("click", () => change(i));
    $("views").append(button);
    return button;
  });
  $("views").hidden = !viewButtons.length;

  function change(index) {               // to the step of the other view at the same point of the example
    if (current === 0) {                 // from the introduction, to the first step of a view
      if (index !== view) open(index);
      return go(1);
    }
    if (index === view) return;
    const place = views[view].from[current - 1];
    open(index);
    go(Math.max(1, views[view].from.findLastIndex((from) => from <= place) + 1));
  }

  function go(step) {
    step = Math.min(Math.max(step, 0), last);
    if (step === current) return;
    const { titles, parts = [] } = views[view];
    const panel = step === 0 ? introduction : step > count ? lessons : null;
    for (const p of [introduction, lessons]) if (p) p.hidden = p !== panel;
    container.closest(".example").classList.toggle("with-panel", Boolean(panel));
    if (panel) $("parts").before($("views"));        // visible above the panel
    else viewsPlace[0].insertBefore($("views"), viewsPlace[1]);
    // Under a panel there is always a step, so that a kind can measure its drawing.
    const real = Math.min(Math.max(step, 1), count);
    if (real !== drawn) show(real, !panel && Math.abs(step - current) === 1 && current > 0 && current <= count, view);
    drawn = real;
    current = step;
    viewButtons.forEach((b, i) => b.setAttribute("aria-pressed", !panel && i === view));
    ends.forEach((e) => {
      e.button.classList.toggle("done", e.step <= step);
      e.button.toggleAttribute("aria-current", e.step === step);
    });
    segments.forEach((s, i) => {
      s.classList.toggle("done", i < step);
      s.toggleAttribute("aria-current", i === step - 1);
    });
    const part = panel ? -1 : parts.findLastIndex((p) => p.step <= step);
    partButtons.forEach((b, i) => b.toggleAttribute("aria-current", i === part));
    const title = panel ? panel.dataset.title : titles[step - 1];
    $("step-title").dataset.step = step;
    $("step-title").dataset.panel = panel?.id ?? "";
    $("step-title").textContent = title;
    $("step-title").classList.toggle("long", title.length > 47);
    const attack = panel ? "" : data.attacks?.[Number($("step-title").dataset.first) + step - 1];           // a malicious attempt: "attacker" or "malware"
    $("attack").hidden = !attack;
    $("attack").dataset.type = $("attack").lastElementChild.textContent = attack || "";
    $("counter").textContent = panel ? (step ? "summary" : "introduction") : `step ${step} of ${count}`;
    $("back").disabled = $("restart").disabled = step === 0;
    $("forward").disabled = step === last;
    // replaceState: the browser's back button leaves the example.
    history.replaceState(null, "", panel ? `#${panel.id}` : views.length > 1 ? `#view=${views[view].id}&step=${step}` : `#step=${step}`);
  }

  function fromAddress() {
    const [, id, step] = /^#(?:view=(\w+)&)?step=(\d+)$/.exec(location.hash) ?? [];
    const index = Math.max(0, views.findIndex((v) => v.id !== undefined && v.id === id));
    if (index !== view) open(index);
    go(step ? Math.min(Math.max(Number(step), 1), count) : lessons && location.hash === "#lessons" ? last : 0);
  }

  $("back").addEventListener("click", () => go(current - 1));
  $("forward").addEventListener("click", () => go(current + 1));
  $("restart").addEventListener("click", () => go(0));
  window.addEventListener("hashchange", fromAddress);
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const target = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: last }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    go(target);
  });

  fromAddress();
});
