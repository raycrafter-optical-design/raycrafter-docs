// StageBar: the numbered step buttons along the top of a teaching page, with previous and next.
// The left and right arrow keys step through them (unless a control has the focus), and the
// address carries the stage (#stage=3), so a stage can be linked to and survives a reload.
//
// Use:
//   const bar = new StageBar(element, {
//     stages: [{ label: "Paraxial", title: "A paraxial thin lens" }, ...],
//     onChange: (index) => showStage(index),
//   });
//   bar.start();   // reads the address and calls onChange once

export class StageBar {
  /**
   * @param {HTMLElement} container
   * @param {object} o
   * @param {{label: string, title?: string}[]} o.stages  label on the button; title as its tooltip
   * @param {(index: number) => void} o.onChange
   * @param {string} [o.hashKey="stage"]
   */
  constructor(container, { stages, onChange, hashKey = "stage" }) {
    this.stages = stages;
    this.onChange = onChange;
    this.hashKey = hashKey;
    this.index = 0;

    const nav = document.createElement("nav");
    nav.className = "stage-bar";
    nav.setAttribute("aria-label", "Stages");
    this.prev = button("‹", "Previous stage", () => this.set(this.index - 1));
    this.next = button("›", "Next stage", () => this.set(this.index + 1));
    this.prev.classList.add("step");
    this.next.classList.add("step");
    const list = document.createElement("ol");
    this.buttons = stages.map((s, i) => {
      const li = document.createElement("li");
      const b = button("", s.title ?? s.label, () => this.set(i));
      b.innerHTML = `<span class="num">${i + 1}</span><span class="text">${s.label}</span>`;
      li.append(b);
      list.append(li);
      return b;
    });
    nav.append(this.prev, list, this.next);
    container.append(nav);

    document.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const t = event.target;
      if (t.closest?.("input, textarea, select, [role=slider], [contenteditable]")) return;
      if (event.key === "ArrowRight") this.set(this.index + 1);
      else if (event.key === "ArrowLeft") this.set(this.index - 1);
      else return;
      event.preventDefault();
    });
    window.addEventListener("hashchange", () => this.set(this.fromHash(), { fromHash: true }));
  }

  /** Show the stage in the address (or the first) and call onChange. */
  start() {
    this.set(this.fromHash(), { force: true, fromHash: true });
  }

  fromHash() {
    const m = location.hash.match(new RegExp(`${this.hashKey}=(\\d+)`));
    return m ? Number(m[1]) - 1 : 0;
  }

  /** Go to stage `index` (0-based; clamped). */
  set(index, { force = false, fromHash = false } = {}) {
    const i = Math.max(0, Math.min(this.stages.length - 1, index));
    if (i === this.index && !force) return;
    this.index = i;
    this.buttons.forEach((b, k) => {
      b.classList.toggle("here", k === i);
      b.classList.toggle("done", k < i);
      b.setAttribute("aria-current", k === i ? "step" : "false");
    });
    this.prev.disabled = i === 0;
    this.next.disabled = i === this.stages.length - 1;
    if (!fromHash) history.replaceState(null, "", `#${this.hashKey}=${i + 1}`);
    this.onChange(i);
  }
}

function button(text, title, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.title = title;
  b.setAttribute("aria-label", title);
  b.addEventListener("click", onClick);
  return b;
}
