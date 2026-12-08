import mongoose from "mongoose";

const dailyViewSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  post_id: { type: mongoose.Schema.Types.ObjectId, required: true },
  day: { type: Date, required: true },
  count: { type: Number, required: true },
});
dailyViewSchema.index({ post_id: 1, day: 1 });

export default mongoose.model("postDailyViews", dailyViewSchema);
