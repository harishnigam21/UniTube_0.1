import type { RequestHandler } from "express";
import mongoose from "mongoose";
// This middleware simply checks the id is valid or not & id is there or not in params.
const Validate: RequestHandler = (req, res, next) => {
  const { id } = req.params;
  if (!id) {
    return res.status(422).json({ message: "Missing product ID" });
  }
  //mongoose.Types.ObjectId.isValid(id), provide by mongoose to validate id
  if (typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id)) {
    return res.status(417).json({
      success: false,
      message: "Invalid product ID format",
    });
  }
  console.log("Mongoose ID Verified");
  next();
};
export default Validate;
