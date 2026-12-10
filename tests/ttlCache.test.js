import test from "node:test";
import assert from "node:assert/strict";
import { TtlCache } from "../src/utils/ttlCache.js";

const clock = () => {
  let t = 1000;
  return { now: () => t, advance: (ms) => (t += ms) };
};

test("returns a value until it expires", () => {
  const c = clock();
  const cache = new TtlCache({ ttlMs: 100, now: c.now });
  cache.set("a", 1);
  assert.equal(cache.get("a"), 1);
  c.advance(99);
  assert.equal(cache.get("a"), 1);
  c.advance(2);
  assert.equal(cache.get("a"), undefined);
});

test("a ttl of 0 disables the cache", () => {
  const cache = new TtlCache({ ttlMs: 0 });
  cache.set("a", 1);
  assert.equal(cache.get("a"), undefined);
});

test("evicts the oldest entry when full", () => {
  const cache = new TtlCache({ ttlMs: 1000, max: 2 });
  cache.set("a", 1);
  cache.set("b", 2);
  cache.set("c", 3);
  assert.equal(cache.get("a"), undefined);
  assert.equal(cache.get("c"), 3);
});

test("wrap runs the loader once for concurrent callers", async () => {
  const cache = new TtlCache({ ttlMs: 1000 });
  let calls = 0;
  const load = async () => {
    calls += 1;
    return "value";
  };
  const results = await Promise.all([cache.wrap("k", load), cache.wrap("k", load), cache.wrap("k", load)]);
  assert.deepEqual(results, ["value", "value", "value"]);
  assert.equal(calls, 1);
});

test("wrap does not keep a failed load", async () => {
  const cache = new TtlCache({ ttlMs: 1000 });
  await assert.rejects(cache.wrap("k", async () => Promise.reject(new Error("boom"))));
  await new Promise((r) => setImmediate(r));
  assert.equal(await cache.wrap("k", async () => "ok"), "ok");
});

test("clear drops everything", () => {
  const cache = new TtlCache({ ttlMs: 1000 });
  cache.set("a", 1);
  cache.clear();
  assert.equal(cache.get("a"), undefined);
});
