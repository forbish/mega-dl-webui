import assert from "node:assert/strict";
import { test } from "node:test";

test("theme follows the OS until the user toggles between light and dark", async (t) => {
  const button = { setAttribute: t.mock.fn() };
  const root = { dataset: {} };
  const system = { matches: false, addEventListener: t.mock.fn() };
  const storage = new Map();
  globalThis.matchMedia = () => system;
  globalThis.document = { documentElement: root, querySelector: () => button };
  const localStorage = {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  };
  Object.defineProperty(globalThis, "localStorage", { value: localStorage });

  const { initTheme, toggleTheme } = await import("../public/lib/theme.js");
  initTheme();
  assert.equal(root.dataset.theme, undefined);
  assert.equal(button.title, "Switch to dark mode");

  system.matches = true;
  system.addEventListener.mock.calls[0].arguments[1]();
  assert.equal(root.dataset.theme, undefined);
  assert.equal(button.title, "Switch to light mode");

  toggleTheme();
  assert.equal(root.dataset.theme, "light");
  assert.equal(storage.get("theme"), "light");

  toggleTheme();
  assert.equal(root.dataset.theme, "dark");
  assert.equal(storage.get("theme"), "dark");

  system.matches = false;
  system.addEventListener.mock.calls[0].arguments[1]();
  assert.equal(root.dataset.theme, "dark");
  assert.equal(button.title, "Switch to light mode");
  toggleTheme();
  assert.equal(root.dataset.theme, "light");

  delete root.dataset.theme;
  initTheme();
  assert.equal(root.dataset.theme, "light");
});
