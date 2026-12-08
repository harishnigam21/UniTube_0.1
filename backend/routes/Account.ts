import { Router } from "express";
import jwtVerifier from "../middlewares/jwt/jwtVerifier.js";
import User from "../models/User.js";
import { userFields } from "../controllers/Auth.js";
import { verifyMedia } from "./Media.js";

const router = Router();
const profileName = /^[A-Za-z]{2,80}$/;

router.patch("/profile", jwtVerifier, async (req, res) => {
  const { firstname, middlename = "", lastname, gender, dob, pic } = req.body ?? {};
  if (![firstname, lastname].every((name) => typeof name === "string" && profileName.test(name)) ||
      (middlename !== "" && (typeof middlename !== "string" || !profileName.test(middlename)))) {
    return res.status(422).json({ message: "Use 2 to 80 letters for each name." });
  }
  if (!["male", "female", "other"].includes(gender)) return res.status(422).json({ message: "Select a valid gender." });
  if (typeof dob !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return res.status(422).json({ message: "Enter a valid date of birth." });
  const date = new Date(dob + "T00:00:00Z");
  const limit = new Date();
  limit.setUTCFullYear(limit.getUTCFullYear() - 13);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== dob || date > limit || date.getUTCFullYear() < 1800) {
    return res.status(422).json({ message: "Enter a valid date of birth. You must be at least 13." });
  }
  const image = pic === undefined ? {} : { pic: (await verifyMedia(pic, req.user.id, "pic")).url };
  const user = await User.findByIdAndUpdate(req.user.id, {
    $set: { firstname, middlename, lastname, gender, dob: dob.split("-").reverse().join("-"), ...image },
  }, { new: true, runValidators: true }).select(userFields).lean();
  if (!user) return res.status(404).json({ message: "Account no longer exists." });
  return res.json({ user });
});

router.get("/settings", jwtVerifier, (req, res) => res.json({ historyPaused: Boolean(req.user.historyPaused) }));
router.patch("/settings", jwtVerifier, async (req, res) => {
  const { historyPaused } = req.body ?? {};
  if (typeof historyPaused !== "boolean") return res.status(422).json({ message: "Select a valid watch history preference." });
  await User.updateOne({ _id: req.user.id }, { $set: { historyPaused } });
  return res.json({ historyPaused });
});

export default router;
