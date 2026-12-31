const system = matchMedia("(prefers-color-scheme: dark)");
const root = document.documentElement;
let preference;

function nextTheme() {
  return root.dataset.theme === "dark" ? "light" : "dark";
}

function applyTheme() {
  root.dataset.theme = preference ?? (system.matches ? "dark" : "light");
  const button = document.querySelector("#theme-toggle");
  const label = `Switch to ${nextTheme()} mode`;
  button.setAttribute("aria-label", label);
  button.title = label;
}

export function initTheme() {
  try {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") preference = saved;
  } catch {
    // The current tab can still switch themes when browser storage is blocked.
  }
  system.addEventListener("change", applyTheme);
  applyTheme();
}

export function toggleTheme() {
  preference = nextTheme();
  applyTheme();
  try {
    localStorage.setItem("theme", preference);
  } catch {
    // The chosen mode still applies to the current tab.
  }
}
