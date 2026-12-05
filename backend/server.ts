import "dotenv/config";
import { mkdirSync } from "node:fs";
import app from "./app.js";
import connectDB from "./DB/DBConnection.js";

const port = Number(process.env.PORT || 5003);
mkdirSync("uploads", { recursive: true });
void connectDB();
app.listen(port, () => console.log("Backend listening on port", port));
