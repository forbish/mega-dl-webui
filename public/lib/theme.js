const system = matchMedia("(prefers-color-scheme: dark)");
const root = document.documentElement;

function nextTheme() {
  const current = root.dataset.theme ?? (system.matches ? "dark" : "light");
  return current === "dark" ? "light" : "dark";
}

function updateButton() {
  const button = document.querySelector("#theme-toggle");
  const label = `Switch to ${nextTheme()} mode`;
  button.setAttribute("aria-label", label);
  button.title = label;
}

export function initTheme() {
  try {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") root.dataset.theme = saved;
  } catch {
    // The current tab can still switch themes when browser storage is blocked.
  }
  system.addEventListener("change", updateButton);
  updateButton();
}

export function toggleTheme() {
  const theme = nextTheme();
  root.dataset.theme = theme;
  updateButton();
  try {
    localStorage.setItem("theme", theme);
  } catch {
    // The chosen mode still applies to the current tab.
  }
}
