import test from "node:test";
import assert from "node:assert/strict";
import { stepStates, taskProgress, taskStatusOf } from "../src/modules/tasks/taskSteps.js";

test("only the first unfinished step is current; later ones are locked", () => {
  const steps = [{ done: true, approved: true }, { done: false }, { done: false }];
  assert.deepEqual(stepStates(steps), ["done", "current", "locked"]);
});

test("a finished but unapproved step blocks the next one", () => {
  const steps = [{ done: true, approved: false }, { done: false }];
  assert.deepEqual(stepStates(steps), ["review", "locked"]);
});

test("progress counts approved steps only", () => {
  const steps = [{ done: true, approved: true }, { done: true, approved: false }];
  assert.deepEqual(taskProgress(steps), { done: 1, total: 2, percent: 50 });
  assert.equal(taskStatusOf(steps), "In progress");
});
