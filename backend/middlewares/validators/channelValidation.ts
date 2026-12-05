import type { RequestHandler } from "express";
import { discardUploads } from "../../utils/uploadFiles.js";

const channelValidation: RequestHandler = async (req, res, next) => {
  const { channelName, channelHandler } = req.body ?? {};
  const files = Array.isArray(req.files) ? undefined : req.files;
  const reject = async (message: string) => {
    await discardUploads(req);
    return res.status(422).json({ message });
  };

  if (typeof channelName !== "string" || channelName.trim().length < 4 || channelName.length > 100) {
    return reject("Enter a channel name of 4 to 100 characters.");
  }
  if (typeof channelHandler !== "string" || !/^@[a-z0-9._-]{3,30}$/.test(channelHandler)) {
    return reject("Enter a valid channel handle beginning with @.");
  }
  if (!files?.channelPicture?.[0]) return reject("A channel profile picture is required.");
  req.body.channelName = channelName.trim();
  next();
};
export default channelValidation;
