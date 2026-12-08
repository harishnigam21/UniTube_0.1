import mongoose from "mongoose";
const userSchema = new mongoose.Schema(
  {
    firstname: {
      type: String,
      required: true,
    },
    middlename: {
      type: String,
    },
    lastname: {
      type: String,
      required: true,
    },
    pic: {
      type: String,
      default: null,
    },
    gender: {
      type: String,
      required: true,
    },
    dob: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
    },
    mobileno: { type: String, select: false },
    emailVerifiedAt: Date,
    phoneVerifiedAt: Date,
    googleUid: { type: String, select: false, unique: true, sparse: true },
    lastPhoneReset: { type: Number, select: false },
    historyPaused: { type: Boolean, default: false },
    password: {
      type: String,
      required: true,
      select: false,
    },
    refreshToken: {
      type: String,
      select: false,
    },
    subscription: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "channels",
      },
    ],
    channels: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "channels",
        default: [],
      },
    ],
  },
  { timestamps: true }
);
userSchema.index({ subscription: 1 });
userSchema.index({ refreshToken: 1 }, { sparse: true });
export default mongoose.model("users", userSchema);
