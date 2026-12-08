import mongoose from "mongoose";

const schema = new mongoose.Schema({
  _id: String,
  digest: { type: String, required: true },
  attempts: { type: Number, required: true },
  nextSendAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
});
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model("email_code", schema);
