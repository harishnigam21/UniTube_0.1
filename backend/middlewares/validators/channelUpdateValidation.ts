import type { RequestHandler } from "express";

const channelUpdateValidation: RequestHandler = (req, res, next) => {
  const { channelName, channelBanner, channelPicture, description } = req.body ?? {};
  const reject = (message: string) => res.status(422).json({ message });
  if (channelName !== undefined && (typeof channelName !== "string" || channelName.trim().length < 4 || channelName.length > 100)) {
    return reject("Enter a channel name of 4 to 100 characters.");
  }
  for (const value of [channelBanner, channelPicture]) {
    if (value !== undefined && (typeof value !== "string" || value.length > 2048 || !/^https?:\/\/[^\s]+\.(?:png|jpe?g|gif|webp)(?:\?[^\s]*)?$/i.test(value))) {
      return reject("Channel images require a valid image URL.");
    }
  }
  if (description !== undefined && (typeof description !== "string" || description.length > 1000)) {
    return reject("The description must be at most 1000 characters.");
  }
  if ([channelName, channelBanner, channelPicture, description].every((value) => value === undefined)) {
    return reject("No channel changes were provided.");
  }
  next();
};
export default channelUpdateValidation;
