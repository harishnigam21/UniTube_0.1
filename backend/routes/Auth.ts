import express, { type RequestHandler } from "express";
import { ForgotPassword, getSession, handleRefresh, LogIn, logOut, Register } from "../controllers/Auth.js";

import jwtVerifier from "../middlewares/jwt/jwtVerifier.js";

const router = express.Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const namePattern = /^[A-Za-z]{2,80}$/;

function validEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && emailPattern.test(value.trim());
}

const validateLogin: RequestHandler = (req, res, next) => {
  const { email, password } = req.body ?? {};
  if (!validEmail(email)) return res.status(422).json({ message: "Enter a valid email address." });
  if (typeof password !== "string" || !password || Buffer.byteLength(password) > 1024) {
    return res.status(422).json({ message: "Enter a valid password." });
  }
  next();
};

const validateRegistration: RequestHandler = (req, res, next) => {
  const { firstname, middlename, lastname, gender, dob, email, mobileno, password, cnfPassword } = req.body ?? {};
  const reject = (message: string) => res.status(422).json({ success: false, message });
  for (const [label, value] of [["first", firstname], ["last", lastname], ["middle", middlename]] as const) {
    if (label === "middle" && (value === undefined || value === "")) continue;
    if (typeof value !== "string" || !namePattern.test(value)) return reject("Enter a valid " + label + " name.");
  }
  if (!validEmail(email) || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email.trim())) {
    return reject("Enter a valid email address.");
  }
  if (typeof gender !== "string" || !/^(male|female|other)$/i.test(gender)) return reject("Select a valid gender.");
  if (typeof mobileno !== "string" || !/^\d{10}$/.test(mobileno)) return reject("Mobile number must be exactly 10 digits.");
  if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 72 ||
      /\s/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[!@#$%^&*()_+]/.test(password)) {
    return reject("Use 8 or more characters, at most 72 bytes, with an uppercase letter, a number and a symbol, without spaces.");
  }
  if (password !== cnfPassword) return reject("Passwords do not match.");
  if (typeof dob !== "string" || !/^\d{2}-\d{2}-\d{4}$/.test(dob)) return reject("Use DD-MM-YYYY for date of birth.");
  const [day, month, year] = dob.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1800 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return reject("Enter a valid date of birth.");
  }
  const now = new Date();
  const age = now.getUTCFullYear() - year - (month * 100 + day > (now.getUTCMonth() + 1) * 100 + now.getUTCDate() ? 1 : 0);
  if (age < 13) return reject("You must be at least 13 years old.");
  next();
};

router.post("/register", validateRegistration, Register);
router.post("/login", validateLogin, LogIn);
router.post("/forgot_password", ForgotPassword);
router.get("/refresh", handleRefresh);
router.get("/session", jwtVerifier, getSession);
router.route("/logout").post(logOut).get((_req, res) =>
  res.set("Allow", "POST").status(405).json({ message: "Use POST to sign out." }),
);

export default router;
