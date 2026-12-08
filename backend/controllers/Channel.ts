import { cloudinaryConfig, verifyMedia } from "../routes/Media.js";
import { removeUpload } from "../utils/uploadFiles.js";
import { deletePostRelated } from "../utils/deleteRelated.js";
import type { Request, Response } from "express";
import Notification from "../models/Notification.js";
import Channel from "../models/Channel.js";
import mongoose from "mongoose";
import User from "../models/User.js";
import Post from "../models/Post.js";

const channelPostFields = "title type thumbnail category duration views postedAt channel_id tags details description createdAt";

export const getChannel = async (req: Request, res: Response) => {
  const channel = await Channel.findOne({ channelHandler: req.params.handler })
    .select("channelName channelHandler channelPicture channelBanner description user_id subscribers createdAt")
    .lean();
  if (!channel) return res.status(404).json({ message: "Channel not found." });

  const channelFilter = { channel_id: channel._id };
  const types = ["video", "short", "live", "podcast", "playlist", "post"] as const;
  const projected = (type?: string) => Post.find(type ? { ...channelFilter, type } : channelFilter)
    .select(channelPostFields).sort({ createdAt: -1, _id: -1 }).limit(6).lean();
  const [user, total, recent, groups] = await Promise.all([
    User.findById(channel.user_id).select("firstname middlename lastname -_id").lean(),
    Post.countDocuments(channelFilter),
    projected(),
    Promise.all(types.map((type) => projected(type))),
  ]);

  function page(posts: typeof recent) {
    const last = posts[4];
    return {
      posts: posts.slice(0, 5),
      nextCursor: posts.length > 5 && last ? last.createdAt.toISOString() + "|" + last._id : null,
    };
  }

  const tabs = Object.fromEntries(types.map((type, index) => [type === "post" ? "communityPost" : type, page(groups[index])]));
  const { subscribers, user_id, ...details } = channel;
  return res.json({
    message: "Successfully fetched Channel",
    data: {
      ...details,
      user,
      isOwner: String(user_id) === req.user?.id,
      isSubscribed: subscribers?.some((id) => String(id) === req.user?.id) ?? false,
      subscribers: subscribers?.length ?? 0,
      totalPosts: total ? [{ count: total }] : [],
      ...page(recent),
      ...tabs,
    },
  });
};

