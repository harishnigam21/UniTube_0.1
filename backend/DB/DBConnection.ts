//mongoose package, this will help us to interact with our mongo DB
import mongoose from "mongoose";
import { requireEnv } from "../config/env.js";

const connectDB = async () => {
  try {
    console.log("mongoose is connecting ....");
    //connecting with our DB with the help of connection string
    await mongoose.connect(requireEnv("DB_STRING"), {
      serverSelectionTimeoutMS: 5000, // setting timeout so that it does not lead to finite timeout.
    });
    // this gives the info of our DB in object and after getting this we can handle DB error and other thing
    const db = mongoose.connection;
    //on error
    db.on("error", () => {
      console.error("mongoose failed to connect");
      return;
    });
    //otherwise
    console.log("mongoose got connected successfully.");
  } catch (error) {
    console.error("Caught an error while connecting mongoose,", error instanceof Error ? error.message : error);
  }
};
export default connectDB;
