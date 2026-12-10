// Click a picture in a row (.shots) to see it large, with its legend; the arrow buttons and the
// left and right keys step through the other pictures of the same row.
const box = document.createElement("dialog");
box.className = "lightbox";
box.innerHTML = `
  <button type="button" class="close" aria-label="Close">&times;</button>
  <div class="stage">
    <button type="button" class="previous" aria-label="Previous picture">&#8249;</button>
    <img alt="">
    <button type="button" class="next" aria-label="Next picture">&#8250;</button>
  </div>
  <p class="legend" aria-live="polite"></p>
  <p class="count"></p>`;
document.body.append(box);

let row = [];
let current = 0;

function show(index) {
  current = (index + row.length) % row.length; // round from the last to the first
  const figure = row[current];
  const small = figure.querySelector("img");
  const large = box.querySelector("img");
  large.src = figure.querySelector("a").href;
  large.alt = small.alt;
  const title = document.createElement("b");
  title.textContent = figure.querySelector("figcaption").textContent.trim();
  box.querySelector(".legend").replaceChildren(title, document.createElement("br"), figure.dataset.legend || "");
  box.querySelector(".count").textContent = `${current + 1} of ${row.length}`;
}

for (const shots of document.querySelectorAll(".shots")) {
  const figures = [...shots.querySelectorAll("figure")];
  figures.forEach((figure, index) => {
    figure.querySelector("a").addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return; // open in a new tab as usual
      event.preventDefault();
      row = figures;
      show(index);
      box.showModal();
    });
  });
}

box.querySelector(".previous").addEventListener("click", () => show(current - 1));
box.querySelector(".next").addEventListener("click", () => show(current + 1));
box.querySelector(".close").addEventListener("click", () => box.close());
box.addEventListener("click", (event) => {
  if (event.target === box) box.close(); // a click outside the box
});
box.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") show(current - 1);
  else if (event.key === "ArrowRight") show(current + 1);
  else return;
  event.preventDefault();
});
