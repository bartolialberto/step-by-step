/* Controls shared by every kind of animation.
 *
 * A kind registers itself with
 *     StepByStep.kinds["name"] = (container, data, go) => ({ titles, show, stage, parts })
 * where titles is the list of the step titles, shown in large font above the
 * animation as in a slide (a kind must not repeat them), stage is the panel
 * with the main drawing, where the icon of the malicious attempts goes, parts
 * (optional) is the list of the parts of the example, { name, step } with their first step,
 * shown as buttons above the animation, and show(step, moving) draws
 * a step, counted from 1. "moving" is true only between neighbouring steps:
 * everything else must be instant. go(step) is for the kinds whose drawing can be clicked to change step.
 *
 * A kind can show the same example in several ways. Then, instead of titles and parts, it returns
 * views, a list of { id, name, titles, parts, from, color }: color (optional) is that of its button, "from" gives for each step its position in the
 * example, the same in all the views, so that the student stays at the same point when the view
 * changes. show receives the number of the view, from 0, as third argument.
 */
window.StepByStep = { kinds: {} };

document.addEventListener("DOMContentLoaded", () => {
  const $ = (id) => document.getElementById(id);
  const container = $("animation");
  const data = JSON.parse($("data").textContent);
  const { titles, show, stage, parts = [], views = [{ titles, parts }] } = StepByStep.kinds[container.dataset.kind](container, data, go);
  let view = -1, count, segments, partButtons;
  let current = 0;
  if (data.attacks?.some(Boolean)) {      // the strip of the icon is there in every step: nothing moves
    stage.classList.add("with-attack");
    stage.append($("attack"));
  }

  // The buttons of a view: one for each step and for each part.
  function open(index) {
    view = index;
    current = 0;
    const { titles, parts = [] } = views[view];
    count = titles.length;
    // The lists for each step in the data (attacks, edit links) contain the steps of all the views.
    $("step-title").dataset.first = views.slice(0, view).reduce((sum, v) => sum + v.titles.length, 0);
    viewButtons.forEach((b, i) => b.setAttribute("aria-pressed", i === view));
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

    partButtons = parts.map(({ name, step }, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.title = `Go to part ${i + 1}: ${name}`;
      button.setAttribute("aria-label", `Part ${i + 1}: ${name}`);
      const text = document.createElement("span");     // hidden on phones, except for the current part
      text.textContent = name;
      button.append(`${i + 1}.`, text);
      button.addEventListener("click", () => go(step));
      $("parts").append(button);
      return button;
    });
    $("parts").hidden = !parts.length;
  }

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
    if (index === view) return;
    const place = views[view].from[current - 1];
    open(index);
    go(Math.max(1, views[view].from.findLastIndex((from) => from <= place) + 1));
  }

  function go(step) {
    step = Math.min(Math.max(step, 1), count);
    if (step === current) return;
    const { titles, parts = [] } = views[view];
    show(step, Math.abs(step - current) === 1 && current > 0, view);
    current = step;
    segments.forEach((s, i) => {
      s.classList.toggle("done", i < step);
      s.toggleAttribute("aria-current", i === step - 1);
    });
    const part = parts.findLastIndex((p) => p.step <= step);
    partButtons.forEach((b, i) => b.toggleAttribute("aria-current", i === part));
    $("step-title").textContent = `${step}. ${titles[step - 1]}`;
    $("step-title").classList.toggle("long", titles[step - 1].length > 44);
    const attack = data.attacks?.[Number($("step-title").dataset.first) + step - 1];           // a malicious attempt: "attacker" or "malware"
    $("attack").hidden = !attack;
    $("attack").dataset.type = $("attack").lastElementChild.textContent = attack || "";
    $("counter").textContent = `step ${step} of ${count}`;
    $("back").disabled = $("restart").disabled = step === 1;
    $("forward").disabled = step === count;
    // replaceState: the browser's back button leaves the example.
    history.replaceState(null, "", views.length > 1 ? `#view=${views[view].id}&step=${step}` : `#step=${step}`);
  }

  function fromAddress() {
    const [, id, step] = /^#(?:view=(\w+)&)?step=(\d+)$/.exec(location.hash) ?? [];
    const index = Math.max(0, views.findIndex((v) => v.id !== undefined && v.id === id));
    if (index !== view) open(index);
    go(Number(step ?? 1));
  }

  $("back").addEventListener("click", () => go(current - 1));
  $("forward").addEventListener("click", () => go(current + 1));
  $("restart").addEventListener("click", () => go(1));
  window.addEventListener("hashchange", fromAddress);
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const target = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 1, End: count }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    go(target);
  });

  fromAddress();
});
