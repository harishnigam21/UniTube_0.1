import express from "express";
import Account from "./routes/Account.js";
import Library from "./routes/Library.js";
import cors from "cors";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import corsOptions from "./config/cors.js";
import { httpErrorHandler } from "./middlewares/httpError.js";
import Creator from "./routes/Creator.js";
import Notification from "./routes/Notification.js";
import Media from "./routes/Media.js";
import Auth from "./routes/Auth.js";
import Channel from "./routes/Channel.js";
import Post from "./routes/Post.js";
import Comment from "./routes/Comment.js";
import PostInteraction from "./routes/PostInteraction.js";
import CommentInteraction from "./routes/CommentInteraction.js";

const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  next();
});
app.use("/uploads", express.static("uploads", { index: false, redirect: false }));
app.use(cors(corsOptions));
app.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "64kb" }));
app.use(express.urlencoded({ extended: false, limit: "64kb" }));
app.use(cookieParser());

app.get("/", (_req, res) => res.json({ message: "UniTube Server is Running Perfect" }));
app.get("/health/ready", (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ ready });
});

app.use(Creator, Notification, Media, Auth, Account, Library, Channel, Post, PostInteraction, CommentInteraction, Comment);
app.use((_req, res) => res.status(404).json({ message: "API route not found." }));
app.use(httpErrorHandler);

export default app;
