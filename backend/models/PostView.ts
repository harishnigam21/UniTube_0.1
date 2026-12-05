import mongoose from "mongoose";

const postViewSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  post_id: { type: mongoose.Schema.Types.ObjectId, required: true },
  expiresAt: { type: Date, required: true },
});

postViewSchema.index({ post_id: 1 });
postViewSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("postViews", postViewSchema);
