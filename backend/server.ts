import "dotenv/config";
import { mkdirSync } from "node:fs";
import app from "./app.js";
import connectDB from "./DB/DBConnection.js";
import { attachVideoSocket } from "./jobs/videoSocket.js";
import { videoQueueEnabled } from "./jobs/videoQueue.js";

const port = Number(process.env.PORT || 5003);
mkdirSync("uploads", { recursive: true });
void connectDB();
const server = app.listen(port, () => console.log("Backend listening on port", port));
if (videoQueueEnabled) attachVideoSocket(server);
