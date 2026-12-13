import assert from "node:assert/strict";
import { test } from "node:test";

test("theme switches away from the system setting and can return to it", async (t) => {
  const button = { dataset: {}, setAttribute: t.mock.fn() };
  const root = { dataset: {} };
  const system = { matches: false, addEventListener: t.mock.fn() };
  const storage = new Map();
  globalThis.matchMedia = () => system;
  globalThis.document = { documentElement: root, querySelector: () => button };
  const localStorage = {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  Object.defineProperty(globalThis, "localStorage", { value: localStorage });

  const { initTheme, toggleTheme } = await import("../public/lib/theme.js");
  initTheme();
  assert.equal(button.dataset.mode, "system");
  assert.equal(root.dataset.theme, undefined);

  toggleTheme();
  assert.equal(root.dataset.theme, "dark");
  assert.equal(storage.get("theme"), "dark");

  toggleTheme();
  assert.equal(root.dataset.theme, "light");

  toggleTheme();
  assert.equal(root.dataset.theme, undefined);
  assert.equal(storage.has("theme"), false);

  system.matches = true;
  system.addEventListener.mock.calls[0].arguments[1]();
  assert.match(button.title, /System \(dark\)/);
  toggleTheme();
  assert.equal(root.dataset.theme, "light");
});
