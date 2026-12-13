const system = matchMedia("(prefers-color-scheme: dark)");
let mode = "system";

function nextMode() {
  const preferred = system.matches ? "dark" : "light";
  if (mode === "system") return system.matches ? "light" : "dark";
  return mode === preferred ? "system" : preferred;
}

function renderTheme() {
  const root = document.documentElement;
  const button = document.querySelector("#theme-toggle");
  if (mode === "system") delete root.dataset.theme;
  else root.dataset.theme = mode;
  button.dataset.mode = mode;
  const current =
    mode === "system" ? `System (${system.matches ? "dark" : "light"})` : mode;
  const label = `Theme: ${current}. Switch to ${nextMode()}.`;
  button.setAttribute("aria-label", label);
  button.title = label;
}

export function initTheme() {
  try {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") mode = saved;
  } catch {
    // The current tab can still switch themes when browser storage is blocked.
  }
  system.addEventListener("change", renderTheme);
  renderTheme();
}

export function toggleTheme() {
  mode = nextMode();
  renderTheme();
  try {
    if (mode === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", mode);
  } catch {
    // The chosen mode still applies to the current tab.
  }
}
