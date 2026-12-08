import { deleteCommentRecords } from "../utils/deleteRelated.js";
import type { Request, Response } from "express";
import Comment from "../models/Comment.js";
import { notifyCreator } from "../utils/notifyCreator.js";
import Post from "../models/Post.js";
import { getNextDate } from "../utils/getDate.js";
import mongoose from "mongoose";

// This fetch the all comments of that post,  using aggregation for some joining anf mapping fields we need some from user, commentdislikes and commentlikes to get number of likes and dislikes and status that which comment this user is liked and disliked.
//Algorithm to map nested comment, we simply creating root and map, where root will be having who's parent_id is null and map to map all comments with new field in object of replies.
//After it finishes root is sended as response and furthur is done at frontend side to map it.
export const getComment = async (req: Request, res: Response) => {
  try {
    if (!await Post.exists({ _id: req.params.id })) return res.status(404).json({ message: "Post not found." });
    const authorId = req.user ? new mongoose.Types.ObjectId(req.user.id) : null;
    type CommentNode = { _id: mongoose.Types.ObjectId; parent_id?: mongoose.Types.ObjectId; replies: CommentNode[] };
    const allComment = await Comment.aggregate<CommentNode>([
      {
        $match: {
          post_id: new mongoose.Types.ObjectId(String(req.params.id)),
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: "users",
          localField: "user_id",
          foreignField: "_id",
          pipeline: [{ $project: { firstname: 1, lastname: 1 } }],
          as: "user",
        },
      },
      { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "commentlikes",
          let: { commentId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$comment_id", "$$commentId"] },
                    {
                      $eq: [
                        "$user_id",
                        authorId,
                      ],
                    },
                  ],
                },
              },
            },
          ],
          as: "likeStatus",
        },
      },
      {
        $lookup: {
          from: "commentdislikes",
          let: { commentId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$comment_id", "$$commentId"] },
                    {
                      $eq: [
                        "$user_id",
                        authorId,
                      ],
                    },
                  ],
                },
              },
            },
          ],
          as: "dislikeStatus",
        },
      },
      {
        $addFields: {
          isLiked: { $gt: [{ $size: "$likeStatus" }, 0] },
          isDisliked: { $gt: [{ $size: "$dislikeStatus" }, 0] },
          isOwner: { $eq: ["$user_id", authorId] },
          user_id: {
            firstname: { $ifNull: ["$user.firstname", "Deleted"] },
            lastname: { $ifNull: ["$user.lastname", "user"] },
          },
        },
      },
      {
        $project: {
          likeStatus: 0,
          dislikeStatus: 0,
          user: 0,
        },
      },
    ]);
    const root: CommentNode[] = [];
    const map = new Map<string, CommentNode>();
    allComment.forEach((c) => {
      c.replies = [];
      map.set(String(c._id), c);
    });

    allComment.forEach((c) => {
      if (c.parent_id) {
        map.get(String(c.parent_id))?.replies.push(c);
      } else {
        root.push(c);
      }
    });
    console.log(`Successfully fetch all comments of post : ${req.params.id}`);
    return res
      .status(200)
      .json({ message: "Successfully fetched comments", data: root });
  } catch (error) {
    console.error("Error from getComment controller : ", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};
//We have separate collection for comment, so it is simple creating comment, by taking parent_id and commentText from body and user_id from req.user.id
export const postComment = async (req: Request, res: Response) => {
  const { parent_id, commentText } = req.body;
  try {
    const postExist = await Post.findById(req.params.id).select("channel_id title type").lean();
    if (!postExist) {
      console.warn(
        `user : ${req.user.id} trying to comment the post : ${req.params.id} that does not exist`
      );
      return res.status(404).json({ message: "Post does not exists" });
    }
    if (parent_id) {
      const parentExist = await Comment.exists({
        _id: parent_id,
        post_id: req.params.id,
      });
      if (!parentExist) {
        console.error(
          `User : ${req.user.id} is trying to reply on comment:${parent_id} that does not exist`
        );
        return res
          .status(404)
          .json({ message: "Parent Comment does not exist" });
      }
    }
    const session = await mongoose.startSession();
    const commentCreated = await (async () => {
      try {
        return await session.withTransaction(async () => {
          const [comment] = await Comment.create([{
            post_id: req.params.id, user_id: req.user.id, parent_id, commentText, postedAt: getNextDate(),
          }], { session });
          await notifyCreator("comment", req.user.id, postExist, session);
          return comment;
        });
      } finally {
        await session.endSession();
      }
    })();
    console.log(
      parent_id
        ? "Successfully replied to comment"
        : `user : ${req.user.id} posted comment on Post:${req.params.id}`
    );
    return res.status(201).json({
      message: parent_id
        ? "Successfully replied to comment"
        : "Successfully posted comment",
      data: {
        ...commentCreated.toObject(),
        isOwner: true,
        user_id: { firstname: req.user.firstname, lastname: req.user.lastname },
      },
    });
  } catch (error) {
    console.error("Error from postComment controller : ", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const deleteComment = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  try {
    const deleted = await session.withTransaction(async () => {
      const root = await Comment.findOne({ _id: req.params.id, user_id: req.user.id })
        .select("post_id").session(session).lean();
      if (!root) return false;
      const ids = [root._id];
      const seen = new Set([String(root._id)]);
      let parents = ids.slice();
      while (parents.length) {
        const replies = await Comment.find({ post_id: root.post_id, parent_id: { $in: parents } })
          .select("_id").session(session).lean();
        parents = [];
        for (const reply of replies) {
          const key = String(reply._id);
          if (seen.has(key)) continue;
          seen.add(key);
          parents.push(reply._id);
          ids.push(reply._id);
        }
      }
      await deleteCommentRecords(ids, session);
      const post = await Post.findById(root.post_id).select("channel_id title type").session(session).lean();
      if (post) await notifyCreator("comment_deleted", req.user.id, post, session);
      return true;
    });
    if (!deleted) return res.status(404).json({ message: "Comment no longer exists." });
    return res.json({ message: "Comment deleted." });
  } finally {
    await session.endSession();
  }
};
//This handler just updates the comment by taking txt from body
export const updateComment = async (req: Request, res: Response) => {
  const { txt } = req.body ?? {};
  try {
    const updateComment = await Comment.findOneAndUpdate(
      {
        _id: req.params.id,
        user_id: req.user.id,
      },
      { $set: { commentText: txt } },
      { new: true }
    );
    if (!updateComment) {
      console.warn("Comment not found or unauthorized");
      return res.status(404).json({ message: "No such comment exist" });
    }
    console.log("Successfully updated comment");
    return res.status(200).json({
      message: "Successfully updated comment",
      txt: updateComment.commentText,
    });
  } catch (error) {
    console.error("Error from updateComment controller : ", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};
