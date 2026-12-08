import mongoose from "mongoose";

const schema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, required: true },
  title: { type: String, required: true },
  posts: [{ type: mongoose.Schema.Types.ObjectId }],
}, { timestamps: true });
schema.index({ user_id: 1, updatedAt: -1, _id: -1 });
schema.index({ posts: 1 });

export default mongoose.model("playlist", schema);
