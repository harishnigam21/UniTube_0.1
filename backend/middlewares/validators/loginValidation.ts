import type { RequestHandler } from "express";

const loginValidation: RequestHandler = (req, res, next) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(422).json({ message: "Enter a valid email address." });
  }
  if (typeof password !== "string" || !password || Buffer.byteLength(password) > 1024) {
    return res.status(422).json({ message: "Enter a valid password." });
  }
  next();
};
export default loginValidation;