export const getChannels = async (req: Request, res: Response) => {
  try {
    const Channels = await Channel.aggregate([
      { $match: { user_id: new mongoose.Types.ObjectId(req.user.id) } },
      {
        $lookup: {
          from: "posts",
          localField: "_id",
          foreignField: "channel_id",
          pipeline: [{ $count: "count" }],
          as: "channelPosts",
        },
      },
      {
        $addFields: {
          postsCount: { $ifNull: [{ $first: "$channelPosts.count" }, 0] },
          subscribersCount: { $size: { $ifNull: ["$subscribers", []] } },
        },
      },
      {
        $project: {
          channelName: 1,
          channelHandler: 1,
          channelBanner: 1,
          channelPicture: 1,
          description: 1,
          subscribers: "$subscribersCount",
          posts: "$postsCount",
        },
      },
    ]);
    console.log(`User : ${req.user.id} fetched its channels successfully`);
    return res
      .status(200)
      .json({ message: "Successfully fetched channels", data: Channels });
  } catch (error) {
    console.error("Error from getChannels controller : ", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};
// This controller will take data from body and files, body will be having all field like name,handler,... and files will be having banner and pictures, both will be available info only when multer runs, Transaction in used to follow the protocol either one or full.
// Because when channel is created, along with new document in channels, it also have to update channels array in users model
// also checks that channel create limit exceed or not.
export const createChannel = async (req: Request, res: Response) => {
  const { channelName, channelHandler } = req.body;
  const files = Array.isArray(req.files) ? undefined : req.files;
  const picturePath = files?.channelPicture
    ? files.channelPicture[0].path.replace(/\\/g, "/")
    : (await verifyMedia(req.body.channelPicture, req.user.id, "channelPicture")).url;
  const bannerPath = req.body.channelBanner === undefined ? undefined :
    (await verifyMedia(req.body.channelBanner, req.user.id, "channelBanner")).url;
  if (!picturePath) return res.status(422).json({ message: "Channel picture is required" });
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const handlerExist = await Channel.findOne({ channelHandler }).session(
      session,
    );
    if (handlerExist) {
      await session.abortTransaction();
      await removeUpload(picturePath);
      console.warn(
        `${req.user.id} checks for handler ${channelHandler}, but it already exist`,
      );
      return res
        .status(409)
        .json({ message: "Handler already exist", status: false });
    }
    const countChannel = await Channel.countDocuments({
      user_id: req.user.id,
    }).session(session);
    if (countChannel >= Number(process.env.MAX_CHANNEL ?? Infinity)) {
      await session.abortTransaction();
      await removeUpload(picturePath);
      console.log(`User : ${req.user.id} has exceeded channel creation limit`);
      return res
        .status(403)
        .json({ message: "Channel Creation limit exceeds" });
    }
    const [createChannel] = await Channel.create(
      [
        {
          user_id: req.user.id,
          channelName,
          channelHandler,
          channelPicture: picturePath,
          channelBanner: bannerPath,
        },
      ],
      { session },
    );
    await User.updateOne(
      { _id: req.user.id },
      { $addToSet: { channels: createChannel._id } },
      { session },
    );
    await session.commitTransaction();
    console.log(
      `Successfully Created Channel for ${req.user.email}`,
      createChannel,
    );
    return res.status(201).json({
      message: `Successfully Created Channel`,
      data: {
        _id: createChannel._id,
        channelName: createChannel.channelName,
        channelHandler: createChannel.channelHandler,
        channelPicture: createChannel.channelPicture,
        channelBanner: createChannel.channelBanner,
        subscribers: 0,
        posts: 0,
      },
    });
  } catch (error) {
    if (session.inTransaction()) await session.abortTransaction();
    await removeUpload(picturePath);
    throw error;
  } finally {
    await session.endSession();
  }
};
export const deleteChannel = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  try {
    const removed = await session.withTransaction(async () => {
      const channel = await Channel.findOneAndDelete({ _id: req.params.id, user_id: req.user.id }, { session });
      if (!channel) return null;
      const filter = { channel_id: channel._id };
      const posts = await Post.find(filter).select("thumbnail videoURL").session(session).lean();
      await deletePostRelated(posts.map((post) => post._id), session);
      await Post.deleteMany(filter, { session });
      await User.updateOne({ _id: req.user.id }, { $pull: { channels: channel._id } }, { session });
      await User.updateMany({ subscription: channel._id }, { $pull: { subscription: channel._id } }, { session });
      await Notification.deleteMany({ channel_id: channel._id }, { session });
      return { channel, posts };
    });
    if (!removed) return res.status(404).json({ message: "Channel no longer exists." });
    const { channel, posts } = removed;
    await Promise.all([
      removeUpload(channel.channelBanner), removeUpload(channel.channelPicture),
      ...posts.flatMap((post) => [removeUpload(post.thumbnail), removeUpload(post.videoURL)]),
    ]);
    return res.json({ message: "Channel deleted.", data: channel._id });
  } finally {
    await session.endSession();
  }
};
//require id and update data info, using PATCH here instead of PUT
//available only for channel creator
//Only updates the field that are updatable
export const updateChannel = async (req: Request, res: Response) => {
  if (cloudinaryConfig()) {
    for (const field of ["channelPicture", "channelBanner"]) {
      if (req.body[field] !== undefined) req.body[field] = (await verifyMedia(req.body[field], req.user.id, field)).url;
    }
  }
  try {
    //remove unwanted payloads
    const acceptedKey = [
      "channelName",
      "channelBanner",
      "channelPicture",
      "description",
    ];
    const updatedPayLoad: Record<string, unknown> = {};
    for (const key of acceptedKey) {
      if (req.body[key] !== undefined) {
        updatedPayLoad[key] = req.body[key];
      }

    }
    const updateChannel = await Channel.findOneAndUpdate(
      {
        _id: req.params.id,
        user_id: req.user.id,
      },
      { $set: updatedPayLoad },
      { new: true, runValidators: true },
    );
    if (!updateChannel) {
      console.error(
        `User : ${req.user.email} trying to update channel : ${req.params.id} that does not exist or might user is not authorized`,
      );
      return res.status(404).json({
        message: "Channel no longer exists",
      });
    }
    console.log("Successfully Channel has been updated", updateChannel);
    return res.status(200).json({
      message: "Successfully Channel has been updated",
      data: updateChannel,
    });
  } catch (error) {
    console.error("Error from updateChannel Controller : ", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const subscriberToggle = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  try {
    const result = await session.withTransaction(async () => {
      const channel = await Channel.findById(req.params.id).select("subscribers user_id channelName").session(session).lean();
      if (!channel) return null;
      const status = !(channel.subscribers ?? []).some((id) => String(id) === req.user.id);
      const operation = status ? "$addToSet" : "$pull";
      const updated = await Channel.findByIdAndUpdate(channel._id, {
        [operation]: { subscribers: req.user.id },
      }, { session, new: true }).select("subscribers").lean();
      if (!updated) return null;
      await User.updateOne({ _id: req.user.id }, { [operation]: { subscription: channel._id } }, { session });
      if (!status || String(channel.user_id) !== req.user.id) {
        await Notification.create([{
          kind: status ? "subscribe" : "unsubscribe", recipient: channel.user_id, channel_id: channel._id,
          title: channel.channelName, channelName: channel.channelName,
        }], { session });
      }
      return { status, subscriber: updated.subscribers?.length ?? 0 };
    });
    if (!result) return res.status(404).json({ message: "Channel not found." });
    return res.json({ ...result, message: result.status ? "Subscribed." : "Unsubscribed." });
  } finally {
    await session.endSession();
  }
};

//Handler that notify user that handler he want to use it already existing or ready to use.
export const validateHandler = async (req: Request, res: Response) => {
  try {
    const handlerExist = await Channel.findOne({
      channelHandler: req.params.handler,
    });
    if (handlerExist) {
      console.warn(
        `${req.user.id} checks for handler ${req.params.handler}, but it already exist`,
      );
      return res
        .status(409)
        .json({ message: "Handler already exist", status: false });
    }
    console.log("Handler does not exist");
    return res.status(200).json({ message: "Handler Available", status: true });
  } catch (error) {
    console.error("Error from validateHandler Controller : ", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};
