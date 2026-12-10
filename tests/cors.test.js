import test from "node:test";
import assert from "node:assert/strict";
import { buildOriginChecker, normalizeOrigin } from "../src/middlewares/cors.js";

test("normalizes trailing slashes and case", () => {
  assert.equal(normalizeOrigin("https://Example.com/"), "https://example.com");
});

test("allows listed origins and requests without an Origin header", () => {
  const allowed = buildOriginChecker(["https://app.netlify.app/", "http://localhost:3000"]);
  assert.equal(allowed("https://app.netlify.app"), true);
  assert.equal(allowed("http://localhost:3000"), true);
  assert.equal(allowed(undefined), true);
});

test("rejects every other origin (regression: the old check always passed)", () => {
  const allowed = buildOriginChecker(["https://app.netlify.app"]);
  assert.equal(allowed("https://evil.example"), false);
  assert.equal(allowed("https://app.netlify.app.evil.example"), false);
});
