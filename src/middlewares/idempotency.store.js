import mongoose from "../config/mongoose.js";

const { Schema } = mongoose;
const STALE_PROCESSING_MS = 60_000; // a request that never finished (crash) stops blocking retries after this

const schema = new Schema(
  {
    _id: { type: String, required: true },
    user: { type: String, required: true },
    state: { type: String, enum: ["processing", "done"], default: "processing" },
    status: Number,
    body: Schema.Types.Mixed,
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 },
  },
  { versionKey: false, minimize: false },
);

export const IdempotencyKey = mongoose.model("IdempotencyKey", schema);

export const mongoIdempotencyStore = {
  async claim(id, user) {
    try {
      await IdempotencyKey.create({ _id: id, user, state: "processing" });
      return { created: true };
    } catch (err) {
      if (err?.code !== 11000) throw err;
      const record = await IdempotencyKey.findById(id).lean();
      if (!record) return this.claim(id, user); // expired between the two calls
      const age = Date.now() - new Date(record.createdAt).getTime();
      if (record.state === "processing" && age > STALE_PROCESSING_MS) {
        const removed = await IdempotencyKey.deleteOne({ _id: id, state: "processing" });
        if (removed.deletedCount) return this.claim(id, user);
      }
      return { created: false, record };
    }
  },
  complete: (id, status, body) =>
    IdempotencyKey.updateOne({ _id: id }, { $set: { state: "done", status, body: body ?? null } }),
  release: (id) => IdempotencyKey.deleteOne({ _id: id }),
};
