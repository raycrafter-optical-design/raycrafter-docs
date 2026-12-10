// A copy button at the top right of every Python example.
for (const pre of document.querySelectorAll("pre.python")) {
  const box = document.createElement("div");
  box.className = "code";
  pre.replaceWith(box);
  const button = document.createElement("button");
  button.type = "button";
  button.title = "Copy";
  button.setAttribute("aria-label", "Copy this code");
  const copy = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 5h9v9H5z"/><path d="M11 5V2H2v9h3"/></svg>';
  const done = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.5 3.5L13 4.5"/></svg>';
  button.innerHTML = copy;
  button.addEventListener("click", async () => {
    await navigator.clipboard.writeText(pre.textContent + "\n");
    button.innerHTML = done;
    setTimeout(() => (button.innerHTML = copy), 1500);
  });
  box.append(pre, button);
}
