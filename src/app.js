import crypto from "node:crypto";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import { env } from "./config/env.js";
import { API_PREFIX } from "./config/constants.js";
import { isDbConnected } from "./config/db.js";
import { logger } from "./utils/logger.js";
import { corsOptions } from "./middlewares/cors.js";
import { serverTiming } from "./middlewares/serverTiming.js";
import { apiLimiter } from "./middlewares/rateLimiter.js";
import { notFound } from "./middlewares/notFound.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import routes from "./routes/index.js";

/** Production site, always allowed so an incomplete CLIENT_URLS on Render cannot lock people out. */
const DEFAULT_ORIGINS = ["https://mentor-intern-platform.netlify.app"];

const HEALTH_PATHS = ["/healthz", `${API_PREFIX}/health`];

/**
 * Liveness probe: no database, no auth, no rate limit, a few bytes. The frontend calls it to wake a
 * sleeping Render instance; `ready` tells it when the database connection is up as well.
 */
const health = (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).json({
    success: true,
    data: { status: "ok", ready: isDbConnected(), uptime: Math.round(process.uptime()) },
  });
};

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  if (env.isProd) app.set("trust proxy", 1); // correct client IPs behind a load balancer

  const allowedOrigins = [...env.CLIENT_URLS, ...DEFAULT_ORIGINS, ...(env.isProd ? [] : ["http://localhost:3000"])];

  app.use(serverTiming);
  app.use(cors(corsOptions(allowedOrigins)));
  app.get(HEALTH_PATHS, health); // before the rate limiter, logging and body parsing on purpose

  app.use(helmet());
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.headers["x-request-id"] || crypto.randomUUID(),
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"),
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
  app.use(cookieParser());

  app.use(API_PREFIX, apiLimiter, routes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
