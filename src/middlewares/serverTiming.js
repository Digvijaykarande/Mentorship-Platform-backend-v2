/**
 * Adds `Server-Timing: app;dur=<ms>` to every response. Open DevTools > Network > Timing to see how
 * long the API itself took, separate from network time and Render wake-up time.
 */
export function serverTiming(_req, res, next) {
  const start = process.hrtime.bigint();
  const writeHead = res.writeHead;
  res.writeHead = function patchedWriteHead(...args) {
    if (!res.headersSent) {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      res.setHeader("Server-Timing", `app;dur=${ms.toFixed(1)}`);
    }
    return writeHead.apply(this, args);
  };
  next();
}
