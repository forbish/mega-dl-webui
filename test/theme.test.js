import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the UI loads the pinned GlassKitPreset bundle once before local styles", () => {
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const styles = html.match(/<link\s+rel="stylesheet"[^>]*>/g);
  assert.equal(styles.length, 2);
  assert.ok(styles[0].includes('href="https://cdn.jsdelivr.net/gh/forbish/GlassKitPreset@v2.0.0/dist/glasskit-preset.css"'));
  assert.ok(styles[0].includes('integrity="sha384-/bjfObRDYEIxwA7tFV+e7+pP0sJmrkKaLrBJDJwKKvDDBDPIHFc/YNC2XwYnmk1H"'));
  assert.match(styles[0], /crossorigin="anonymous"/);
  assert.match(styles[0], /referrerpolicy="no-referrer"/);
  assert.match(styles[1], /href="style\.css"/);
});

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
  assert.equal(root.dataset.theme, "light");
  assert.equal(button.title, "Switch to dark mode");

  system.matches = true;
  system.addEventListener.mock.calls[0].arguments[1]();
  assert.equal(root.dataset.theme, "dark");
  assert.equal(storage.has("theme"), false);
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
