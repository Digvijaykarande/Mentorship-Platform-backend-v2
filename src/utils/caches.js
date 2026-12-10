import { env } from "../config/env.js";
import { TtlCache } from "./ttlCache.js";

/** Signed-in users by id (plain objects). Cleared whenever any user is written. */
export const authUserCache = new TtlCache({ ttlMs: env.AUTH_CACHE_TTL_MS, max: 1000 });

/** A mentor's intern ids. Cleared whenever a user, task or project is written. */
export const scopeIdsCache = new TtlCache({ ttlMs: env.SCOPE_CACHE_TTL_MS, max: 500 });

export const clearAuthCache = () => authUserCache.clear();
export const clearScopeCache = () => scopeIdsCache.clear();
