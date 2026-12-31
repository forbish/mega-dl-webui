import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the UI loads the pinned GlassKitPreset bundle once before local styles", () => {
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const styles = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)];
  assert.deepEqual(styles.map((match) => match[1]), [
    "vendor/glasskit-preset.css",
    "style.css",
  ]);
  const css = readFileSync(new URL("../public/vendor/glasskit-preset.css", import.meta.url));
  assert.equal(
    createHash("sha256").update(css).digest("hex"),
    "854d15a5d44ccf58db633241b3b4db90d6e185e4ac889d32a0930a53b2927224",
  );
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
