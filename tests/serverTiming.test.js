import test from "node:test";
import assert from "node:assert/strict";
import { serverTiming } from "../src/middlewares/serverTiming.js";

test("adds a Server-Timing header when the response head is written", () => {
  const headers = {};
  const res = {
    headersSent: false,
    setHeader: (k, v) => (headers[k] = v),
    writeHead() {
      return this;
    },
  };
  let called = false;
  serverTiming({}, res, () => (called = true));
  res.writeHead(200);
  assert.equal(called, true);
  assert.match(headers["Server-Timing"], /^app;dur=\d+(\.\d+)?$/);
});
