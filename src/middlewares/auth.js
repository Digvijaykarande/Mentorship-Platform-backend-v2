import { ApiError } from "../utils/ApiError.js";
import { ROLES } from "../config/constants.js";
import { User } from "../modules/users/user.model.js";
import { verifyAccessToken } from "../modules/auth/tokens.js";
import { authUserCache } from "../utils/caches.js";

// Fields the schema hides by default; hydrating without them keeps `save()` from demanding them.
const HIDDEN_FIELDS = { passwordHash: 0, failedLoginAttempts: 0, lockUntil: 0 };

/** The user for a token, from a short in-memory cache (cleared on every user write) or the database. */
async function loadUser(id) {
  const key = String(id);
  let raw = authUserCache.get(key);
  if (!raw) {
    raw = await User.findById(id).lean();
    if (!raw) return null;
    authUserCache.set(key, raw);
  }
  return User.hydrate(raw, HIDDEN_FIELDS); // a fresh document per request, never shared
}

/**
 * Requires a valid access token ("Authorization: Bearer <jwt>") and loads the user.
 * The user comes from a 30 s in-memory cache that is cleared whenever any user changes, so disabling
 * an account or changing a password still takes effect immediately instead of waiting for the token to expire.
 */
export async function authenticate(req, _res, next) {
  const header = req.get("authorization") || "";
  const [scheme, token] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    throw ApiError.unauthorized("Authentication required", { code: "NO_TOKEN" });
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err.name === "TokenExpiredError")
      throw ApiError.unauthorized("Session expired", { code: "TOKEN_EXPIRED" });
    throw ApiError.unauthorized("Invalid token", { code: "INVALID_TOKEN" });
  }

  const user = await loadUser(payload.sub);
  if (!user || !user.isActive)
    throw ApiError.unauthorized("Account not available", { code: "ACCOUNT_UNAVAILABLE" });

  // `pwd` is the password version the token was issued for; a password change invalidates older tokens.
  if ((payload.pwd ?? 0) !== (user.passwordChangedAt?.getTime() ?? 0)) {
    throw ApiError.unauthorized("Password was changed, please sign in again", {
      code: "TOKEN_EXPIRED",
    });
  }

  req.user = user;
  return next();
}

/**
 * Role guard, used after `authenticate`:  router.get("/", authenticate, authorize(ROLES.ADMIN), ...)
 * Self-registered mentors are blocked until an admin approves them.
 */
export const authorize =
  (...roles) =>
  (req, _res, next) => {
    const { user } = req;
    if (!user) throw ApiError.unauthorized("Authentication required", { code: "NO_TOKEN" });
    if (!roles.includes(user.role)) throw ApiError.forbidden();
    if (user.role === ROLES.MENTOR && !user.isApproved) {
      throw ApiError.forbidden("Your mentor account is waiting for admin approval", {
        code: "MENTOR_NOT_APPROVED",
      });
    }
    return next();
  };
