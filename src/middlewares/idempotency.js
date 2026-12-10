import { createIdempotency } from "./idempotency.core.js";
import { mongoIdempotencyStore } from "./idempotency.store.js";

/** Put after `authenticate`/`authorize`/`validate` on routes the app may retry (offline sync). */
export const idempotent = createIdempotency(mongoIdempotencyStore);
