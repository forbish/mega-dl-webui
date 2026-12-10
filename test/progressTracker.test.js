import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ProgressTracker } from "../server/progressTracker.js";

describe("ProgressTracker", () => {
  it("returns null when update threshold not met", () => {
    const tracker = new ProgressTracker();
    assert.equal(tracker.update(100), null);
  });

  it("returns only speed after threshold elapses", () => {
    const tracker = new ProgressTracker();
    tracker.lastUpdate = Date.now() - 300;
    const result = tracker.update(500);
    assert.deepEqual(Object.keys(result), ["speed"]);
    assert.ok(result.speed > 0);
  });

  it("calculates speed based on byte delta and elapsed time", () => {
    const tracker = new ProgressTracker();
    tracker.lastUpdate = Date.now() - 1000;
    tracker.lastBytes = 0;
    const result = tracker.update(5000);
    assert.ok(result.speed >= 4000 && result.speed <= 6000);
  });

  it("reset sets lastBytes to given value and refreshes timestamp", () => {
    const tracker = new ProgressTracker();
    tracker.lastBytes = 999;
    tracker.speed = 500;

    tracker.reset(5000);

    assert.equal(tracker.lastBytes, 5000);
    assert.equal(tracker.speed, 0);
  });

  it("reset defaults lastBytes to 0", () => {
    const tracker = new ProgressTracker();
    tracker.lastBytes = 999;

    tracker.reset();

    assert.equal(tracker.lastBytes, 0);
  });
});
