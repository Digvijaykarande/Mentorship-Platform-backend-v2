import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createIdempotency } from "../src/middlewares/idempotency.core.js";

function memoryStore() {
  const rows = new Map();
  return {
    rows,
    async claim(id) {
      if (rows.has(id)) return { created: false, record: rows.get(id) };
      rows.set(id, { state: "processing" });
      return { created: true };
    },
    async complete(id, status, body) {
      rows.set(id, { state: "done", status, body });
    },
    async release(id) {
      rows.delete(id);
    },
  };
}

function fakeRes() {
  const res = new EventEmitter();
  Object.assign(res, {
    statusCode: 200,
    writableFinished: false,
    headers: {},
    sent: null,
    set(k, v) {
      this.headers[k] = v;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.sent = body;
      this.writableFinished = true;
      this.emit("finish");
      return this;
    },
    end() {
      this.sent = null;
      this.writableFinished = true;
      this.emit("finish");
    },
  });
  return res;
}

const fakeReq = (key, extra = {}) => ({
  method: "POST",
  baseUrl: "/api/tasks",
  path: "/1/steps/2/complete",
  user: { _id: "u1" },
  get: (name) => (name.toLowerCase() === "idempotency-key" ? key : undefined),
  ...extra,
});

const tick = () => new Promise((r) => setImmediate(r));

test("requests without a key run normally", async () => {
  const mw = createIdempotency(memoryStore());
  let ran = false;
  await mw(fakeReq(undefined), fakeRes(), () => (ran = true));
  assert.equal(ran, true);
});

test("the second request with the same key replays the first response without running again", async () => {
  const store = memoryStore();
  const mw = createIdempotency(store);

  const res1 = fakeRes();
  let runs = 0;
  await mw(fakeReq("op-1234567890"), res1, () => {
    runs += 1;
    res1.status(201).json({ success: true, data: { id: 7 } });
  });
  await tick();

  const res2 = fakeRes();
  await mw(fakeReq("op-1234567890"), res2, () => {
    runs += 1;
  });

  assert.equal(runs, 1);
  assert.equal(res2.statusCode, 201);
  assert.deepEqual(res2.sent, { success: true, data: { id: 7 } });
  assert.equal(res2.headers["Idempotent-Replay"], "true");
});

test("a key that is still being processed returns 409", async () => {
  const mw = createIdempotency(memoryStore());
  await mw(fakeReq("op-1234567890"), fakeRes(), () => {});
  await assert.rejects(mw(fakeReq("op-1234567890"), fakeRes(), () => {}), { statusCode: 409 });
});

test("server errors are not remembered, so a retry runs again", async () => {
  const store = memoryStore();
  const mw = createIdempotency(store);
  const res = fakeRes();
  await mw(fakeReq("op-1234567890"), res, () => res.status(500).json({ success: false }));
  await tick();
  assert.equal(store.rows.size, 0);
});

test("different users or different keys never collide", async () => {
  const store = memoryStore();
  const mw = createIdempotency(store);
  await mw(fakeReq("op-1234567890"), fakeRes(), () => {});
  await mw(fakeReq("op-1234567890", { user: { _id: "u2" } }), fakeRes(), () => {});
  await mw(fakeReq("op-0987654321"), fakeRes(), () => {});
  assert.equal(store.rows.size, 3);
});

test("rejects malformed keys", async () => {
  const mw = createIdempotency(memoryStore());
  await assert.rejects(mw(fakeReq("short"), fakeRes(), () => {}), { statusCode: 400 });
});
