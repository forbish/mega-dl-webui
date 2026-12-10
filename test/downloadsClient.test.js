import assert from "node:assert/strict";
import { test } from "node:test";
import { TASK_STATUS, WS_MESSAGE } from "../public/lib/constants.js";
import { clearFinished } from "../public/lib/downloads.js";
import { state } from "../public/lib/state.js";
import { connectWs } from "../public/lib/websocket.js";

test("Clear Finished preserves a completion received after the server snapshot", async (t) => {
  let socket;
  globalThis.WebSocket = class extends EventTarget {
    constructor() {
      super();
      socket = this;
    }
  };
  globalThis.location = new URL("http://localhost");
  globalThis.document = {
    querySelector: () => ({ style: {}, classList: { add() {}, toggle() {} } }),
  };
  const response = Promise.withResolvers();
  const fetch = t.mock.method(globalThis, "fetch", () => response.promise);
  const send = (message) => {
    socket.dispatchEvent(
      new MessageEvent("message", { data: JSON.stringify(message) }),
    );
  };
  const finished = {
    id: "finished",
    name: "Finished",
    status: TASK_STATUS.COMPLETED,
  };
  const pending = {
    id: "pending",
    name: "Pending",
    status: TASK_STATUS.PENDING,
  };

  connectWs();
  send({ type: WS_MESSAGE.STATUS, tasks: [finished, pending] });
  const clearing = clearFinished();
  assert.equal(fetch.mock.calls[0].arguments[0], "/api/clear");
  send({ type: WS_MESSAGE.STATUS, tasks: [pending] });
  const completed = { ...finished, id: "new-completion" };
  send({ type: WS_MESSAGE.TASKS_UPDATE, data: [completed] });
  assert.equal(state.downloads.has(completed.id), true);
  response.resolve({ ok: true });
  await clearing;

  assert.deepEqual([...state.downloads.keys()], [pending.id, completed.id]);
  assert.equal(state.downloadCounts.completed, 1);
});
