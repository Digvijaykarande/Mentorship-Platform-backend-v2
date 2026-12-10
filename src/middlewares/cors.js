import { ApiError } from "../utils/ApiError.js";

export const normalizeOrigin = (origin) =>
  String(origin ?? "")
    .trim()
    .replace(/\/+$/, "")
    .toLowerCase();

/** Returns a function telling whether an Origin header is allowed. Requests without Origin (curl, server-to-server) pass. */
export function buildOriginChecker(allowedOrigins) {
  const allowed = new Set(allowedOrigins.map(normalizeOrigin).filter(Boolean));
  return (origin) => !origin || allowed.has(normalizeOrigin(origin));
}

export function corsOptions(allowedOrigins) {
  const isAllowed = buildOriginChecker(allowedOrigins);
  return {
    origin: (origin, callback) =>
      isAllowed(origin)
        ? callback(null, true)
        : callback(ApiError.forbidden("Origin not allowed", { code: "CORS_BLOCKED" })),
    credentials: true, // required for the httpOnly refresh-token cookie
    maxAge: 60 * 60 * 2, // let browsers reuse the preflight answer (Chrome caps this at 2 hours)
  };
}
