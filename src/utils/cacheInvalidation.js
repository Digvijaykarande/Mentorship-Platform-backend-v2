const QUERY_WRITES = [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "findOneAndReplace",
  "findOneAndDelete",
  "replaceOne",
  "deleteMany",
];

/**
 * Mongoose plugin: runs `onWrite` after anything changes documents of this model, so in-memory
 * caches never serve data older than the last write made through this server.
 * (Writes made directly in Atlas are only picked up when the cache entry expires.)
 */
export function invalidateOnWrite(schema, onWrite) {
  const run = () => {
    onWrite();
  };
  schema.post("save", run);
  schema.post("insertMany", run);
  schema.post(QUERY_WRITES, run);
  schema.post("deleteOne", { document: false, query: true }, run);
  schema.post("deleteOne", { document: true, query: false }, run);
}
