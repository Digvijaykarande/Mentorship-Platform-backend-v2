import crypto from "node:crypto";
import { ApiError } from "../utils/ApiError.js";

const KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Makes a request safe to retry. When the client sends `Idempotency-Key: <unique id>`:
 *   first time        the request runs normally and its response is remembered (24 h)
 *   same key again    the remembered response is replayed, nothing runs twice
 *   same key, still running   409 IDEMPOTENCY_IN_PROGRESS (the client should retry shortly)
 * Server errors (5xx) are not remembered, so a retry after a crash runs for real.
 * Requests without the header behave exactly as before.
 *
 * `store` needs: claim(id, userId) -> { created, record? }, complete(id, status, body), release(id).
 */
export function createIdempotency(store) {
  return async function idempotent(req, res, next) {
    const key = req.get("idempotency-key");
    if (!key || !MUTATING.has(req.method)) return next();
    if (!KEY_PATTERN.test(key)) {
      throw ApiError.badRequest("Invalid Idempotency-Key header", { code: "INVALID_IDEMPOTENCY_KEY" });
    }

    const userId = String(req.user?._id ?? "");
    const id = crypto
      .createHash("sha256")
      .update(`${userId}|${req.method}|${req.baseUrl}${req.path}|${key}`)
      .digest("hex");

    const claim = await store.claim(id, userId);
    if (!claim.created) {
      const { record } = claim;
      if (record.state !== "done") {
        throw ApiError.conflict("This request is already being processed", {
          code: "IDEMPOTENCY_IN_PROGRESS",
        });
      }
      res.set("Idempotent-Replay", "true");
      res.status(record.status);
      return record.body === null || record.body === undefined ? res.end() : res.json(record.body);
    }

    let settled = false;
    const settle = (status, body) => {
      if (settled) return;
      settled = true;
      const done = status >= 500 ? store.release(id) : store.complete(id, status, body);
      Promise.resolve(done).catch(() => {});
    };
    const sendJson = res.json.bind(res);
    res.json = (body) => {
      settle(res.statusCode, body);
      return sendJson(body);
    };
    res.once("finish", () => settle(res.statusCode, null)); // e.g. 204 responses without a body
    res.once("close", () => {
      if (!res.writableFinished) settle(500); // client went away mid-request: allow a clean retry
    });
    return next();
  };
}
