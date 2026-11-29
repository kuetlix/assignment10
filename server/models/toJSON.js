// Shared toJSON transform used by every schema.
// It runs whenever a document is turned into JSON (for example by res.json),
// exposes `_id` as a string `id` and hides the internal `_id` and `__v`.
export function toJSONTransform(doc, ret) {
  ret.id = String(ret._id);
  delete ret._id;
  delete ret.__v;
  return ret;
}

// Options object to pass to schema.set('toJSON', ...).
// `virtuals: false` keeps Mongoose from adding its own `id` a second time.
export const toJSONOptions = {
  virtuals: false,
  transform: toJSONTransform,
};
