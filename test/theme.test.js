import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the UI loads the pinned GlassKitPreset bundle once before local styles", async () => {
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const styles = html.match(/<link\s+rel="stylesheet"[^>]*>/g);
  assert.equal(styles.length, 2);
  const [, href, integrity] = styles[0].match(
    /href="(https:\/\/cdn\.jsdelivr\.net\/gh\/forbish\/GlassKitPreset@v[1-9]\d*\.\d+\.\d+\/dist\/glasskit-preset\.css)"\s+integrity="(sha384-[A-Za-z0-9+/]{64})"/,
  ) ?? [];
  assert.ok(href, "Expected a versioned GlassKitPreset URL and SHA-384 integrity");
  assert.match(styles[0], /crossorigin="anonymous"/);
  assert.match(styles[0], /referrerpolicy="no-referrer"/);
  assert.match(styles[1], /href="style\.css"/);

  // Keep local tests offline and unrelated CI runs independent of CDN availability.
  const base = process.env.PRESET_BASE;
  if (!base) return;
  const previous = execFileSync("git", ["show", base + ":public/index.html"], { encoding: "utf8" });
  if (previous.includes(styles[0])) return;
  const response = await fetch(href, { redirect: "error", signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200);
  const hash = createHash("sha384").update(new Uint8Array(await response.arrayBuffer()));
  assert.equal(integrity, "sha384-" + hash.digest("base64"));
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
