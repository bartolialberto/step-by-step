/* Controls shared by every kind of animation.
 *
 * A kind registers itself with
 *     StepByStep.kinds["name"] = (container, data) => ({ titles, show, stage, parts })
 * where titles is the list of the step titles, shown in large font above the
 * animation as in a slide (a kind must not repeat them), stage is the panel
 * with the main drawing, where the icon of the malicious attempts goes, parts
 * (optional) is the list of the parts of the example, { name, step } with their first step,
 * shown as buttons above the animation, and show(step, moving) draws
 * a step, counted from 1. "moving" is true only between neighbouring steps:
 * everything else must be instant.
 */
window.StepByStep = { kinds: {} };

document.addEventListener("DOMContentLoaded", () => {
  const $ = (id) => document.getElementById(id);
  const container = $("animation");
  const data = JSON.parse($("data").textContent);
  const { titles, show, stage, parts = [] } = StepByStep.kinds[container.dataset.kind](container, data);
  const count = titles.length;
  let current = 0;
  if (data.attacks?.some(Boolean)) {      // the strip of the icon is there in every step: nothing moves
    stage.classList.add("with-attack");
    stage.append($("attack"));
  }

  const segments = titles.map((title, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.tabIndex = -1; // the keyboard has the arrow keys
    button.title = `${i + 1}. ${title}`;
    button.setAttribute("aria-label", `Step ${i + 1}: ${title}`);
    button.addEventListener("click", () => go(i + 1));
    $("bar").append(button);
    return button;
  });

  const partButtons = parts.map(({ name, step }, i) => {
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

  function go(step) {
    step = Math.min(Math.max(step, 1), count);
    if (step === current) return;
    show(step, Math.abs(step - current) === 1 && current > 0);
    current = step;
    segments.forEach((s, i) => {
      s.classList.toggle("done", i < step);
      s.toggleAttribute("aria-current", i === step - 1);
    });
    const part = parts.findLastIndex((p) => p.step <= step);
    partButtons.forEach((b, i) => b.toggleAttribute("aria-current", i === part));
    $("step-title").textContent = `${step}. ${titles[step - 1]}`;
    const attack = data.attacks?.[step - 1];           // a malicious attempt: "attacker" or "malware"
    $("attack").hidden = !attack;
    $("attack").dataset.type = $("attack").lastElementChild.textContent = attack || "";
    $("counter").textContent = `step ${step} of ${count}`;
    $("back").disabled = $("restart").disabled = step === 1;
    $("forward").disabled = step === count;
    // replaceState: the browser's back button leaves the example.
    history.replaceState(null, "", `#step=${step}`);
  }

  const fromAddress = () => Number(/^#step=(\d+)$/.exec(location.hash)?.[1] ?? 1);

  $("back").addEventListener("click", () => go(current - 1));
  $("forward").addEventListener("click", () => go(current + 1));
  $("restart").addEventListener("click", () => go(1));
  window.addEventListener("hashchange", () => go(fromAddress()));
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const target = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 1, End: count }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    go(target);
  });

  go(fromAddress());
});
