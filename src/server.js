import http from "node:http";
import { env } from "./config/env.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { createApp } from "./app.js";
import { logger } from "./utils/logger.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function main() {
  // Start answering requests immediately (health checks, Render's port scan) and connect to MongoDB
  // in parallel. Database calls made in the first moments simply wait for the connection.
  const server = http.createServer(createApp());
  // Render's proxy keeps connections open longer than Node's 5 s default, which causes random 502s.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  await new Promise((resolve) => server.listen(env.PORT, resolve));
  logger.info(`API listening on :${env.PORT} (${env.NODE_ENV})`);

  let shuttingDown = false;
  const shutdown = async (reason, exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ reason }, "Shutting down");
    const force = setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS);
    force.unref();
    server.close(async () => {
      await disconnectDB().catch((err) => logger.error({ err }, "Error closing MongoDB"));
      process.exit(exitCode);
    });
  };

  connectDB().catch((err) => {
    logger.fatal({ err }, "Could not connect to MongoDB");
    shutdown("mongodbUnavailable", 1);
  });

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("unhandledRejection", (err) => {
    logger.fatal({ err }, "Unhandled rejection");
    shutdown("unhandledRejection", 1);
  });
  process.on("uncaughtException", (err) => {
    logger.fatal({ err }, "Uncaught exception");
    shutdown("uncaughtException", 1);
  });
}

main().catch((err) => {
  logger.fatal({ err }, "Failed to start server");
  process.exit(1);
});
