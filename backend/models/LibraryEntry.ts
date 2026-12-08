import mongoose from "mongoose";

const schema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, required: true },
  post_id: { type: mongoose.Schema.Types.ObjectId, required: true },
  kind: { type: String, enum: ["history", "watch-later"], required: true },
}, { timestamps: true });
schema.index({ user_id: 1, kind: 1, post_id: 1 }, { unique: true });
schema.index({ user_id: 1, kind: 1, updatedAt: -1, _id: -1 });
schema.index({ post_id: 1 });

export default mongoose.model("libraryEntry", schema);
