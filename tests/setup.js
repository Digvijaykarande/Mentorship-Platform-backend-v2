// Minimal environment so modules that read config/env.js can be imported in tests (no database needed).
process.env.NODE_ENV = "test";
process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017/test";
process.env.JWT_ACCESS_SECRET ??= "test-access-secret-test-access-secret";
process.env.JWT_REFRESH_SECRET ??= "test-refresh-secret-test-refresh-secret";
process.env.LOG_LEVEL ??= "silent";
