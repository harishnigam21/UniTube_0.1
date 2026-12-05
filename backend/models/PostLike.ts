import mongoose from "mongoose";
const postLikeSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "users",
      required: true,
    },
    post_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "posts",
      required: true,
    },
  },
  { timestamps: true }
);
postLikeSchema.index({ user_id: 1, post_id: 1 }, { unique: true });

postLikeSchema.index({ user_id: 1, createdAt: -1 });
postLikeSchema.index({ post_id: 1 });
export default mongoose.model("likes", postLikeSchema);
